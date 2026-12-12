import axios from 'axios';
import type { Response } from 'express';
import type {
  AdapterContext,
  EntryStreamState,
  IRRequest,
  IRResponse,
  IRStreamEvent,
  StreamState,
  TransmuxAdapter,
  TransmuxProtocol,
} from './types.js';
import { getAdapter } from './registry.js';
import { openaiAdapter } from './adapters/openai.js';
import { anthropicAdapter } from './adapters/anthropic.js';
import { googleAdapter } from './adapters/google.js';
import { getUpstreamTimeoutMs } from '../storage.js';

import { registerAdapter } from './registry.js';

registerAdapter(openaiAdapter);
registerAdapter(anthropicAdapter);
registerAdapter(googleAdapter);

export interface TransmuxTarget {
  protocol: TransmuxProtocol;
  variant: string;
  /** 上游请求体构造后实际要请求的完整 URL */
  url: string;
  /** 请求头（含认证） */
  headers: Record<string, string>;
  /** 上游模型名 */
  model: string;
}

export interface TransmuxRequest {
  /** 客户端请求的原始 body */
  body: any;
  /** 入口协议 */
  entryProtocol: TransmuxProtocol;
  /** 入口变体 */
  entryVariant: string;
  /** 客户端请求的模型名（响应回显用） */
  requestedModel: string;
  /** 是否流式 */
  stream: boolean;
}

export interface TransmuxCallResult {
  success: boolean;
  /** 非流式：序列化后的入口协议响应 body */
  response?: any;
  /** 错误（OpenAI 格式错误对象） */
  error?: any;
}

const defaultTarget: TransmuxTarget = {
  protocol: 'openai',
  variant: 'chat-completions',
  url: '',
  headers: {},
  model: '',
};

/**
 * 核心管线：
 *   parseRequest(入口 body -> IR)
 *   -> toRequest(IR -> 上游 body)
 *   -> 上游 HTTP 调用
 *   -> fromResponse/fromStreamEvent(上游 -> IR)
 *   -> serializeResponse/serializeStreamEvent(IR -> 入口协议)
 */
export async function transmuxCall(
  target: TransmuxTarget,
  request: TransmuxRequest,
  timeoutMs?: number,
): Promise<TransmuxCallResult> {
  const effectiveTimeout = timeoutMs ?? getUpstreamTimeoutMs();
  const adapter = getAdapter(target.protocol);

  try {
    // 1. 入口协议解析 -> IR
    const entryAdapter = getAdapter(request.entryProtocol);
    const ir: IRRequest = entryAdapter.parseRequest(request.body, {
      requestedModel: request.requestedModel,
      forwardModel: target.model,
      stream: request.stream,
      variant: request.entryVariant,
    });

    if (request.stream) {
      return { success: true, response: null }; // 流式由 streamTransmux 处理
    }

    // 2. IR -> 上游 body
    const upstreamBody = adapter.toRequest(ir, { variant: target.variant });

    // 3. 调用上游
    const ctx: AdapterContext = {
      protocol: target.protocol,
      variant: target.variant,
      model: target.model,
      stream: false,
    };

    const axiosConfig: any = {
      headers: target.headers,
      timeout: effectiveTimeout,
      responseType: 'json',
    };

    const response = await axios.post(target.url, upstreamBody, axiosConfig);

    // 4. 上游响应 -> IR
    const irResponse = adapter.fromResponse(response.data, ctx);

    // 5. IR -> 入口协议序列化
    const serialized = entryAdapter.serializeResponse(irResponse, request.requestedModel, request.entryVariant);
    return { success: true, response: serialized };
  } catch (error: any) {
    const message = error?.response?.data?.error?.message
      || error?.response?.data?.error
      || error?.message
      || 'Unknown error';
    return {
      success: false,
      error: {
        error: {
          message: typeof message === 'string' ? message : JSON.stringify(message),
          type: 'api_error',
          code: 'transmux_failed',
        },
      },
    };
  }
}

/**
 * 流式管线：上游 SSE -> IR -> 入口协议 SSE
 */
