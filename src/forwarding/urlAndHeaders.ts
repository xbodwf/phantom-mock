import type { ForwardAuthMode, ForwardProtocol, ForwardVariant } from '../types.js';

export type ForwardEndpoint =
  | 'chat'
  | 'responses'
  | 'embeddings'
  | 'rerank'
  | 'anthropicMessages'
  | 'geminiGenerateContent'
  | 'geminiStreamGenerateContent'
  | 'geminiEmbedContent'
  | 'imageGenerations'
  | 'imageEdits';

export function normalizeBaseUrl(baseUrl: string): string {
  return (baseUrl || '').trim().replace(/\/+$/, '');
}

export function appendPath(baseUrl: string, path: string): string {
  const normalizedBase = normalizeBaseUrl(baseUrl);
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
}

export function appendQueryParam(url: string, key: string, value: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
}

export function endpointForTarget(protocol: ForwardProtocol | string, variant: ForwardVariant | string): ForwardEndpoint {
  if (protocol === 'anthropic') return 'anthropicMessages';
  if (protocol === 'google') {
    if (variant === 'embeddings' || variant === 'geminiEmbedContent') return 'geminiEmbedContent';
    return variant === 'stream-generate-content' ? 'geminiStreamGenerateContent' : 'geminiGenerateContent';
  }
  if (variant === 'responses') return 'responses';
  if (variant === 'embeddings') return 'embeddings';
  if (variant === 'rerank') return 'rerank';
  if (variant === 'image-generations') return 'imageGenerations';
  if (variant === 'image-edits') return 'imageEdits';
  return 'chat';
}

export interface ResolveEndpointUrlParams {
  baseUrl: string;
  endpoint: ForwardEndpoint;
  forwardModel: string;
  requestedModel?: string;
  apiKey?: string;
  customPath?: string;
  authMode?: ForwardAuthMode;
}

/**
 * Pure URL builder shared by runtime forwarding and frontend target preview.
 */
