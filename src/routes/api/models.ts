import { Router, Request, Response } from 'express';
import type { Router as RouterType } from 'express';
import {
  getModel,
  getAllModels,
  getProviderById,
  addModel as storageAddModel,
  updateModel as storageUpdateModel,
  deleteModel as storageDeleteModel,
} from '../../storage.js';
import { broadcastModelsUpdate } from '../../websocket.js';
import { adminMiddleware } from '../../middleware.js';
import { selectModelTarget } from '../../forwarding/targets.js';
import {
  buildForwardHeaders,
  endpointForTarget,
  maskSecret,
  resolveEndpointUrl,
} from '../../forwarding/urlAndHeaders.js';
import type { ForwardVariant, Model, ModelTarget } from '../../types.js';

const router: RouterType = Router();

// GET /api/models - 获取模型列表（仅返回真实模型，不包括 Actions）
router.get('/', (req: Request, res: Response) => {
  const models = getAllModels();

  res.json({
    models,
    data: models, // 兼容两种格式
  });
});

// POST /api/models - 添加模型
router.post('/', adminMiddleware, async (req: Request, res: Response) => {
  const {
    id,
    owned_by,
    description,
    context_length,
    aliases,
    max_output_tokens,
    pricing,
    api_type,
    authMode,
    api_base_url,
    api_key,
    api_url_path,
    api_url_path_2,
    api_url_templates,
    forwardModelName,
    defaultHeaders,
    supported_features,
    require_api_key,
    icon,
    type,
    forwardingMode,
    providerId,
    nodeId,
    nodeGroupId,
    providerUid,
     commissionRatio,
     thinkingModel,
     thinkingModelType,
     targets,
  } = req.body;

  console.log('[Model API] POST /api/models - api_url_path:', api_url_path, 'api_url_path_2:', api_url_path_2);

  if (!id) {
    return res.status(400).json({ error: 'Model ID is required' });
  }

  if (!type) {
    return res.status(400).json({ error: 'Model type is required' });
  }

  if (getModel(id)) {
    return res.status(400).json({ error: 'Model already exists' });
  }

  try {
    const primaryTarget = Array.isArray(targets) && targets.length > 0 ? targets[0] : undefined;
    const newModel = await storageAddModel({
      id,
      owned_by: owned_by || 'custom',
      description: description || '',
      context_length: context_length || 4096,
      aliases,
      max_output_tokens,
      pricing,
      api_type: primaryTarget?.protocol ?? api_type,
      authMode: primaryTarget?.authMode ?? authMode,
      api_base_url,
      api_key,
      api_url_path: primaryTarget?.path ?? api_url_path,
      api_url_path_2: primaryTarget?.streamPath ?? api_url_path_2,
      api_url_templates,
      forwardModelName: primaryTarget?.model ?? forwardModelName,
      defaultHeaders,
      supported_features,
      require_api_key: require_api_key ?? true, // 默认需要 API Key
      icon,
      type,
      forwardingMode,
      providerId,
      nodeId,
      nodeGroupId,
      providerUid,
      commissionRatio,
      thinkingModel,
       thinkingModelType,
       targets,
    });
    console.log('[Model API] Created model - api_url_path:', newModel.api_url_path);
    broadcastModelsUpdate(getAllModels());
    res.json({ success: true, model: newModel });
  } catch {
    res.status(500).json({ error: 'Failed to add model' });
  }
});

