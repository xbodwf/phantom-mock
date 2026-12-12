import { Router, Request, Response } from 'express';
import { getAllModels, getModel } from '../../storage.js';

const router: Router = Router();

/**
 * 标准 OpenAI /v1/models 模型对象（剥离 icon、pricing 等非规范字段，也不再混入 actions）
 */
const sanitizeModel = (model: any) => {
  return {
    id: model.id,
    object: 'model',
    created: model.created,
    owned_by: model.owned_by,
  };
};

/**
 * GET /v1/models - 获取标准模型列表
 */
router.get('/', (_req: Request, res: Response) => {
  const allModels = getAllModels() || [];
  const data = allModels.map((model) => sanitizeModel(model));

  res.json({
    object: 'list',
    data,
  });
});

/**
 * GET /v1/models/:id(*) - 获取单个标准模型信息
 */
router.get('/:id(*)', (req: Request, res: Response) => {
  const modelId = decodeURIComponent(req.params.id as string);
  const model = getModel(modelId);

  if (!model) {
    return res.status(404).json({
      error: {
        message: 'Model not found',
        type: 'invalid_request_error',
      },
    });
  }

  res.json(sanitizeModel(model));
});

export default router;
