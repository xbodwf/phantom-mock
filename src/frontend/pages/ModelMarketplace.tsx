import { useState, useMemo } from 'react';
import {
  Box,
  Container,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Stack,
  Chip,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Typography,
  Divider,
  Snackbar,
  InputAdornment,
} from '@mui/material';
import { Search, X, MessageSquare, BookOpen, Key, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { ModelCard } from '../components/ModelCard';
import { SearchField } from '../components/ui/SearchField';
import { copyToClipboard } from '../utils/clipboard';
import type { Model } from '../../types.js';
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '../utils/currency';

// 根据模型类型获取支持的端点
function getSupportedEndpoints(modelType?: string, modelId?: string): string[] {
  const model = modelId || '{model_id}';
  const endpoints: Record<string, string[]> = {
    text: ['/v1/chat/completions', '/v1/responses', '/v1/messages', `/v1beta/models/${model}:generateContent`, `/v1beta/models/${model}:streamGenerateContent`],
    responses: ['/v1/chat/completions', '/v1/responses', '/v1/messages', `/v1beta/models/${model}:generateContent`, `/v1beta/models/${model}:streamGenerateContent`],
    image: ['/v1/images/generations', '/v1/images/edits', `/v1beta/models/${model}:generateContent`],
    embedding: ['/v1/embeddings', `/v1beta/models/${model}:embedContent`],
    video: ['/v1/videos/generations', `/v1beta/models/${model}:generateContent`],
    tts: [],
    stt: [],
    rerank: ['/v1/rerank'],
    responses: ['/v1/responses'],
  };
  return endpoints[modelType || 'text'] || endpoints.text;
}

interface ModelMarketplaceProps {
  models: Model[];
  onSelectModel?: (model: Model) => void;
}

export function ModelMarketplace({ models, onSelectModel }: ModelMarketplaceProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedProvider, setSelectedProvider] = useState<string>('all');
  const [selectedFeature, setSelectedFeature] = useState<string>('all');
  const [priceRange, setPriceRange] = useState<[number, number]>([0, 1]);
  const [selectedModel, setSelectedModel] = useState<Model | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [filterDialogOpen, setFilterDialogOpen] = useState(false);

  // 获取唯一的提供商
  const providers = useMemo(() => {
    const unique = new Set(models.map(m => m.owned_by));
    return Array.from(unique).sort();
  }, [models]);

  // 获取所有分类
  const categories = useMemo(() => {
    const unique = new Set(models.map(m => m.type || 'text'));
    return Array.from(unique).sort();
  }, [models]);

  // 获取所有能力/特性
  const allFeatures = useMemo(() => {
    const features = new Set<string>();
    models.forEach(model => {
      model.supported_features?.forEach(f => features.add(f));
    });
    return Array.from(features).sort();
  }, [models]);

  // 过滤模型
  const filteredModels = useMemo(() => {
    return models.filter(model => {
      // 搜索过滤
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        if (
          !model.id.toLowerCase().includes(query) &&
          !model.description?.toLowerCase().includes(query) &&
          !model.owned_by.toLowerCase().includes(query)
        ) {
          return false;
        }
      }

      // 分类过滤
      if (selectedCategory !== 'all' && (model.type || 'text') !== selectedCategory) {
        return false;
      }

      // 提供商过滤
      if (selectedProvider !== 'all' && model.owned_by !== selectedProvider) {
        return false;
      }

      // 能力过滤
      if (selectedFeature !== 'all') {
        if (!model.supported_features?.includes(selectedFeature)) {
          return false;
        }
      }

      // 价格过滤
      const modelPrice = model.pricing?.type === 'request'
        ? (model.pricing?.perRequest || 0)
        : (model.pricing?.input || 0);
      if (modelPrice < priceRange[0] || modelPrice > priceRange[1]) {
        return false;
      }

      return true;
    });
  }, [models, searchQuery, selectedCategory, selectedProvider, selectedFeature, priceRange]);

  const handlePreview = (model: Model) => {
    setSelectedModel(model);
    setShowDetails(true);
  };

  const handleSelect = (model: Model) => {
    copyToClipboard(model.id)
      .then(() => setSnackbarOpen(true))
      .catch(() => console.warn('Failed to copy to clipboard'));

    if (onSelectModel) {
      onSelectModel(model);
    }
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedProvider('all');
    setSelectedFeature('all');
    setPriceRange([0, 1]);
  };

  const hasActiveFilters = searchQuery || selectedCategory !== 'all' || selectedProvider !== 'all' || selectedFeature !== 'all';

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      {/* Material You Hero Banner */}
      <Box
        sx={{
          mb: 4,
          p: { xs: 2.5, md: 3.5 },
          borderRadius: 4,
          bgcolor: 'surfaceContainerHigh',
          border: '1px solid',
          borderColor: 'outlineVariant',
          display: 'flex',
          flexDirection: { xs: 'column', md: 'row' },
          alignItems: { xs: 'flex-start', md: 'center' },
          justifyContent: 'space-between',
          gap: 3,
        }}
      >
        <Box sx={{ maxWidth: 680 }}>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
            <Chip
              icon={<Sparkles size={14} />}
              label="Unified AI Gateway"
              size="small"
              sx={{
                bgcolor: 'primaryContainer',
                color: 'onPrimaryContainer',
                fontWeight: 700,
              }}
            />
            <Chip size="small" variant="outlined" label={`${models.length} 个可用模型`} />
          </Stack>
          <Typography variant="h4" sx={{ fontWeight: 800, mb: 1, letterSpacing: '-0.02em' }}>
            {t('models.title')}
          </Typography>
          <Typography variant="body1" sx={{ color: 'text.secondary', mb: 2, lineHeight: 1.6 }}>
            任意入口协议（OpenAI Chat / Responses · Anthropic Messages · Google Gemini）一键路由至全网模型，透明按百万 Token 计费。
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Chip size="small" label="/v1/chat/completions" variant="outlined" />
            <Chip size="small" label="/v1/responses" variant="outlined" />
            <Chip size="small" label="/v1/messages" variant="outlined" />
            <Chip size="small" label="/v1beta/models" variant="outlined" />
          </Stack>
        </Box>

        <Stack direction={{ xs: 'row', md: 'column' }} spacing={1.25} sx={{ flexShrink: 0, width: { xs: '100%', md: 190 } }}>
          <Button
            variant="contained"
            startIcon={<MessageSquare size={16} />}
            onClick={() => navigate(user ? '/chat' : '/login?redirect=/chat')}
            fullWidth
          >
            {user ? '打开在线对话' : '登录后对话'}
          </Button>
          <Button
            variant="outlined"
            startIcon={<Key size={16} />}
            onClick={() => navigate(user ? '/keys' : '/login?redirect=/keys')}
            fullWidth
          >
            {user ? '管理 API Key' : '登录获取 Key'}
          </Button>
          <Button
            variant="text"
            startIcon={<BookOpen size={16} />}
            onClick={() => navigate('/docs')}
            fullWidth
          >
            接入文档
          </Button>
        </Stack>
      </Box>

      {/* 搜索和过滤（Modrift 胶囊搜索栏 + 快捷分类胶囊） */}
      <Box sx={{ mb: 3.5 }}>
        <Stack spacing={1.75}>
          <SearchField
            value={searchQuery}
            onChange={setSearchQuery}
            onClear={() => setSearchQuery('')}
            placeholder={t('models.searchPlaceholder')}
          />

          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            {[
              { value: 'all', label: '全部模型' },
              { value: 'text', label: '对话 / 推理' },
              { value: 'image', label: '图像生成' },
              { value: 'embedding', label: '向量嵌入' },
              { value: 'rerank', label: '重排序' },
            ].map((cat) => (
              <Chip
                key={cat.value}
                label={cat.label}
                clickable
                onClick={() => setSelectedCategory(cat.value)}
                color={selectedCategory === cat.value ? 'primary' : 'default'}
                variant={selectedCategory === cat.value ? 'filled' : 'outlined'}
                sx={{ borderRadius: 999 }}
              />
            ))}
            <Box sx={{ flex: 1 }} />
            <Button
              size="small"
              variant="outlined"
              onClick={() => setFilterDialogOpen(true)}
            >
              {t('models.filter')}
            </Button>
            {hasActiveFilters && (
              <Button
                size="small"
                variant="text"
                startIcon={<X size={15} />}
                onClick={handleClearFilters}
              >
                {t('models.clearFilters')}
              </Button>
            )}
          </Stack>
        </Stack>
      </Box>

      {/* 结果计数 */}
      <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
        {t('models.showing', { count: filteredModels.length, total: models.length })}
      </Typography>

      {/* 模型网格 */}
      {filteredModels.length > 0 ? (
        <Box className="stagger" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(3, 1fr)', lg: 'repeat(4, 1fr)' }, gap: 3 }}>
          {filteredModels.map((model) => (
            <ModelCard
              key={model.id}
              model={model}
              onSelect={handleSelect}
              onPreview={handlePreview}
            />
          ))}
        </Box>
      ) : (
        <Box
          sx={{
            textAlign: 'center',
            py: 8,
            color: 'text.secondary',
          }}
        >
          <Typography variant="h6">{t('models.noModels')}</Typography>
          <Typography variant="body2">{t('models.tryAdjust')}</Typography>
        </Box>
      )}

      {/* 模型详情对话框 */}
      <Dialog open={showDetails} onClose={() => setShowDetails(false)} maxWidth="sm" fullWidth>
        {selectedModel && (
          <>
            <DialogTitle>{selectedModel.id}</DialogTitle>
            <DialogContent>
              <Stack spacing={2} sx={{ mt: 2 }}>
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 0.5 }}>
                    {t('models.details.provider')}
                  </Typography>
                  <Typography variant="body2">{selectedModel.owned_by}</Typography>
                </Box>

                <Divider />

                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 0.5 }}>
                    {t('models.details.description')}
                  </Typography>
                  <Typography variant="body2">{selectedModel.description || t('models.noDescription')}</Typography>
                </Box>

                {selectedModel.pricing && (
                  <>
                    <Divider />
                    <Box>
                      <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1 }}>
                        {t('models.details.pricing')}
                      </Typography>
                      <Stack spacing={0.5}>
                        {selectedModel.pricing.type === 'request' && selectedModel.pricing.perRequest ? (
                          <Typography variant="body2">
                            {formatCurrency(selectedModel.pricing.perRequest)}/request
                          </Typography>
                        ) : (
                          <>
                            {selectedModel.pricing.input && (
                              <Typography variant="body2">
                                {t('models.details.input')}: {formatCurrency(selectedModel.pricing.unit === 'M' ? selectedModel.pricing.input : selectedModel.pricing.input * 1000)}/M toks
                              </Typography>
                            )}
                            {selectedModel.pricing.output && (
                              <Typography variant="body2">
                                {t('models.details.output')}: {formatCurrency(selectedModel.pricing.unit === 'M' ? selectedModel.pricing.output : selectedModel.pricing.output * 1000)}/M toks
                              </Typography>
                            )}
                            {selectedModel.pricing.cacheRead ? (
                              <Typography variant="body2">
                                {t('models.details.cacheRead')}: {formatCurrency(selectedModel.pricing.unit === 'M' ? selectedModel.pricing.cacheRead : selectedModel.pricing.cacheRead * 1000)}/M toks
                              </Typography>
                            ) : null}
                          </>
                        )}
                      </Stack>
                    </Box>
                  </>
                )}

                {selectedModel.supported_features && selectedModel.supported_features.length > 0 && (
                  <>
                    <Divider />
                    <Box>
                      <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1 }}>
                        {t('models.details.features')}
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                        {selectedModel.supported_features.map((feature) => (
                          <Chip key={feature} label={feature} size="small" />
                        ))}
                      </Box>
                    </Box>
                  </>
                )}

                <Divider />
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1 }}>
                    {t('models.details.endpoints', 'Supported Endpoints')}
                  </Typography>
                  <Stack spacing={0.5}>
                    {getSupportedEndpoints(selectedModel.type, selectedModel.id).map((endpoint) => (
                      <Typography
                        key={endpoint}
                        variant="body2"
                        sx={{
                          fontFamily: 'monospace',
                          fontSize: '0.85rem',
                          p: 0.75,
                          bgcolor: 'action.hover',
                          borderRadius: 0.5,
                        }}
                      >
                        {endpoint}
                      </Typography>
                    ))}
                  </Stack>
                </Box>

                {selectedModel.context_length && (
                  <>
                    <Divider />
                    <Box>
                      <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 0.5 }}>
                        {t('models.details.contextLength')}
                      </Typography>
                      <Typography variant="body2">
                        {(selectedModel.context_length / 1000000).toFixed(1)}M {t('models.details.tokens')}
                      </Typography>
                    </Box>
                  </>
                )}
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setShowDetails(false)}>{t('common.close')}</Button>
              <Button
                variant="contained"
                onClick={() => {
                  handleSelect(selectedModel);
                  setShowDetails(false);
                }}
              >
                {t('models.selectModel')}
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* 复制成功提示 */}
      <Snackbar
        open={snackbarOpen}
        autoHideDuration={2000}
        onClose={() => setSnackbarOpen(false)}
        message={t('models.copiedToClipboard')}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />

      {/* 筛选对话框 */}
      <Dialog open={filterDialogOpen} onClose={() => setFilterDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{t('models.filter')}</DialogTitle>
        <DialogContent>
          <Stack spacing={3} sx={{ mt: 2 }}>
            {/* 分类 */}
            <FormControl fullWidth>
              <InputLabel>{t('models.category')}</InputLabel>
              <Select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                label={t('models.category')}
              >
                <MenuItem value="all">{t('models.allCategories')}</MenuItem>
                {categories.map((cat) => (
                  <MenuItem key={cat} value={cat}>
                    {cat}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            {/* 提供商 */}
            <FormControl fullWidth>
              <InputLabel>{t('models.provider')}</InputLabel>
              <Select
                value={selectedProvider}
                onChange={(e) => setSelectedProvider(e.target.value)}
                label={t('models.provider')}
              >
                <MenuItem value="all">{t('models.allProviders')}</MenuItem>
                {providers.map((provider) => (
                  <MenuItem key={provider} value={provider}>
                    {provider}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            {/* 能力/特性 */}
            <FormControl fullWidth>
              <InputLabel>{t('models.feature')}</InputLabel>
              <Select
                value={selectedFeature}
                onChange={(e) => setSelectedFeature(e.target.value)}
                label={t('models.feature')}
              >
                <MenuItem value="all">{t('models.allFeatures')}</MenuItem>
                {allFeatures.map((feature) => (
                  <MenuItem key={feature} value={feature}>
                    {feature}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            {/* 价格范围 */}
            <FormControl fullWidth>
              <InputLabel>{t('models.priceRange')}</InputLabel>
              <Select
                value={`${priceRange[0]}-${priceRange[1]}`}
                onChange={(e) => {
                  const [min, max] = e.target.value.split('-').map(Number);
                  setPriceRange([min, max]);
                }}
                label={t('models.priceRange')}
              >
                <MenuItem value="0-1">{t('models.allPrices')}</MenuItem>
                <MenuItem value="0-0.1">Free - 🔮0.1</MenuItem>
                <MenuItem value="0.1-0.5">🔮0.1 - 🔮0.5</MenuItem>
                <MenuItem value="0.5-1">🔮0.5 - 🔮1</MenuItem>
              </Select>
            </FormControl>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFilterDialogOpen(false)}>{t('common.cancel')}</Button>
          <Button
            variant="contained"
            onClick={() => setFilterDialogOpen(false)}
          >
            {t('common.confirm')}
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
