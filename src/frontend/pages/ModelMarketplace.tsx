import { useState, useMemo } from 'react';
import {
  Box,
  Container,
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
  List,
  ListItemButton,
  ListItemText,
  useTheme,
  alpha,
} from '@mui/material';
import {
  ArrowRight,
  MessageSquare,
  BookOpen,
  Key,
  Sparkles,
  Copy,
  Layers,
  Cpu,
  RotateCcw,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { SearchField } from '../components/ui/SearchField';
import { ModelIcon } from '../components/ModelIcon';
import { copyToClipboard } from '../utils/clipboard';
import type { Model } from '../../types.js';
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '../utils/currency';

function getSupportedEndpoints(modelType?: string, modelId?: string): string[] {
  const model = modelId || '{model_id}';
  const endpoints: Record<string, string[]> = {
    text: [
      '/v1/chat/completions',
      '/v1/responses',
      '/v1/messages',
      `/v1beta/models/${model}:generateContent`,
      `/v1beta/models/${model}:streamGenerateContent`,
    ],
    responses: [
      '/v1/chat/completions',
      '/v1/responses',
      '/v1/messages',
      `/v1beta/models/${model}:generateContent`,
    ],
    image: ['/v1/images/generations', '/v1/images/edits', `/v1beta/models/${model}:generateContent`],
    embedding: ['/v1/embeddings', `/v1beta/models/${model}:embedContent`],
    video: ['/v1/videos/generations', `/v1beta/models/${model}:generateContent`],
    tts: ['/v1/audio/speech'],
    stt: ['/v1/audio/transcriptions'],
    rerank: ['/v1/rerank'],
  };
  return endpoints[modelType || 'text'] || endpoints.text;
}

function formatContextLen(len?: number): string {
  if (!len) return '-';
  if (len >= 1000000) return `${(len / 1000000).toFixed(len % 1000000 === 0 ? 0 : 1)}M`;
  if (len >= 1000) return `${Math.round(len / 1000)}K`;
  return String(len);
}

interface ModelMarketplaceProps {
  models: Model[];
  onSelectModel?: (model: Model) => void;
}

export function ModelMarketplace({ models, onSelectModel }: ModelMarketplaceProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedProvider, setSelectedProvider] = useState<string>('all');
  const [selectedFeature, setSelectedFeature] = useState<string>('all');
  const [selectedModel, setSelectedModel] = useState<Model | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [snackbarMsg, setSnackbarMsg] = useState('');

  const providers = useMemo(() => {
    const unique = new Set(models.map((m) => m.owned_by).filter(Boolean));
    return Array.from(unique).sort();
  }, [models]);

  const categories = useMemo(() => {
    const unique = new Set(models.map((m) => m.type || 'text'));
    return Array.from(unique).sort();
  }, [models]);

  const allFeatures = useMemo(() => {
    const features = new Set<string>();
    models.forEach((model) => {
      model.supported_features?.forEach((f) => features.add(f));
    });
    return Array.from(features).sort();
  }, [models]);

  const filteredModels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return models.filter((model) => {
      if (q) {
        const hit =
          model.id.toLowerCase().includes(q) ||
          (model.description || '').toLowerCase().includes(q) ||
          (model.owned_by || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (selectedCategory !== 'all' && (model.type || 'text') !== selectedCategory) return false;
      if (selectedProvider !== 'all' && model.owned_by !== selectedProvider) return false;
      if (selectedFeature !== 'all' && !model.supported_features?.includes(selectedFeature)) return false;
      return true;
    });
  }, [models, searchQuery, selectedCategory, selectedProvider, selectedFeature]);

  const featuredModels = useMemo(() => models.slice(0, 5), [models]);

  const handleOpenDetail = (model: Model) => {
    setSelectedModel(model);
    setShowDetails(true);
    onSelectModel?.(model);
  };

  const handleCopy = (text: string) => {
    copyToClipboard(text)
      .then(() => setSnackbarMsg(t('common.copied', '已复制')))
      .catch(() => {});
  };

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedProvider('all');
    setSelectedFeature('all');
  };

  const gridLineColor =
    theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.05)';

  return (
    <Box sx={{ width: '100%' }}>
      {/* Modrift-style Grid Hero Banner */}
      <Box
        sx={{
          position: 'relative',
          overflow: 'hidden',
          borderBottom: `1px solid ${theme.palette.outlineVariant}`,
          backgroundImage: `linear-gradient(${gridLineColor} 1px, transparent 1px), linear-gradient(90deg, ${gridLineColor} 1px, transparent 1px)`,
          backgroundSize: '36px 36px',
          pt: { xs: 5, md: 7 },
          pb: { xs: 4, md: 5 },
          px: { xs: 2, sm: 3 },
        }}
      >
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            background: `radial-gradient(circle at 50% 20%, ${alpha(theme.palette.primary.main, 0.14)}, transparent 62%)`,
            pointerEvents: 'none',
          }}
        />
        <Container maxWidth="lg" sx={{ position: 'relative', textAlign: 'center' }}>
          <Box
            sx={{
              width: 48,
              height: 48,
              borderRadius: 3,
              mx: 'auto',
              mb: 2,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              bgcolor: theme.palette.primary.main,
              color: theme.palette.primary.contrastText,
              boxShadow: `0 8px 24px ${alpha(theme.palette.primary.main, 0.35)}`,
            }}
          >
            <Sparkles size={24} />
          </Box>

          <Typography
            variant="h3"
            sx={{
              fontWeight: 800,
              fontSize: { xs: '1.75rem', sm: '2.35rem', md: '2.75rem' },
              lineHeight: 1.15,
              mb: 1,
              letterSpacing: '-0.025em',
            }}
          >
            汇聚多种{' '}
            <Box component="span" sx={{ color: 'primary.main' }}>
              AI 模型与协议
            </Box>
          </Typography>

          <Typography
            variant="body1"
            color="text.secondary"
            sx={{ maxWidth: 560, mx: 'auto', mb: 3, fontSize: '0.92rem' }}
          >
            统一接入 OpenAI Chat / Responses、Anthropic Messages 与 Google Gemini 端点，实时预览、对话与计费。
          </Typography>

          <Stack direction="row" spacing={1.5} justifyContent="center" flexWrap="wrap" useFlexGap sx={{ mb: 4 }}>
            <Button
              variant="contained"
              endIcon={<ArrowRight size={16} />}
              onClick={() => {
                document.getElementById('discover-models')?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              浏览模型
            </Button>
            <Button
              variant="outlined"
              startIcon={<MessageSquare size={16} />}
              onClick={() => navigate(user ? '/chat' : '/login')}
            >
              {user ? '开始对话' : '登录使用'}
            </Button>
            <Button
              variant="outlined"
              startIcon={<BookOpen size={16} />}
              onClick={() => navigate('/docs')}
            >
              API 文档
            </Button>
          </Stack>

          {/* Featured 5-card quick strip */}
          {featuredModels.length > 0 && (
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: {
                  xs: '1fr',
                  sm: 'repeat(2, 1fr)',
                  md: `repeat(${Math.min(featuredModels.length, 5)}, 1fr)`,
                },
                gap: 1.5,
                textAlign: 'left',
              }}
            >
              {featuredModels.map((m) => (
                <Box
                  key={m.id}
                  onClick={() => handleOpenDetail(m)}
                  sx={{
                    p: 1.5,
                    borderRadius: 2.5,
                    bgcolor: theme.palette.surfaceContainerLow,
                    border: `1px solid ${theme.palette.outlineVariant}`,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.25,
                    transition: 'border-color 0.15s, transform 0.15s',
                    '&:hover': {
                      borderColor: theme.palette.primary.main,
                      transform: 'translateY(-1px)',
                    },
                  }}
                >
                  <ModelIcon modelId={m.id} icon={m.icon} apiType={m.api_type} size={36} />
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography variant="subtitle2" noWrap sx={{ fontWeight: 700, fontSize: '0.82rem' }}>
                      {m.id}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" noWrap display="block">
                      {m.description || m.owned_by}
                    </Typography>
                  </Box>
                </Box>
              ))}
            </Box>
          )}
        </Container>
      </Box>

      {/* Modrift Discovery Section: Search + Left Facet Sidebar + Horizontal Rows */}
      <Container id="discover-models" maxWidth="lg" sx={{ py: { xs: 3, md: 4 } }}>
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          sx={{ mb: 2 }}
        >
          <Typography variant="h5" sx={{ fontWeight: 700 }}>
            发现模型
          </Typography>
          <Typography variant="caption" color="text.secondary">
            共 {filteredModels.length} 个结果
          </Typography>
        </Stack>

        <Box sx={{ mb: 3 }}>
          <SearchField
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="搜索模型名称、描述或提供商..."
            size="small"
          />
        </Box>

        <Box sx={{ display: 'flex', gap: 3, alignItems: 'flex-start', flexDirection: { xs: 'column', md: 'row' } }}>
          {/* Left Facet Sidebar */}
          <Box
            sx={{
              width: { xs: '100%', md: 220 },
              flexShrink: 0,
              p: 1.5,
              borderRadius: 3,
              bgcolor: theme.palette.surfaceContainerLow,
              border: `1px solid ${theme.palette.outlineVariant}`,
            }}
          >
            <Typography
              variant="caption"
              sx={{ px: 1.25, py: 0.5, display: 'block', fontWeight: 700, color: 'text.secondary' }}
            >
              模型类型
            </Typography>
            <List dense disablePadding sx={{ mb: 1.5 }}>
              <ListItemButton
                selected={selectedCategory === 'all'}
                onClick={() => setSelectedCategory('all')}
              >
                <ListItemText primary="全部" primaryTypographyProps={{ fontSize: '0.8125rem' }} />
              </ListItemButton>
              {categories.map((cat) => (
                <ListItemButton
                  key={cat}
                  selected={selectedCategory === cat}
                  onClick={() => setSelectedCategory(cat)}
                >
                  <ListItemText
                    primary={cat}
                    primaryTypographyProps={{ fontSize: '0.8125rem', textTransform: 'capitalize' }}
                  />
                </ListItemButton>
              ))}
            </List>

            <Divider sx={{ my: 1 }} />

            <Typography
              variant="caption"
              sx={{ px: 1.25, py: 0.5, display: 'block', fontWeight: 700, color: 'text.secondary' }}
            >
              提供商
            </Typography>
            <Stack direction="row" flexWrap="wrap" gap={0.75} sx={{ px: 1, py: 0.5, mb: 1.5 }}>
              <Chip
                size="small"
                label="全部"
                onClick={() => setSelectedProvider('all')}
                color={selectedProvider === 'all' ? 'primary' : 'default'}
                variant={selectedProvider === 'all' ? 'filled' : 'outlined'}
              />
              {providers.map((p) => (
                <Chip
                  key={p}
                  size="small"
                  label={p}
                  onClick={() => setSelectedProvider(p)}
                  color={selectedProvider === p ? 'primary' : 'default'}
                  variant={selectedProvider === p ? 'filled' : 'outlined'}
                />
              ))}
            </Stack>

            {allFeatures.length > 0 && (
              <>
                <Divider sx={{ my: 1 }} />
                <Typography
                  variant="caption"
                  sx={{ px: 1.25, py: 0.5, display: 'block', fontWeight: 700, color: 'text.secondary' }}
                >
                  能力标签
                </Typography>
                <Stack direction="row" flexWrap="wrap" gap={0.75} sx={{ px: 1, py: 0.5, mb: 1.5 }}>
                  {allFeatures.slice(0, 10).map((f) => (
                    <Chip
                      key={f}
                      size="small"
                      label={f}
                      onClick={() => setSelectedFeature(selectedFeature === f ? 'all' : f)}
                      color={selectedFeature === f ? 'primary' : 'default'}
                      variant={selectedFeature === f ? 'filled' : 'outlined'}
                    />
                  ))}
                </Stack>
              </>
            )}

            <Button
              fullWidth
              size="small"
              variant="text"
              startIcon={<RotateCcw size={13} />}
              onClick={clearFilters}
              sx={{ mt: 0.5 }}
            >
              清除筛选
            </Button>
          </Box>

          {/* Right Horizontal Model Rows */}
          <Stack spacing={1.5} sx={{ flex: 1, minWidth: 0, width: '100%' }}>
            {filteredModels.length === 0 ? (
              <Box
                sx={{
                  py: 8,
                  textAlign: 'center',
                  borderRadius: 3,
                  bgcolor: theme.palette.surfaceContainerLow,
                  border: `1px solid ${theme.palette.outlineVariant}`,
                }}
              >
                <Typography color="text.secondary">没有找到匹配的模型</Typography>
              </Box>
            ) : (
              filteredModels.map((model) => {
                const endpoints = getSupportedEndpoints(model.type, model.id);
                const pricingType = model.pricing?.type || 'token';
                const inputPriceM =
                  pricingType === 'tiered'
                    ? (model.pricing?.tiered?.baseInputPrice ?? model.pricing?.input ?? 0) * 1000
                    : (model.pricing?.input || 0) * 1000;
                const outputPriceM =
                  pricingType === 'tiered'
                    ? (model.pricing?.tiered?.baseOutputPrice ?? model.pricing?.output ?? 0) * 1000
                    : (model.pricing?.output || 0) * 1000;
                const priceLabel =
                  pricingType === 'request'
                    ? model.pricing?.perRequest
                      ? `${formatCurrency(model.pricing.perRequest)} /req`
                      : '免费'
                    : inputPriceM === 0 && outputPriceM === 0
                      ? '免费'
                      : `${formatCurrency(inputPriceM)} / ${formatCurrency(outputPriceM)} /M`;

                return (
                  <Box
                    key={model.id}
                    onClick={() => handleOpenDetail(model)}
                    sx={{
                      p: { xs: 1.75, sm: 2.25 },
                      borderRadius: 3,
                      bgcolor: theme.palette.surfaceContainerLow,
                      border: `1px solid ${theme.palette.outlineVariant}`,
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: { xs: 'column', sm: 'row' },
                      alignItems: { sm: 'center' },
                      gap: 2,
                      transition: 'border-color 0.15s, background-color 0.15s',
                      '&:hover': {
                        borderColor: theme.palette.primary.main,
                        bgcolor: theme.palette.surfaceContainer,
                      },
                    }}
                  >
                    {/* Left: Model Icon + Info */}
                    <Box sx={{ display: 'flex', gap: 1.75, alignItems: 'flex-start', flex: 1, minWidth: 0 }}>
                      <ModelIcon modelId={model.id} icon={model.icon} apiType={model.api_type} size={44} />
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Stack direction="row" spacing={1} alignItems="baseline" flexWrap="wrap" useFlexGap>
                          <Typography variant="subtitle1" sx={{ fontWeight: 700, fontSize: '0.95rem' }}>
                            {model.id}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            by {model.owned_by}
                          </Typography>
                        </Stack>

                        {model.description && (
                          <Typography
                            variant="body2"
                            color="text.secondary"
                            sx={{
                              mt: 0.35,
                              mb: 1,
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                              fontSize: '0.8125rem',
                            }}
                          >
                            {model.description}
                          </Typography>
                        )}

                        <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 0.75 }}>
                          <Chip size="small" label={model.type || 'text'} variant="outlined" />
                          {endpoints.slice(0, 3).map((ep) => (
                            <Chip
                              key={ep}
                              size="small"
                              label={ep.replace(`/models/${model.id}`, '/models/{model}')}
                              variant="outlined"
                              sx={{ fontFamily: 'monospace' }}
                            />
                          ))}
                          {endpoints.length > 3 && (
                            <Chip size="small" label={`+${endpoints.length - 3}`} variant="outlined" />
                          )}
                        </Stack>
                      </Box>
                    </Box>

                    {/* Right: Context, Pricing & Quick Action */}
                    <Stack
                      direction={{ xs: 'row', sm: 'column' }}
                      alignItems={{ xs: 'center', sm: 'flex-end' }}
                      justifyContent="space-between"
                      spacing={0.75}
                      sx={{ flexShrink: 0, minWidth: { sm: 150 } }}
                    >
                      <Stack direction="row" spacing={1.5} alignItems="center">
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                          <Layers size={13} />
                          {formatContextLen(model.context_length)}
                        </Typography>
                        <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.primary' }}>
                          {priceLabel}
                        </Typography>
                      </Stack>

                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<MessageSquare size={13} />}
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(user ? '/chat' : '/login');
                        }}
                      >
                        对话
                      </Button>
                    </Stack>
                  </Box>
                );
              })
            )}
          </Stack>
        </Box>
      </Container>

      {/* Model Detail Dialog */}
      <Dialog open={showDetails} onClose={() => setShowDetails(false)} maxWidth="sm" fullWidth>
        {selectedModel && (
          <>
            <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5, pb: 1 }}>
              <ModelIcon modelId={selectedModel.id} icon={selectedModel.icon} apiType={selectedModel.api_type} size={36} />
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography variant="h6" noWrap sx={{ fontWeight: 700 }}>
                  {selectedModel.id}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {selectedModel.owned_by} · {selectedModel.type || 'text'}
                </Typography>
              </Box>
              <Button
                size="small"
                variant="outlined"
                startIcon={<Copy size={14} />}
                onClick={() => handleCopy(selectedModel.id)}
              >
                复制 ID
              </Button>
            </DialogTitle>
            <DialogContent dividers>
              <Stack spacing={2}>
                {selectedModel.description && (
                  <Typography variant="body2" color="text.secondary">
                    {selectedModel.description}
                  </Typography>
                )}

                <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: theme.palette.surfaceContainer }}>
                    <Typography variant="caption" color="text.secondary">
                      上下文长度
                    </Typography>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                      {formatContextLen(selectedModel.context_length)}
                    </Typography>
                  </Box>
                  <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: theme.palette.surfaceContainer }}>
                    <Typography variant="caption" color="text.secondary">
                      计费 (/M toks)
                    </Typography>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                      {selectedModel.pricing
                        ? `${formatCurrency(selectedModel.pricing.input * 1000, 2)} / ${formatCurrency(selectedModel.pricing.output * 1000, 2)}`
                        : '免费'}
                    </Typography>
                  </Box>
                </Box>

                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1, display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <Cpu size={15} />
                    支持的 API 端点
                  </Typography>
                  <Stack spacing={0.75}>
                    {getSupportedEndpoints(selectedModel.type, selectedModel.id).map((ep) => (
                      <Box
                        key={ep}
                        onClick={() => handleCopy(ep)}
                        sx={{
                          px: 1.5,
                          py: 0.75,
                          borderRadius: 2,
                          bgcolor: theme.palette.surfaceContainer,
                          border: `1px solid ${theme.palette.outlineVariant}`,
                          fontFamily: 'monospace',
                          fontSize: '0.78rem',
                          cursor: 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          '&:hover': { borderColor: theme.palette.primary.main },
                        }}
                      >
                        <span>{ep}</span>
                        <Copy size={13} />
                      </Box>
                    ))}
                  </Stack>
                </Box>
              </Stack>
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 2 }}>
              <Button onClick={() => setShowDetails(false)}>关闭</Button>
              <Button
                variant="outlined"
                startIcon={<Key size={15} />}
                onClick={() => navigate(user ? '/keys' : '/login')}
              >
                {user ? '管理密钥' : '获取密钥'}
              </Button>
              <Button
                variant="contained"
                startIcon={<MessageSquare size={15} />}
                onClick={() => navigate(user ? '/chat' : '/login')}
              >
                开始对话
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      <Snackbar
        open={Boolean(snackbarMsg)}
        autoHideDuration={1800}
        onClose={() => setSnackbarMsg('')}
        message={snackbarMsg}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </Box>
  );
}