// POST /api/models/preview-target - 预览模型最终请求 URL 与 Header
router.post('/preview-target', adminMiddleware, (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const draftModel: Model = {
      id: body.id || 'preview-model',
      object: 'model',
      created: Date.now(),
      owned_by: body.owned_by || 'custom',
      type: body.type || 'text',
      api_type: body.api_type,
      authMode: body.authMode,
      api_base_url: body.api_base_url,
      api_key: body.api_key,
      api_url_path: body.api_url_path,
      api_url_path_2: body.api_url_path_2,
      forwardModelName: body.forwardModelName,
      defaultHeaders: body.defaultHeaders,
      forwardingMode: body.forwardingMode,
      providerId: body.providerId,
      nodeId: body.nodeId,
      nodeGroupId: body.nodeGroupId,
      targets: Array.isArray(body.targets) ? body.targets : undefined,
    };

    const provider = draftModel.providerId ? getProviderById(draftModel.providerId) : undefined;
    const requestedVariant: ForwardVariant = body.entryVariant || 'chat-completions';
    const kinds: Array<'request' | 'stream'> = ['request', 'stream'];

    const previews = kinds.map((kind) => {
      const selected: ModelTarget = selectModelTarget(draftModel, requestedVariant, kind, provider?.api_type);
      const effectiveProvider = selected.providerId ? getProviderById(selected.providerId) : provider;
      const protocol = selected.protocol || effectiveProvider?.api_type || 'openai';
      const variant = selected.variant;
      const forwardModel = selected.model || draftModel.forwardModelName || draftModel.id;
      const endpoint = endpointForTarget(protocol, variant);

      const baseUrl = effectiveProvider?.api_base_url || draftModel.api_base_url || '';
      const rawKey = effectiveProvider?.keys?.find(k => k.enabled)?.key || draftModel.api_key || '';
      const maskedKey = rawKey ? maskSecret(rawKey) : '<api-key>';
      const customPath = (endpoint === 'imageEdits' || endpoint === 'geminiStreamGenerateContent')
        ? (selected.streamPath || draftModel.api_url_path_2 || selected.path || draftModel.api_url_path)
        : (selected.path || draftModel.api_url_path);

      if (draftModel.forwardingMode === 'node' || selected.nodeId) {
        return {
          kind,
          targetId: selected.id,
          protocol,
          variant,
          endpoint,
          forwardModel,
          transport: 'websocket-node',
          url: `ws://node/${selected.nodeId || draftModel.nodeId || draftModel.nodeGroupId || 'unknown'}`,
          headers: {},
        };
      }

      if (draftModel.forwardingMode === 'none') {
        return {
          kind,
          targetId: selected.id,
          protocol,
          variant,
          endpoint,
          forwardModel,
          transport: 'manual-or-mock',
          url: '(不转发：Mock / 人工回复)',
          headers: {},
        };
      }

      let url = '';
      let error: string | undefined;
      try {
        url = resolveEndpointUrl({
          baseUrl,
          endpoint,
          forwardModel,
          requestedModel: draftModel.id,
          apiKey: maskedKey,
          customPath,
          authMode: selected.authMode || draftModel.authMode,
        });
      } catch (err: any) {
        error = err?.message || '无法生成 URL';
      }

      const headers = buildForwardHeaders({
        protocol,
        apiKey: maskedKey,
        authMode: selected.authMode || draftModel.authMode,
        providerHeaders: effectiveProvider?.defaultHeaders,
        modelHeaders: draftModel.defaultHeaders,
        targetHeaders: selected.headers,
      });

      return {
        kind,
        targetId: selected.id,
        protocol,
        variant,
        endpoint,
        forwardModel,
        transport: 'http',
        method: 'POST',
        url,
        headers,
        error,
      };
    });

    res.json({ success: true, previews });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err?.message || 'Preview failed' });
  }
});

// PUT /api/models/:id(*) - 更新模型（支持模型ID包含"/"）
router.put('/:id(*)', adminMiddleware, async (req: Request, res: Response) => {
  const id = decodeURIComponent(req.params.id as string);
  const {
    newId,
    owned_by,
    description,
    context_length,
    aliases,
    max_output_tokens,
    pricing,
    api_type,
    authMode,
    api_base_url,
    api_key,
    api_url_path,
    api_url_path_2,
    api_url_templates,
    forwardModelName,
    defaultHeaders,
    supported_features,
    require_api_key,
    icon,
    allowManualReply,
    rpm,
    tpm,
    maxConcurrentRequests,
    concurrentQueues,
    allowOveruse,
    forwardingMode,
    providerId,
    nodeId,
    nodeGroupId,
    providerUid,
     thinkingModel,
     thinkingModelType,
     commissionRatio,
     targets,
  } = req.body;

  console.log('[Model API] PUT /api/models/' + id + ' - api_url_path:', api_url_path, 'api_url_path_2:', api_url_path_2);

  try {
    // 如果要修改ID，先检查新ID是否已存在
    if (newId && newId !== id) {
      if (getModel(newId)) {
        return res.status(400).json({ error: 'Model with new ID already exists' });
      }
    }

    const primaryTarget = Array.isArray(targets) && targets.length > 0 ? targets[0] : undefined;
    const updated = await storageUpdateModel(id, {
      ...(newId && newId !== id ? { id: newId } : {}), // 只在需要修改ID时才传递
      owned_by,
      description,
      context_length,
      aliases,
      max_output_tokens,
      pricing,
      api_type: primaryTarget?.protocol ?? api_type,
      authMode: primaryTarget?.authMode ?? authMode,
      api_base_url,
      api_key,
      api_url_path: primaryTarget?.path ?? api_url_path,
      api_url_path_2: primaryTarget?.streamPath ?? api_url_path_2,
      api_url_templates,
      forwardModelName: primaryTarget?.model ?? forwardModelName,
      defaultHeaders,
      supported_features,
      require_api_key,
      icon,
      allowManualReply,
      rpm,
      tpm,
      maxConcurrentRequests,
      concurrentQueues,
      allowOveruse,
      forwardingMode,
      providerId,
      nodeId,
      nodeGroupId,
      providerUid,
      thinkingModel,
      thinkingModelType,
       commissionRatio,
       ...(targets !== undefined ? { targets } : {}),
    });

    if (!updated) {
      return res.status(404).json({ error: 'Model not found' });
    }

    console.log('[Model API] Updated model - api_url_path:', updated.api_url_path);

    broadcastModelsUpdate(getAllModels());
    res.json({ success: true, model: updated });
  } catch {
    res.status(500).json({ error: 'Failed to update model' });
  }
});

// DELETE /api/models/:id(*) - 删除模型（支持模型ID包含"/"）
router.delete('/:id(*)', adminMiddleware, async (req: Request, res: Response) => {
  const id = decodeURIComponent(req.params.id as string);

  try {
    const deleted = await storageDeleteModel(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Model not found' });
    }
    broadcastModelsUpdate(getAllModels());
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete model' });
  }
});

export default router;