export function resolveEndpointUrl(params: ResolveEndpointUrlParams): string {
  const baseUrl = normalizeBaseUrl(params.baseUrl);
  const forwardModel = params.forwardModel || params.requestedModel || '';
  const requestedModel = params.requestedModel || forwardModel;
  const apiKey = params.apiKey || '';
  const authMode: ForwardAuthMode = params.authMode || 'header';
  const isGemini = params.endpoint.startsWith('gemini');

  if (params.customPath && params.customPath.trim()) {
    let rawPath = params.customPath.trim()
      .replace(/\{baseUrl\}/g, baseUrl)
      .replace(/\{model\}/g, encodeURIComponent(forwardModel))
      .replace(/\{forwardModel\}/g, encodeURIComponent(forwardModel))
      .replace(/\{requestedModel\}/g, encodeURIComponent(requestedModel))
      .replace(/\{apiKey\}/g, encodeURIComponent(apiKey));

    let url = /^https?:\/\//i.test(rawPath)
      ? rawPath
      : baseUrl
        ? appendPath(baseUrl, rawPath)
        : rawPath;

    if (isGemini) {
      if (params.endpoint === 'geminiStreamGenerateContent' && !/[?&]alt=/.test(url)) {
        url = appendQueryParam(url, 'alt', 'sse');
      }
      if ((authMode === 'query' || authMode === 'both') && apiKey && !/[?&]key=/.test(url)) {
        url = appendQueryParam(url, 'key', apiKey);
      }
    }
    return url;
  }

  if (!baseUrl) {
    throw new Error(`Model not configured for forwarding endpoint: ${params.endpoint}`);
  }

  const hasVersionSuffix = /\/(v\d+|v\d+beta|openai)$/i.test(baseUrl);

  switch (params.endpoint) {
    case 'chat':
      if (baseUrl.endsWith('/chat/completions')) return baseUrl;
      return appendPath(baseUrl, hasVersionSuffix ? '/chat/completions' : '/v1/chat/completions');

    case 'responses':
      if (baseUrl.endsWith('/responses')) return baseUrl;
      return appendPath(baseUrl, hasVersionSuffix ? '/responses' : '/v1/responses');

    case 'embeddings':
      if (baseUrl.endsWith('/embeddings')) return baseUrl;
      return appendPath(baseUrl, hasVersionSuffix ? '/embeddings' : '/v1/embeddings');

    case 'rerank':
      if (baseUrl.endsWith('/rerank')) return baseUrl;
      return appendPath(baseUrl, hasVersionSuffix ? '/rerank' : '/v1/rerank');

    case 'imageGenerations':
      if (baseUrl.endsWith('/images/generations')) return baseUrl;
      return appendPath(baseUrl, hasVersionSuffix ? '/images/generations' : '/v1/images/generations');

    case 'imageEdits':
      if (baseUrl.endsWith('/images/edits')) return baseUrl;
      return appendPath(baseUrl, hasVersionSuffix ? '/images/edits' : '/v1/images/edits');

    case 'anthropicMessages':
      if (baseUrl.endsWith('/messages')) return baseUrl;
      return appendPath(baseUrl, /\/v\d+$/i.test(baseUrl) ? '/messages' : '/v1/messages');

    case 'geminiGenerateContent':
    case 'geminiStreamGenerateContent':
    case 'geminiEmbedContent': {
      const action =
        params.endpoint === 'geminiStreamGenerateContent'
          ? 'streamGenerateContent'
          : params.endpoint === 'geminiEmbedContent'
            ? 'embedContent'
            : 'generateContent';
      const hasVersionInPath = /\/v\d+(beta\d*)?(\/|$)/i.test(baseUrl);
      const prefix = hasVersionInPath ? '' : '/v1beta';
      let url = `${baseUrl}${prefix}/models/${encodeURIComponent(forwardModel)}:${action}`;
      if (params.endpoint === 'geminiStreamGenerateContent') {
        url = appendQueryParam(url, 'alt', 'sse');
      }
      if ((authMode === 'query' || authMode === 'both') && apiKey) {
        url = appendQueryParam(url, 'key', apiKey);
      }
      return url;
    }

    default:
      throw new Error(`Unsupported forwarding endpoint: ${params.endpoint}`);
  }
}

export interface BuildForwardHeadersParams {
  protocol: ForwardProtocol | string;
  apiKey?: string;
  authMode?: ForwardAuthMode;
  providerHeaders?: Record<string, string>;
  modelHeaders?: Record<string, string>;
  targetHeaders?: Record<string, string>;
  includeContentType?: boolean;
}

/**
 * Builds upstream HTTP headers matching the target protocol and auth mode.
 */
export function buildForwardHeaders(params: BuildForwardHeadersParams): Record<string, string> {
  const headers: Record<string, string> = {};
  if (params.includeContentType !== false) {
    headers['Content-Type'] = 'application/json';
  }

  const apiKey = params.apiKey || '';
  const authMode: ForwardAuthMode = params.authMode || 'header';

  if (apiKey) {
    if (params.protocol === 'anthropic') {
      headers['x-api-key'] = apiKey;
      headers['anthropic-version'] = '2023-06-01';
    } else if (params.protocol === 'google') {
      if (authMode === 'header' || authMode === 'both') {
        headers['x-goog-api-key'] = apiKey;
      }
    } else if (params.protocol === 'azure') {
      headers['api-key'] = apiKey;
    } else {
      headers['Authorization'] = `Bearer ${apiKey}`;
    }
  } else if (params.protocol === 'anthropic') {
    headers['anthropic-version'] = '2023-06-01';
  }

  if (params.providerHeaders) Object.assign(headers, params.providerHeaders);
  if (params.modelHeaders) Object.assign(headers, params.modelHeaders);
  if (params.targetHeaders) Object.assign(headers, params.targetHeaders);

  return headers;
}

export function maskSecret(secret: string): string {
  if (!secret) return '';
  if (secret.length <= 8) return '****';
  return `${secret.slice(0, 4)}...${secret.slice(-4)}`;
}
