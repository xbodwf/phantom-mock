/**
 * Transmux 与现有模型配置系统的接线层。
 *
 * 复用 forwarder.ts 的 URL 解析 / forwarder 的模型目标选择，
 * 把「模型配置 + 入口协议」翻译成 pipeline 需要的上游目标
 * （协议、变体、URL、请求头、上游模型名），并调用 transmux。
 */
import type { Response } from 'express';
import type { Model } from '../types.js';
import axios from 'axios';
import { resolveForwardUrl, getEffectiveApiKey } from '../forwarder.js';
import { selectModelTarget, applyModelTarget } from '../forwarding/targets.js';
import { endpointForTarget, buildForwardHeaders } from '../forwarding/urlAndHeaders.js';
import { getProviderById, getUpstreamTimeoutMs } from '../storage.js';
import { recordErrorEvent, redactSecrets } from '../logging/logStore.js';
import type { TransmuxProtocol, TransmuxAdapter } from './types.js';
import { transmuxCall, transmuxStream, type StreamDataInfo, type TransmuxTarget } from './pipeline.js';
import { getAdapter } from './registry.js';
import { openaiAdapter as openaiAdapterRef } from './adapters/openai.js';

// 确保 adapter 已注册（避免 getAdapter 在未注册时抛错）
import { registerAdapter } from './registry.js';
registerAdapter(openaiAdapterRef);

function ensureAdapter(adapter: TransmuxAdapter | undefined): TransmuxAdapter {
  return adapter || openaiAdapterRef;
}

/** 入口变体 -> 入口协议 */
export function entryVariantToProtocol(entryVariant: string): TransmuxProtocol {
  if (entryVariant === 'messages') return 'anthropic';
  if (entryVariant === 'generate-content' || entryVariant === 'stream-generate-content') return 'google';
  return 'openai';
}

/**
 * 判断是否应直出（同协议零转换透传）。
 * 仅当「入口变体」与「目标变体」语义一致时才直出，
 * 否则即使协议相同也必须走 IR 转换（如 responses 入口 -> chat-completions 上游）。
 */
export function shouldPassthrough(entryVariant: string, targetProtocol: string, targetVariant: string): boolean {
  const entryProtocol = entryVariantToProtocol(entryVariant);
  if (entryProtocol !== targetProtocol) return false;
  // 变体必须匹配：chat->chat、responses->responses、generate-content->generate-content
  // google 的流式/非流式 pair 视为兼容（stream-generate-content <-> generate-content）
  if (entryProtocol === 'google') {
    return targetVariant === 'generate-content' || targetVariant === 'stream-generate-content';
  }
  if (entryProtocol === 'anthropic') {
    return targetVariant === 'messages';
  }
  // openai
  return entryVariant === targetVariant;
}

export interface TransmuxForwardOptions {
  /** 运行时模型（已完成 provider 密钥轮询） */
  model: Model;
  /** 入口变体：chat-completions / responses / messages / generate-content / stream-generate-content */
  entryVariant: string;
  /** 客户端原始请求体 */
  body: any;
  /** 客户端请求的模型名 */
  requestedModel: string;
  stream: boolean;
}

export interface TransmuxForwardResult {
  success: boolean;
  response?: any;
  error?: any;
}

function resolveTarget(model: Model, entryVariant: string, stream: boolean): { target: TransmuxTarget; runtimeModel: Model } | null {
  const initialProvider = model.providerId ? getProviderById(model.providerId) : undefined;
  const selected = selectModelTarget(model, entryVariant as any, stream ? 'stream' : 'request', initialProvider?.api_type);
  const runtimeModel = applyModelTarget(model, selected.variant as any, stream ? 'stream' : 'request', initialProvider?.api_type);

  const effectiveProvider = runtimeModel.providerId ? getProviderById(runtimeModel.providerId) : initialProvider;
  const protocol = (selected.protocol as TransmuxProtocol) ?? effectiveProvider?.api_type ?? 'openai';
  const variant = selected.variant;
  const forwardModel = runtimeModel.forwardModelName || runtimeModel.id || '';

  const effectiveVariant = protocol === 'google' && (variant === 'generate-content' || variant === 'stream-generate-content')
    ? (stream ? 'stream-generate-content' : 'generate-content')
    : variant;
  const endpoint = endpointForTarget(protocol, effectiveVariant);
  const url = resolveForwardUrl(runtimeModel, endpoint as any, model.id, forwardModel);
  const apiKey = getEffectiveApiKey(runtimeModel);
  const headers = buildForwardHeaders({
    protocol,
    apiKey,
    authMode: selected.authMode || runtimeModel.authMode,
    providerHeaders: effectiveProvider?.defaultHeaders,
    modelHeaders: model.defaultHeaders,
    targetHeaders: selected.headers,
  });

  return {
    target: {
      protocol,
      variant,
      url,
      headers,
      model: forwardModel,
    },
    runtimeModel,
  };
}

