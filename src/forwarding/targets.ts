import type { ForwardProtocol, ForwardVariant, Model, ModelTarget } from '../types.js';

export type TargetRequestKind = 'request' | 'stream';

function effectiveLegacyProtocol(model: Model, providerApiType?: ForwardProtocol): ForwardProtocol {
  return model.api_type || providerApiType || 'openai';
}

function legacyVariant(model: Model, kind: TargetRequestKind, providerApiType?: ForwardProtocol): ForwardVariant {
  const protocol = effectiveLegacyProtocol(model, providerApiType);
  if (protocol === 'google') {
    return kind === 'stream' ? 'stream-generate-content' : 'generate-content';
  }
  if (protocol === 'anthropic') return 'messages';
  if (model.type === 'responses') return 'responses';
  if (model.type === 'embedding') return 'embeddings';
  if (model.type === 'rerank') return 'rerank';
  return 'chat-completions';
}

const CHAT_LIKE_VARIANTS = new Set<ForwardVariant>([
  'chat-completions',
  'responses',
  'messages',
  'generate-content',
  'stream-generate-content',
]);

function variantMatches(target: ModelTarget, variant: ForwardVariant, kind: TargetRequestKind): boolean {
  if (target.variant === variant) return true;
  if (variant === 'generate-content' || variant === 'stream-generate-content') {
    if (target.variant === 'generate-content' || target.variant === 'stream-generate-content') {
      return true;
    }
  }
  if (CHAT_LIKE_VARIANTS.has(variant)) {
    if (kind === 'stream') {
      return ['chat-completions', 'responses', 'messages', 'stream-generate-content', 'generate-content'].includes(target.variant);
    }
    return ['chat-completions', 'responses', 'messages', 'generate-content', 'stream-generate-content'].includes(target.variant);
  }
  return false;
}

/** Select one upstream variant without exposing provider details to routes. */
export function selectModelTarget(
  model: Model,
  requestedVariant: ForwardVariant,
  kind: TargetRequestKind = 'request',
  providerApiType?: ForwardProtocol
): ModelTarget {
  const targets = (model.targets || [])
    .filter(target => target.enabled !== false)
    .sort((a, b) => {
      const score = (target: ModelTarget) => {
        if (target.variant === requestedVariant) return 100;
        if (!CHAT_LIKE_VARIANTS.has(requestedVariant)) return 0;
        if (kind === 'stream') {
          return target.variant === 'stream-generate-content' ? 90
            : target.variant === 'responses' ? 80
            : target.variant === 'messages' ? 70
            : target.variant === 'chat-completions' ? 60
            : target.variant === 'generate-content' ? 50 : 0;
        }
        return target.variant === 'generate-content' ? 90
          : target.variant === 'responses' ? 80
          : target.variant === 'messages' ? 70
          : target.variant === 'chat-completions' ? 60
          : target.variant === 'stream-generate-content' ? 50 : 0;
      };
      return score(b) - score(a) || (a.priority || 0) - (b.priority || 0);
    });

  const exact = targets.find(target => variantMatches(target, requestedVariant, kind));
  if (exact) return exact;

  const legacy = targets.find(target => target.variant === legacyVariant(model, kind, providerApiType));
  if (legacy) return legacy;

  const protocol = effectiveLegacyProtocol(model, providerApiType);
  return {
    id: 'legacy-default',
    protocol,
    variant: legacyVariant(model, kind, providerApiType),
    model: model.forwardModelName,
    path: model.api_url_path,
    streamPath: model.api_url_path_2,
    providerId: model.providerId,
    nodeId: model.nodeId,
    authMode: model.authMode,
  };
}

export function applyModelTarget(
  model: Model,
  requestedVariant: ForwardVariant,
  kind: TargetRequestKind = 'request',
  providerApiType?: ForwardProtocol
): Model {
  const target = selectModelTarget(model, requestedVariant, kind, providerApiType);
  return {
    ...model,
    api_type: target.protocol,
    authMode: target.authMode || model.authMode,
    forwardModelName: target.model || model.forwardModelName,
    api_url_path: target.path || model.api_url_path,
    api_url_path_2: target.streamPath || model.api_url_path_2,
    providerId: target.providerId || model.providerId,
    nodeId: target.nodeId || model.nodeId,
    forwardingMode: target.nodeId ? 'node' : target.providerId ? 'provider' : model.forwardingMode,
    defaultHeaders: {
      ...(model.defaultHeaders || {}),
      ...(target.headers || {}),
    },
  };
}
