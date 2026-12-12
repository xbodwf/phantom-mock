import { EventEmitter } from 'events';
import type { Response } from 'express';
import { getChatSessionById, updateChatSession } from './db/chatSessions.js';

export interface RunToolCall {
  id: string;
  name: string;
  arguments: string;
  status?: 'executing' | 'completed' | 'error';
  result?: string;
  _idx: number;
}

export class ActiveChatRun {
  public readonly sessionId: string;
  public readonly userId: string;
  public readonly requestId: string;
  public readonly model: string;
  public readonly startedAt: number;
  public readonly promptTokensEstimate: number;
  public readonly abortController = new AbortController();

  public content = '';
  public reasoning_content = '';
  public toolCalls: RunToolCall[] = [];
  public status: 'running' | 'completed' | 'error' | 'aborted' = 'running';

  private subscribers = new Set<Response>();
  private lastDbFlush = 0;
  private flushInFlight = false;
  private pendingFlush = false;
  private virtualResEmitter = new EventEmitter();
  private sseBuffer = '';

  constructor(opts: {
    sessionId: string;
    userId: string;
    requestId: string;
    model: string;
    promptTokensEstimate?: number;
  }) {
    this.sessionId = opts.sessionId;
    this.userId = opts.userId;
    this.requestId = opts.requestId;
    this.model = opts.model;
    this.startedAt = Date.now();
    this.promptTokensEstimate = opts.promptTokensEstimate || 0;
  }

  public addSubscriber(res: Response, sendSnapshot = false): void {
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      (res as any).flushHeaders?.();
    }