function sanitizeGooglePassthroughBody(body: any): any {
  const { model: _m, ...rest } = body || {};
  if (Array.isArray(rest.contents)) {
    const contents = rest.contents.filter((c: any) => Array.isArray(c?.parts) && c.parts.length > 0);
    if (contents.length === 0) {
      contents.push({ role: 'user', parts: [{ text: 'Hello.' }] });
    } else if (contents[contents.length - 1]?.role === 'model') {
      contents.push({ role: 'user', parts: [{ text: 'Continue.' }] });
    }
    return { ...rest, contents };
  }
  return rest;
}

/** 非流式转发 */
export async function transmuxForward(opts: TransmuxForwardOptions): Promise<TransmuxForwardResult> {
  const resolved = resolveTarget(opts.model, opts.entryVariant, false);
  if (!resolved) {
    return { success: false, error: { error: { message: 'No valid forwarding target', type: 'forwarding_error', code: 'no_target' } } };
  }
  const { target } = resolved;

  // 同协议直出：零转换，直接透传原始请求体（Google Gemini 请求体不允许包含 model 字段）
  if (shouldPassthrough(opts.entryVariant, target.protocol, target.variant)) {
    try {
      const forwardBody = target.protocol === 'google'
        ? sanitizeGooglePassthroughBody(opts.body)
        : { ...opts.body, model: target.model };
      const response = await axios.post(target.url, forwardBody, {
        headers: target.headers,
        timeout: getUpstreamTimeoutMs(),
        responseType: 'json',
      });
      return { success: true, response: response.data };
    } catch (error: any) {
      const upstreamStatus = error?.response?.status;
      const rawMsg = error?.response?.data?.error?.message || error?.response?.data?.message || error?.message || 'Unknown error';
      const msg = redactSecrets(typeof rawMsg === 'string' ? rawMsg : JSON.stringify(rawMsg));
      recordErrorEvent({
        source: 'transmux_passthrough',
        message: msg,
        stack: error?.stack,
        model: opts.requestedModel,
        upstreamStatus,
        upstreamBody: typeof error?.response?.data === 'string' ? error.response.data : JSON.stringify(error?.response?.data || ''),
      });
      return { success: false, error: { error: { message: msg, type: 'upstream_error', code: 'forwarding_failed', status: upstreamStatus } } };
    }
  }

  try {
    const result = await transmuxCall(target, {
      body: opts.body,
      entryProtocol: entryVariantToProtocol(opts.entryVariant),
      entryVariant: opts.entryVariant,
      requestedModel: opts.requestedModel,
      stream: false,
    });
    if (!result.success) return { success: false, error: result.error };
    return { success: true, response: result.response };
  } catch (error: any) {
    return {
      success: false,
      error: { error: { message: error?.message ?? 'Unknown error', type: 'api_error', code: 'transmux_failed' } },
    };
  }
}

async function readUpstreamErrorDetail(error: any): Promise<string> {
  if (!error?.response?.data) return '';
  if (typeof error.response.data.on === 'function') {
    return await new Promise<string>((resolve) => {
      const chunks: Buffer[] = [];
      let total = 0;
      error.response.data.on('data', (c: Buffer) => {
        if (total < 16384) {
          chunks.push(c);
          total += c.length;
        }
      });
      error.response.data.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      error.response.data.on('error', () => resolve(''));
    });
  }
  return typeof error.response.data === 'string'
    ? error.response.data
    : JSON.stringify(error.response.data);
}