export interface StreamDataInfo {
  content: string;
  reasoningContent?: string | null;
  usage?: {
    input_tokens: number;
    output_tokens: number;
    total_tokens: number;
    cache_read_tokens?: number;
  };
}

export async function transmuxStream(
  target: TransmuxTarget,
  request: TransmuxRequest,
  res: Response,
  onStreamData?: (info: StreamDataInfo) => void,
): Promise<void> {
  const adapter = getAdapter(target.protocol);
  const entryAdapter = getAdapter(request.entryProtocol);

  // 入口协议解析 -> IR
  const ir: IRRequest = entryAdapter.parseRequest(request.body, {
    requestedModel: request.requestedModel,
    forwardModel: target.model,
    stream: true,
    variant: request.entryVariant,
  });

  // IR -> 上游 body
  const upstreamBody = adapter.toRequest(ir, { variant: target.variant });

  const ctx: AdapterContext = {
    protocol: target.protocol,
    variant: target.variant,
    model: target.model,
    stream: true,
  };

  const effectiveTimeout = getUpstreamTimeoutMs();
  let clientClosed = false;
  let upstreamResponse: any = null;
  let keepaliveInterval: NodeJS.Timeout | null = null;
  let earlyHeaderTimer: NodeJS.Timeout | null = null;

  const ensureSseHeaders = () => {
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();
    }
  };

  const stopKeepalive = () => {
    if (earlyHeaderTimer) {
      clearTimeout(earlyHeaderTimer);
      earlyHeaderTimer = null;
    }
    if (keepaliveInterval) {
      clearInterval(keepaliveInterval);
      keepaliveInterval = null;
    }
  };

  res.on('close', () => {
    clientClosed = true;
    stopKeepalive();
    if (upstreamResponse?.data && typeof upstreamResponse.data.destroy === 'function') {
      upstreamResponse.data.destroy();
    }
  });

  // 若上游超过 2s 未响应，提前下发 SSE 响应头与 keepalive 空注释垫着客户端，避免网关/客户端超时
  earlyHeaderTimer = setTimeout(() => {
    if (clientClosed) return;
    ensureSseHeaders();
    res.write(': keepalive\n\n');
    keepaliveInterval = setInterval(() => {
      if (clientClosed) {
        stopKeepalive();
        return;
      }
      res.write(': keepalive\n\n');
    }, 10000);
  }, 2000);

  let response: any;
  try {
    response = await axios.post(target.url, upstreamBody, {
      headers: target.headers,
      timeout: effectiveTimeout,
      responseType: 'stream',
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
    });
    upstreamResponse = response;
  } catch (err: any) {
    stopKeepalive();
    if (err && typeof err === 'object') {
      err.__upstreamRequestPayload = upstreamBody;
      err.__incomingRequestPayload = request.body;
    }
    throw err;
  }

  stopKeepalive();
  ensureSseHeaders();

  const streamState: StreamState = adapter.createStreamState();
  const entryState: EntryStreamState = entryAdapter.createEntryState();

  let buffer = '';
  let streamMode: 'unknown' | 'sse' | 'json-stream' = 'unknown';
  let sseDataBuf = '';
  let emittedStart = false;
  let sawDone = false;
  let reasoningBuf = '';

  const emit = (events: IRStreamEvent[]) => {
    if (clientClosed) return;
    for (const evt of events) {
      if (evt.type === 'start' && !emittedStart) {
        emittedStart = true;
      }
      if (evt.type === 'done') {
        sawDone = true;
      }
      const sse = entryAdapter.serializeStreamEvent(evt, request.requestedModel, entryState, request.entryVariant);
      if (sse) res.write(sse);
      if (evt.type === 'text') onStreamData?.({ content: evt.text });
      if (evt.type === 'reasoning') {
        reasoningBuf += evt.text;
        onStreamData?.({ content: '', reasoningContent: evt.text });
      }
      if (evt.type === 'usage' && evt.usage) {
        onStreamData?.({ content: '', usage: evt.usage });
      }
    }
  };

  const emitPayload = (payload: any) => {
    if (Array.isArray(payload)) {
      for (const item of payload) {
        emit(adapter.fromStreamEvent(item, streamState, ctx));
      }
    } else if (payload && typeof payload === 'object') {
      emit(adapter.fromStreamEvent(payload, streamState, ctx));
    }
  };

  const drainJsonObjects = () => {
    let depth = 0;
    let inString = false;
    let escaped = false;
    let objStart = -1;
    let lastConsumed = 0;

    for (let i = 0; i < buffer.length; i++) {
      const ch = buffer[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
        continue;
      }
      if (ch === '{') {
        if (depth === 0) objStart = i;
        depth++;
      } else if (ch === '}') {
        if (depth > 0) {
          depth--;
          if (depth === 0 && objStart !== -1) {
            const objStr = buffer.slice(objStart, i + 1);
            try {
              emitPayload(JSON.parse(objStr));
            } catch {
              // ignore malformed fragment
            }
            objStart = -1;
            lastConsumed = i + 1;
          }
        }
      }
    }

    if (lastConsumed > 0) {
      buffer = buffer.slice(lastConsumed);
    }
  };

  const drainSseLines = (flush = false) => {
    const lines = buffer.split('\n');
    buffer = flush ? '' : (lines.pop() || '');

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        if (sseDataBuf) {
          try {
            emitPayload(JSON.parse(sseDataBuf));
          } catch {
            // ignore incomplete
          }
          sseDataBuf = '';
        }
        continue;
      }
      if (trimmed === 'data: [DONE]' || trimmed === '[DONE]') {
        sseDataBuf = '';
        continue;
      }
      if (trimmed.startsWith('data:')) {
        const part = trimmed.slice(5).trim();
        if (!part || part === '[DONE]') continue;
        // Fast path: single-line JSON
        if (!sseDataBuf && (part.startsWith('{') || part.startsWith('['))) {
          try {
            emitPayload(JSON.parse(part));
            continue;
          } catch {
            // multi-line JSON inside SSE data:
          }
        }
        sseDataBuf += (sseDataBuf ? '\n' : '') + part;
        try {
          emitPayload(JSON.parse(sseDataBuf));
          sseDataBuf = '';
        } catch {
          // wait for remaining lines
        }
      }
    }

    if (flush && sseDataBuf) {
      try {
        emitPayload(JSON.parse(sseDataBuf));
      } catch {
        // ignore
      }
      sseDataBuf = '';
    }
  };

  // 处理上游流式数据（兼容 SSE 与 Vertex/Gemini 多行 JSON 数组流）
  const handleData = (chunk: Buffer) => {
    if (clientClosed) return;
    buffer += chunk.toString();

    if (streamMode === 'unknown') {
      const trimmedStart = buffer.trimStart();
      if (!trimmedStart) return;
      if (trimmedStart.startsWith('[') || trimmedStart.startsWith('{')) {
        streamMode = 'json-stream';
      } else {
        streamMode = 'sse';
      }
    }

    if (streamMode === 'json-stream') {
      drainJsonObjects();
    } else {
      drainSseLines(false);
    }
  };

  response.data.on('data', handleData);

  response.data.on('end', () => {
    if (clientClosed) return;
    if (streamMode === 'json-stream') {
      drainJsonObjects();
    } else if (streamMode === 'sse') {
      drainSseLines(true);
    }
    // 仅在未收到 done 事件时补发完成事件（避免重复）
    if (!sawDone) {
      const doneSse = entryAdapter.serializeStreamEvent(
        { type: 'done', finish_reason: 'stop' },
        request.requestedModel,
        entryState,
        request.entryVariant,
      );
      if (doneSse) res.write(doneSse);
    }
    const done = entryAdapter.streamDone();
    if (done) res.write(done);
    res.end();
  });

  response.data.on('error', (err: Error) => {
    console.error('[Transmux] stream error:', err.message);
    if (!clientClosed) {
      res.end();
    }
  });
}

export { defaultTarget };
export type { TransmuxProtocol };