    if (sendSnapshot) {
      const snapshotPayload = {
        id: this.requestId,
        object: 'chat.completion.chunk',
        created: Math.floor(Date.now() / 1000),
        model: this.model,
        choices: [
          {
            index: 0,
            delta: {
              snapshot: true,
              content: this.content,
              reasoning_content: this.reasoning_content,
              tool_calls_state: this.toolCalls,
              startedAt: this.startedAt,
            },
            finish_reason: null,
          },
        ],
      };
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(snapshotPayload)}\n\n`);
      }
    }

    if (this.status !== 'running') {
      if (!res.writableEnded) {
        res.write('data: [DONE]\n\n');
        res.end();
      }
      return;
    }

    this.subscribers.add(res);
    res.on('close', () => {
      // Closing the browser tab or refreshing ONLY detaches this subscriber;
      // it never aborts the upstream AI generation.
      this.subscribers.delete(res);
    });
  }

  public broadcastRaw(chunk: string): void {
    for (const sub of Array.from(this.subscribers)) {
      if (sub.writableEnded || sub.destroyed) {
        this.subscribers.delete(sub);
        continue;
      }
      try {
        sub.write(chunk);
      } catch {
        this.subscribers.delete(sub);
      }
    }
  }

  public ingestRawSse(rawChunk: string): void {
    if (this.status !== 'running') return;

    this.sseBuffer += rawChunk;
    const lines = this.sseBuffer.split('\n');
    this.sseBuffer = lines.pop() || '';

    let mutated = false;
    const forwardLines: string[] = [];

    for (const line of lines) {
      if (line.trim() === 'data: [DONE]') {
        // Hold [DONE] until finish() so multi-round tool loops stay open
        continue;
      }
      forwardLines.push(line);

      if (!line.startsWith('data: ')) continue;
      const payloadStr = line.slice(6).trim();
      if (!payloadStr || !payloadStr.startsWith('{')) continue;

      try {
        const parsed = JSON.parse(payloadStr);
        const delta = parsed.choices?.[0]?.delta;
        if (!delta) continue;

        if (delta.reasoning_content) {
          this.reasoning_content += delta.reasoning_content;
          mutated = true;
        }
        if (delta.content) {
          this.content += delta.content;
          mutated = true;
        }
        if (Array.isArray(delta.tool_calls)) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index ?? this.toolCalls.length;
            let existing = this.toolCalls.find((item) => item._idx === idx);
            if (!existing && tc.function?.name) {
              existing = this.toolCalls.find((item) => item.name === tc.function.name && !item.status);
            }
            if (existing) {
              if (tc.function?.arguments) existing.arguments += tc.function.arguments;
              if (tc.function?.name) existing.name = tc.function.name;
              if (tc.id) existing.id = tc.id;
            } else {
              this.toolCalls.push({
                id: tc.id || `tc_${idx}`,
                name: tc.function?.name || '',
                arguments: tc.function?.arguments || '',
                _idx: idx,
              });
            }
          }
          mutated = true;
        }
        if (delta.tool_progress) {
          const tp = delta.tool_progress;
          const existing = this.toolCalls.find((item) => item.id === tp.tool_call_id);
          if (existing) {
            existing.status = tp.status;
            if (tp.status === 'completed' && tp.result !== undefined) {
              existing.result = tp.result;
            }
          } else {
            this.toolCalls.push({
              id: tp.tool_call_id,
              name: tp.name || '',
              arguments: '',
              status: tp.status,
              result: tp.status === 'completed' ? tp.result : undefined,
              _idx: this.toolCalls.length,
            });
          }
          mutated = true;
        }
      } catch {
        // ignore malformed json chunk
      }
    }

    if (forwardLines.length > 0) {
      this.broadcastRaw(forwardLines.join('\n') + '\n');
    }

    if (mutated) {
      const now = Date.now();
      if (now - this.lastDbFlush >= 400) {
        this.lastDbFlush = now;
        void this.flushToDb(false);
      }
    }
  }

  public createVirtualResponse(): any {
    const emitter = this.virtualResEmitter;
    const self = this;
    const vRes: any = {
      headersSent: true,
      writableEnded: false,
      on: emitter.on.bind(emitter),
      once: emitter.once.bind(emitter),
      off: emitter.off.bind(emitter),
      removeListener: emitter.removeListener.bind(emitter),
      emit: emitter.emit.bind(emitter),
      setHeader: () => vRes,
      flushHeaders: () => {},
      status: (_code: number) => ({
        json: (errBody: any) => {
          const msg = errBody?.error?.message || errBody?.error || 'Upstream error';
          self.ingestRawSse(
            `data: ${JSON.stringify({
              id: self.requestId,
              object: 'chat.completion.chunk',
              created: Math.floor(Date.now() / 1000),
              model: self.model,
              choices: [{ index: 0, delta: { content: `\n\n❌ **错误**: ${msg}` }, finish_reason: null }],
            })}\n\n`
          );
        },
      }),
      write: (chunk: string | Buffer) => {
        const text = typeof chunk === 'string' ? chunk : chunk.toString('utf8');
        self.ingestRawSse(text);
        return true;
      },
      end: () => {
        vRes.writableEnded = true;
      },
    };
    return vRes;
  }

  public stopByUser(): void {
    if (this.status !== 'running') return;
    this.abortController.abort();
    this.virtualResEmitter.emit('close');
    void this.finish('aborted');
  }

  private estimateStats() {
    const elapsedSec = Math.max((Date.now() - this.startedAt) / 1000, 0.1);
    const totalChars = (this.content + this.reasoning_content).length;
    const outputTokens = Math.max(Math.ceil(totalChars / 3), 0);
    const tokensPerSecond = outputTokens > 0 ? Number((outputTokens / elapsedSec).toFixed(1)) : undefined;
    const contextTokens = this.promptTokensEstimate + outputTokens;
    return { tokensPerSecond, contextTokens };
  }

  public async flushToDb(final: boolean): Promise<void> {
    if (this.flushInFlight) {
      this.pendingFlush = true;
      return;
    }
    this.flushInFlight = true;
    try {
      const s = await getChatSessionById(this.sessionId);
      if (!s || s.ownerId !== this.userId) return;
      const msgs = [...s.messages];
      const idx = msgs.findIndex((m: any) => m.role === 'assistant' && m._isStreaming);
      if (idx === -1) return;

      const { tokensPerSecond, contextTokens } = this.estimateStats();
      msgs[idx] = {
        ...msgs[idx],
        content: this.content,
        reasoning_content: this.reasoning_content || undefined,
        toolCalls: this.toolCalls.length > 0 ? this.toolCalls : undefined,
        tokensPerSecond,
        contextTokens,
        _isStreaming: final ? undefined : true,
      };
      await updateChatSession(this.sessionId, { messages: msgs, updatedAt: Date.now() });
    } catch {
      // ignore flush error
    } finally {
      this.flushInFlight = false;
      if (this.pendingFlush && this.status === 'running') {
        this.pendingFlush = false;
        void this.flushToDb(false);
      }
    }
  }

  public async finish(finalStatus: 'completed' | 'error' | 'aborted', errorText?: string): Promise<void> {
    if (this.status !== 'running') return;
    this.status = finalStatus;

    if (errorText) {
      const prefix = this.content ? '\n\n' : '';
      const errChunk = `${prefix}${errorText}`;
      this.content += errChunk;
      this.broadcastRaw(
        `data: ${JSON.stringify({
          id: this.requestId,
          object: 'chat.completion.chunk',
          created: Math.floor(Date.now() / 1000),
          model: this.model,
          choices: [{ index: 0, delta: { content: errChunk }, finish_reason: null }],
        })}\n\n`
      );
    }

    await this.flushToDb(true);

    this.broadcastRaw(
      `data: ${JSON.stringify({
        id: this.requestId,
        object: 'chat.completion.chunk',
        created: Math.floor(Date.now() / 1000),
        model: this.model,
        choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
      })}\n\n`
    );
    this.broadcastRaw('data: [DONE]\n\n');

    for (const sub of Array.from(this.subscribers)) {
      if (!sub.writableEnded) {
        try {
          sub.end();
        } catch {
          // ignore
        }
      }
    }
    this.subscribers.clear();

    setTimeout(() => {
      if (activeRuns.get(this.sessionId) === this) {
        activeRuns.delete(this.sessionId);
      }
    }, 20_000);
  }
}

export const activeRuns = new Map<string, ActiveChatRun>();