async function sendSanitizedUpstreamStreamError(
  error: any,
  res: Response,
  targetUrl: string,
  modelId: string,
): Promise<void> {
  const detail = await readUpstreamErrorDetail(error);
  const safeUrl = redactSecrets(targetUrl);
  const safeDetail = redactSecrets(detail);
  const upstreamStatus: number = error?.response?.status || (error?.code === 'ECONNABORTED' ? 504 : 502);

  let parsedMessage = error?.message || 'Upstream request failed';
  let parsedDetails: any = undefined;
  if (safeDetail) {
    try {
      const parsed = JSON.parse(safeDetail);
      parsedDetails = parsed;
      parsedMessage =
        parsed?.error?.message ||
        parsed?.message ||
        (Array.isArray(parsed) && parsed[0]?.error?.message) ||
        safeDetail.slice(0, 800);
    } catch {
      parsedMessage = safeDetail.slice(0, 800);
    }
  }
  const safeMessage = redactSecrets(String(parsedMessage));

  let requestPayloadStr: string | undefined;
  try {
    if (error?.__upstreamRequestPayload !== undefined || error?.__incomingRequestPayload !== undefined) {
      requestPayloadStr = JSON.stringify(
        {
          model: modelId,
          targetUrl: safeUrl,
          upstreamStatus,
          upstreamBody: error.__upstreamRequestPayload,
          incomingBody: error.__incomingRequestPayload,
        },
        null,
        2,
      );
    }
  } catch {
    // ignore circular payload
  }

  console.error(`[Transmux] stream forward failed (${upstreamStatus}) ${safeUrl}:`, safeMessage);
  recordErrorEvent({
    source: 'transmux_stream',
    message: safeMessage,
    stack: error?.stack,
    model: modelId,
    upstreamStatus,
    upstreamBody: safeDetail,
    requestPayload: requestPayloadStr,
  });

  if (res.writableEnded) return;

  const errorPayload = {
    error: {
      message: safeMessage,
      type: 'upstream_error',
      code: upstreamStatus === 504 ? 'upstream_timeout' : 'upstream_error',
      status: upstreamStatus,
      ...(parsedDetails?.error?.status ? { upstream_status_text: parsedDetails.error.status } : {}),
    },
  };

  if (!res.headersSent) {
    res.status(upstreamStatus).json(errorPayload);
    return;
  }

  // Already flushed SSE headers (e.g. via keepalive): emit SSE error event + [DONE]
  try {
    res.write(`data: ${JSON.stringify(errorPayload)}\n\n`);
    res.write('data: [DONE]\n\n');
    res.end();
  } catch {
    // ignore closed socket
  }
}

/** 流式转发；未配置目标时返回 false（由路由决定人工回复回退）；上游已发起请求并报错时直接回传脱敏后的真实上游错误并返回 true */
export async function transmuxForwardStream(
  opts: TransmuxForwardOptions,
  res: Response,
  onStreamData?: (info: StreamDataInfo) => void,
): Promise<boolean> {
  const resolved = resolveTarget(opts.model, opts.entryVariant, true);
  if (!resolved) return false;
  const { target } = resolved;

  // 同协议直出：SSE 流直接透传（Google Gemini 请求体不允许包含 model 字段）
  if (shouldPassthrough(opts.entryVariant, target.protocol, target.variant)) {
    const forwardBody = target.protocol === 'google'
      ? sanitizeGooglePassthroughBody(opts.body)
      : { ...opts.body, model: target.model };
    return passthroughStream(target, forwardBody, res, opts.requestedModel, onStreamData);
  }

  try {
    await transmuxStream(target, {
      body: opts.body,
      entryProtocol: entryVariantToProtocol(opts.entryVariant),
      entryVariant: opts.entryVariant,
      requestedModel: opts.requestedModel,
      stream: true,
    }, res, onStreamData);
    return true;
  } catch (error: any) {
    await sendSanitizedUpstreamStreamError(error, res, target.url, opts.requestedModel);
    return true;
  }
}

/** 直出流式透传：原样转发上游 SSE 到客户端 */
async function passthroughStream(
  target: TransmuxTarget,
  forwardBody: any,
  res: Response,
  requestedModel: string,
  onStreamData?: (info: StreamDataInfo) => void,
): Promise<boolean> {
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
    upstreamResponse?.data?.destroy?.();
  });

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

  try {
    const response = await axios.post(target.url, forwardBody, {
      headers: target.headers,
      timeout: effectiveTimeout,
      responseType: 'stream',
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
    });
    upstreamResponse = response;
    stopKeepalive();
    ensureSseHeaders();

    response.data.on('data', (chunk: Buffer) => {
      if (clientClosed) return;
      res.write(chunk);
      if (onStreamData) {
        // Best-effort extract usage from passthrough SSE chunks for accurate cache billing
        const text = chunk.toString('utf8');
        for (const line of text.split('\n')) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payloadStr = trimmed.slice(5).trim();
          if (!payloadStr.startsWith('{')) continue;
          try {
            const p = JSON.parse(payloadStr);
            if (p.usage) {
              onStreamData({
                content: '',
                usage: {
                  input_tokens: p.usage.prompt_tokens ?? p.usage.input_tokens ?? 0,
                  output_tokens: p.usage.completion_tokens ?? p.usage.output_tokens ?? 0,
                  total_tokens: p.usage.total_tokens ?? ((p.usage.prompt_tokens ?? p.usage.input_tokens ?? 0) + (p.usage.completion_tokens ?? p.usage.output_tokens ?? 0)),
                  cache_read_tokens:
                    p.usage.prompt_tokens_details?.cached_tokens
                    ?? p.usage.input_tokens_details?.cached_tokens
                    ?? p.usage.cache_read_input_tokens
                    ?? 0,
                },
              });
            } else if (p.usageMetadata) {
              onStreamData({
                content: '',
                usage: {
                  input_tokens: p.usageMetadata.promptTokenCount ?? 0,
                  output_tokens: p.usageMetadata.candidatesTokenCount ?? 0,
                  total_tokens: p.usageMetadata.totalTokenCount ?? 0,
                  cache_read_tokens: p.usageMetadata.cachedContentTokenCount ?? 0,
                },
              });
            }
          } catch { /* ignore partial chunk */ }
        }
      }
    });
    response.data.on('end', () => {
      if (!clientClosed) res.end();
    });
    response.data.on('error', (err: Error) => {
      console.error('[Transmux] passthrough stream error:', err.message);
      if (!clientClosed) res.end();
    });
    return true;
  } catch (error: any) {
    stopKeepalive();
    if (error && typeof error === 'object') {
      error.__upstreamRequestPayload = forwardBody;
    }
    await sendSanitizedUpstreamStreamError(error, res, target.url, requestedModel);
    return true;
  }
}

// ==================== 图片 / 嵌入 / 重排序 转发 ====================

export interface TransmuxMediaForwardOptions {
  model: Model;
  entryVariant: string;
  body: any;
  requestedModel: string;
  /** 图片编辑的 multipart 文件 */
  files?: Express.Multer.File[];
}

export interface TransmuxMediaResult {
  success: boolean;
  response?: any;
  error?: any;
}

function resolveTargetOrNull(model: Model, entryVariant: string, stream: boolean) {
  return resolveTarget(model, entryVariant, stream);
}

/** 图片生成/编辑转发 */
export async function transmuxImageForward(opts: TransmuxMediaForwardOptions): Promise<TransmuxMediaResult> {
  const resolved = resolveTargetOrNull(opts.model, opts.entryVariant, false);
  if (!resolved) return { success: false, error: { error: { message: 'No valid forwarding target', type: 'forwarding_error', code: 'no_target' } } };
  const { target } = resolved;
  const entryAdapter = getAdapter(entryVariantToProtocol(opts.entryVariant));
  const upstreamAdapter = getAdapter(target.protocol as TransmuxProtocol);

  try {
    const parseImage = entryAdapter.parseImageRequest || openaiAdapterRef.parseImageRequest!;
    const toImage = upstreamAdapter.toImageRequest || openaiAdapterRef.toImageRequest!;
    const fromImage = upstreamAdapter.fromImageResponse || openaiAdapterRef.fromImageResponse!;
    const serializeImage = entryAdapter.serializeImageResponse || openaiAdapterRef.serializeImageResponse!;

    const ir = parseImage(opts.body, { requestedModel: opts.requestedModel, forwardModel: target.model });
    const isEdit = opts.entryVariant === 'image-edits';

    let response;
    if (isEdit && opts.files && opts.files.length > 0) {
      const { readFileSync } = await import('fs');
      const form = new FormData();
      const upstreamBody = toImage(ir);
      form.append('prompt', ir.prompt);
      form.append('model', target.model);
      if (ir.n) form.append('n', String(ir.n));
      if (ir.size) form.append('size', ir.size);
      if (ir.response_format) form.append('response_format', ir.response_format);
      for (const f of opts.files) {
        const fileBuffer = readFileSync(f.path);
        const fieldName = f.fieldname || 'image';
        form.append(fieldName, new Blob([fileBuffer], { type: f.mimetype || 'image/png' } as BlobPropertyBag), f.originalname);
      }
      const { 'Content-Type': _ct, 'content-type': _ctLower, ...uploadHeaders } = target.headers;
      response = await axios.post(target.url, form, {
        headers: uploadHeaders,
        timeout: getUpstreamTimeoutMs(),
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
      });
    } else {
      const upstreamBody = toImage(ir);
      response = await axios.post(target.url, upstreamBody, {
        headers: target.headers,
        timeout: getUpstreamTimeoutMs(),
      });
    }

    const irResponse = fromImage(response.data, opts.requestedModel);
    const serialized = serializeImage(irResponse, opts.requestedModel);
    return { success: true, response: serialized };
  } catch (error: any) {
    const msg = error?.response?.data?.error?.message || error?.message || 'Unknown error';
    return { success: false, error: { error: { message: msg, type: 'api_error', code: 'transmux_image_failed' } } };
  }
}

/** 嵌入转发 */
export async function transmuxEmbeddingForward(opts: TransmuxMediaForwardOptions): Promise<TransmuxMediaResult> {
  const resolved = resolveTargetOrNull(opts.model, opts.entryVariant, false);
  if (!resolved) return { success: false, error: { error: { message: 'No valid forwarding target', type: 'forwarding_error', code: 'no_target' } } };
  const { target } = resolved;
  const entryAdapter = getAdapter(entryVariantToProtocol(opts.entryVariant));
  const upstreamAdapter = getAdapter(target.protocol as TransmuxProtocol);

  try {
    const parse = entryAdapter.parseEmbeddingRequest || openaiAdapterRef.parseEmbeddingRequest!;
    const to = upstreamAdapter.toEmbeddingRequest || openaiAdapterRef.toEmbeddingRequest!;
    const from = upstreamAdapter.fromEmbeddingResponse || openaiAdapterRef.fromEmbeddingResponse!;
    const serialize = entryAdapter.serializeEmbeddingResponse || openaiAdapterRef.serializeEmbeddingResponse!;

    const ir = parse(opts.body, { requestedModel: opts.requestedModel, forwardModel: target.model });
    const upstreamBody = to(ir);
    const response = await axios.post(target.url, upstreamBody, { headers: target.headers, timeout: getUpstreamTimeoutMs() });
    const irResponse = from(response.data, opts.requestedModel);
    return { success: true, response: serialize(irResponse, opts.requestedModel) };
  } catch (error: any) {
    const msg = error?.response?.data?.error?.message || error?.message || 'Unknown error';
    return { success: false, error: { error: { message: msg, type: 'api_error', code: 'transmux_embedding_failed' } } };
  }
}

/** 重排序转发 */
export async function transmuxRerankForward(opts: TransmuxMediaForwardOptions): Promise<TransmuxMediaResult> {
  const resolved = resolveTargetOrNull(opts.model, opts.entryVariant, false);
  if (!resolved) return { success: false, error: { error: { message: 'No valid forwarding target', type: 'forwarding_error', code: 'no_target' } } };
  const { target } = resolved;
  const entryAdapter = getAdapter(entryVariantToProtocol(opts.entryVariant));
  const upstreamAdapter = getAdapter(target.protocol as TransmuxProtocol);

  try {
    const parse = entryAdapter.parseRerankRequest || openaiAdapterRef.parseRerankRequest!;
    const to = upstreamAdapter.toRerankRequest || openaiAdapterRef.toRerankRequest!;
    const from = upstreamAdapter.fromRerankResponse || openaiAdapterRef.fromRerankResponse!;
    const serialize = entryAdapter.serializeRerankResponse || openaiAdapterRef.serializeRerankResponse!;

    const ir = parse(opts.body, { requestedModel: opts.requestedModel, forwardModel: target.model });
    const upstreamBody = to(ir);
    const response = await axios.post(target.url, upstreamBody, { headers: target.headers, timeout: getUpstreamTimeoutMs() });
    const irResponse = from(response.data, opts.requestedModel);
    return { success: true, response: serialize(irResponse, opts.requestedModel) };
  } catch (error: any) {
    const msg = error?.response?.data?.error?.message || error?.message || 'Unknown error';
    return { success: false, error: { error: { message: msg, type: 'api_error', code: 'transmux_rerank_failed' } } };
  }
}
