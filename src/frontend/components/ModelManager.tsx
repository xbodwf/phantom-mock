import { useState, useRef, useEffect } from 'react';
import {
  Box,
  Typography,
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TableContainer,
  Paper,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Chip,
  Tooltip,
  Stack,
  Fade,
  Card,
  CardContent,
  CardActions,
  useTheme,
  useMediaQuery,
  Stepper,
  Step,
  StepButton,
  Pagination,
  Divider,
  Alert,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  Avatar,
  CircularProgress,
  FormControlLabel,
  Switch,
} from '@mui/material';
import {
  Plus,
  Pencil,
  Trash2,
  DollarSign,
  Key,
  Link,
  Tag,
  Globe,
  Image,
  Upload,
  X,
  Gauge,
  Settings,
  Server,
  Cloud,
  Brain,
  MessageSquare,
  Zap,
  Sparkles,
} from 'lucide-react';
import { useServer } from '../contexts/ServerContext';
import type { ForwardAuthMode, Model, ModelTarget, ModelUpdateParams, Provider, Node } from '../types';
import { RequestPreviewPanel } from './models/RequestPreviewPanel';
import { TargetListEditor } from './models/TargetListEditor';
import { PageHeader } from './ui/PageHeader';
import { StatCard } from './ui/StatCard';
import { SearchField } from './ui/SearchField';
import { ModelIcon } from './ModelIcon';
import { useTranslation } from 'react-i18next';
import axios from 'axios';

// 格式化上下文大小
function formatContextLength(value?: number): string {
  if (!value) return '-';
  if (value >= 1000000) {
    return `${(value / 1000000).toFixed(1)}M`;
  }
  if (value >= 1000) {
    return `${(value / 1000).toFixed(0)}K`;
  }
  return value.toString();
}

// 获取模型名称的首字母缩写
function getModelInitials(modelId: string): string {
  // 移除常见前缀和特殊字符
  const cleanedId = modelId.replace(/^(gpt-|claude-|gemini-|deepseek-|llama-)/i, '');
  
  // 分割单词
  const words = cleanedId.split(/[-_]/);
  
  if (words.length >= 2) {
    // 取前两个单词的首字母
    return words.slice(0, 2).map(word => word.charAt(0).toUpperCase()).join('');
  } else if (cleanedId.length >= 2) {
    // 取前两个字符
    return cleanedId.substring(0, 2).toUpperCase();
  } else {
    // 返回单个字符
    return cleanedId.charAt(0).toUpperCase();
  }
}

// 解析用户输入的上下文大小
function parseContextLength(value: string): number {
  const trimmed = value.trim().toUpperCase();
  if (trimmed.endsWith('M')) {
    return Math.round(parseFloat(trimmed) * 1000000);
  }
  if (trimmed.endsWith('K')) {
    return Math.round(parseFloat(trimmed) * 1000);
  }
  return parseInt(trimmed) || 0;
}

type ApiType = 'openai' | 'anthropic' | 'google' | 'azure' | 'custom';
type ApiTemplateKey = 'chat' | 'embeddings' | 'rerank' | 'geminiGenerateContent' | 'geminiStreamGenerateContent' | 'geminiEmbedContent';

const API_TYPE_TO_TEMPLATE_KEY: Record<ApiType, ApiTemplateKey> = {
 openai: 'chat',
 anthropic: 'chat',
 azure: 'chat',
 custom: 'chat',
 google: 'geminiGenerateContent',
};

function getTemplateKeyByApiType(apiType: ApiType): ApiTemplateKey {
 return API_TYPE_TO_TEMPLATE_KEY[apiType] || 'chat';
}

function getTemplateValueByApiType(
 apiType: ApiType,
 templates: Partial<Record<ApiTemplateKey, string>> | undefined,
 fallback: string = ''
): string {
 const key = getTemplateKeyByApiType(apiType);
 return templates?.[key] || fallback;
}

function getApiTemplateLabelByType(apiType: ApiType): string {
 switch (apiType) {
 case 'google':
 return 'Gemini Generate URL Template';
 default:
 return 'URL Template';
 }
}

function getApiTemplatePlaceholderByType(apiType: ApiType): string {
 switch (apiType) {
 case 'google':
 return '{baseUrl}/v1beta/models/{forwardModel}:generateContent?key={apiKey}';
 default:
 return '{baseUrl}/chat/completions';
 }
}

interface FormData {
  id: string;
  owned_by: string;
  description: string;
  type: 'text' | 'image' | 'video' | 'tts' | 'stt' | 'embedding' | 'rerank' | 'responses';
  context_length: number;
  aliases: string;
  max_output_tokens: number;
  pricing_type: 'token' | 'request' | 'tiered';
  pricing_input: number;
  pricing_output: number;
  pricing_per_request: number;
  pricing_cache_read: number;
  // 阶梯计费
  tiered_base_on: 'total' | 'input' | 'output';
  tiered_tiers: Array<{
    min: number;
    max: number | null;
    pricePerToken?: number;
    inputMultiplier?: number;
    outputMultiplier?: number;
  }>;
  targets?: ModelTarget[];
  targets_json: string;
  // 转发模式
  forwardingMode: 'provider' | 'node' | 'none';
  providerId: string;
  nodeId: string;
  nodeGroupId: string;
  api_url_path: string;           // 相对路径
  api_url_path_2: string;         // 第二相对路径：图片编辑(openai) / 流式转发(gemini)
  api_type: ApiType;
  authMode?: ForwardAuthMode;
  forwardModelName: string;       // 转发时使用的模型名称
  api_url_templates: {
    chat: string;
    embeddings: string;
    rerank: string;
    geminiGenerateContent: string;
    geminiStreamGenerateContent: string;
    geminiEmbedContent: string;
  };
  supported_features: string;
  icon: string;
  allowManualReply: boolean;      // 是否允许人工回复
  thinkingModel: boolean;          // 是否启用思考模式
  thinkingModelType: 'openai' | 'deepseek' | 'gemini' | 'claude' | ''; // 思考模型类型
  // 新增字段
  rpm: number;
  tpm: number;
  maxConcurrentRequests: number;
  concurrentQueues: number;
  allowOveruse: number;
}

const defaultFormData: FormData = {
  id: '',
  owned_by: 'google',
  description: '',
  type: 'text',
  context_length: 1048576,
  aliases: '',
  max_output_tokens: 8192,
  pricing_type: 'token',
  pricing_input: 0,
  pricing_output: 0,
  pricing_per_request: 0,
  pricing_cache_read: 0,
  tiered_base_on: 'total',
  tiered_tiers: [{ min: 0, max: null, pricePerToken: 0 }],
  targets: undefined,
  targets_json: '',
  forwardingMode: 'none',
  providerId: '',
  nodeId: '',
  nodeGroupId: '',
  api_url_path: '',
  api_url_path_2: '',
  api_type: 'openai',
  authMode: 'header',
  forwardModelName: '',
  api_url_templates: {
    chat: '',
    embeddings: '',
    rerank: '',
    geminiGenerateContent: '',
    geminiStreamGenerateContent: '',
    geminiEmbedContent: '',
  },
  supported_features: '',
  icon: '',
  allowManualReply: false,
  thinkingModel: false,
  thinkingModelType: '',
  rpm: 0,
  tpm: 0,
  maxConcurrentRequests: 100,
  concurrentQueues: 10,
  allowOveruse: 0,
};

export default function ModelManager() {
  const { t } = useTranslation();
  const { models, addModel, updateModel, deleteModel } = useServer();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingModel, setEditingModel] = useState<Model | null>(null);
  const [formData, setFormData] = useState<FormData>(defaultFormData);
  const [activeTab, setActiveTab] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 12;

  // Providers 和 Nodes 状态
  const [providers, setProviders] = useState<Provider[]>([]);
  const [nodes, setNodes] = useState<Node[]>([]);
  const [nodeGroups, setNodeGroups] = useState<any[]>([]);

  // 图标相关状态
  const [availableIcons, setAvailableIcons] = useState<Array<{ filename: string; url: string }>>([]);
  const [loadingIcons, setLoadingIcons] = useState(false);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const theme = useTheme();
  const isSmall = useMediaQuery(theme.breakpoints.down('sm'));

  // 获取 providers 和 nodes
  const fetchProvidersAndNodes = async () => {
    const token = localStorage.getItem('token');
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    
    try {
      const [providersRes, nodesRes, groupsRes] = await Promise.all([
        axios.get('/api/admin/providers', { headers }),
        axios.get('/api/admin/nodes', { headers }),
        axios.get('/api/admin/node-groups', { headers }).catch(() => ({ data: { nodeGroups: [] } })),
      ]);
      setProviders(providersRes.data.providers || []);
      setNodes(nodesRes.data.nodes || []);
      setNodeGroups(groupsRes.data.nodeGroups || []);
    } catch (error) {
      console.error('Failed to fetch providers/nodes:', error);
    }
  };

  // 组件加载时获取 providers 和 nodes
  useEffect(() => {
    fetchProvidersAndNodes();
  }, []);

  // 获取可用图标列表
  const fetchAvailableIcons = async () => {
    setLoadingIcons(true);
    try {
      const token = localStorage.getItem('token');
      const headers: HeadersInit = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      const res = await fetch('/api/model-icons', { headers });
      if (res.ok) {
        const data = await res.json();
        setAvailableIcons(data.icons || []);
      }
    } catch (error) {
      console.error('Failed to fetch icons:', error);
    } finally {
      setLoadingIcons(false);
    }
  };

  // 上传图标
  const handleUploadIcon = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploadingIcon(true);
    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();
      formData.append('icon', file);

      const res = await fetch('/api/model-icons/upload', {
        method: 'POST',
        headers: token ? { 'Authorization': `Bearer ${token}` } : {},
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        // 选择刚上传的图标
        setFormData(prev => ({ ...prev, icon: data.icon.url }));
        // 刷新图标列表
        await fetchAvailableIcons();
      } else {
        const error = await res.json();
        alert(error.error || '上传失败');
      }
    } catch (error) {
      console.error('Failed to upload icon:', error);
      alert('上传失败');
    } finally {
      setUploadingIcon(false);
      // 清空文件输入
      if (event.target) {
        event.target.value = '';
      }
    }
  };

  // 打开对话框时加载图标列表
  const handleOpenDialog = (model?: Model) => {
    fetchAvailableIcons();
    fetchProvidersAndNodes();
    if (model) {
      setEditingModel(model);
      
      // 解析转发模式
      let forwardingMode: 'provider' | 'node' | 'none' = 'none';
      if (model.forwardingMode === 'provider' || model.providerId) {
        forwardingMode = 'provider';
      } else if (model.forwardingMode === 'node' || model.nodeId || model.nodeGroupId) {
        forwardingMode = 'node';
      }
      
      // 优先使用 api_url_path，兼容旧的 api_url_templates
      const templateKey = getTemplateKeyByApiType((model.api_type || 'openai') as ApiType);
      const api_url_path = model.api_url_path || model.api_url_templates?.[templateKey] || '';
      
      const initialTargets: ModelTarget[] | undefined =
        model.targets && model.targets.length > 0
          ? model.targets
          : forwardingMode === 'provider'
            ? [
                {
                  id: 'default',
                  protocol: (model.api_type || 'openai') as ApiType,
                  variant:
                    model.api_type === 'google'
                      ? 'generate-content'
                      : model.api_type === 'anthropic'
                        ? 'messages'
                        : 'chat-completions',
                  model: model.forwardModelName || undefined,
                  path: api_url_path || undefined,
                  streamPath: model.api_url_path_2 || undefined,
                  providerId: model.providerId || undefined,
                  authMode: model.authMode || (model.api_type === 'google' ? 'header' : undefined),
                  enabled: true,
                  priority: 0,
                },
              ]
            : undefined;

      setFormData({
        id: model.id,
        owned_by: model.owned_by,
        description: model.description || '',
        type: (model.type === 'responses' ? 'text' : model.type || 'text') as FormData['type'],
        context_length: model.context_length || 1048576,
        aliases: model.aliases?.join(', ') || '',
        max_output_tokens: model.max_output_tokens || 8192,
        pricing_type: model.pricing?.type || 'token',
        pricing_input: model.pricing?.input || 0,
        pricing_output: model.pricing?.output || 0,
        pricing_per_request: model.pricing?.perRequest || 0,
        pricing_cache_read: model.pricing?.cacheRead || 0,
        tiered_base_on: model.pricing?.tieredPricing?.baseOn || 'total',
         tiered_tiers: model.pricing?.tieredPricing?.tiers || [{ min: 0, max: null, pricePerToken: 0 }],
         targets: initialTargets,
         targets_json: initialTargets ? JSON.stringify(initialTargets, null, 2) : '',
        forwardingMode,
        providerId: model.providerId || '',
        nodeId: model.nodeId || '',
        nodeGroupId: model.nodeGroupId || '',
        api_url_path,
        api_url_path_2: model.api_url_path_2 || '',
        api_type: model.api_type || 'openai',
        authMode: model.authMode || 'header',
        forwardModelName: model.forwardModelName || '',
        api_url_templates: {
          chat: model.api_url_templates?.chat || '',
          embeddings: model.api_url_templates?.embeddings || '',
          rerank: model.api_url_templates?.rerank || '',
          geminiGenerateContent: model.api_url_templates?.geminiGenerateContent || '',
          geminiStreamGenerateContent: model.api_url_templates?.geminiStreamGenerateContent || '',
          geminiEmbedContent: model.api_url_templates?.geminiEmbedContent || '',
        },
        supported_features: model.supported_features?.join(', ') || '',
        icon: model.icon || '',
        allowManualReply: model.allowManualReply || false,
        thinkingModel: model.thinkingModel || false,
        thinkingModelType: model.thinkingModelType || '',
        rpm: model.rpm || 0,
        tpm: model.tpm || 0,
        maxConcurrentRequests: model.maxConcurrentRequests || 100,
        concurrentQueues: model.concurrentQueues || 10,
        allowOveruse: model.allowOveruse || 0,
      });
    } else {
      setEditingModel(null);
      setFormData(defaultFormData);
    }
    setActiveTab(0);
    setDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setDialogOpen(false);
    setEditingModel(null);
  };

  const handleSave = async () => {
    if (!formData.id.trim()) return;

    let targets: ModelTarget[] | undefined = formData.targets && formData.targets.length > 0 ? formData.targets : undefined;
    if (!targets && formData.targets_json.trim()) {
      try {
        const parsed = JSON.parse(formData.targets_json);
        if (!Array.isArray(parsed)) throw new Error('targets must be an array');
        targets = parsed;
      } catch {
        window.alert('targets JSON 格式错误');
        return;
      }
    }

    const primaryTarget = targets?.[0];
    const syncedApiType = (primaryTarget?.protocol || formData.api_type || 'openai') as ApiType;
    const syncedAuthMode = primaryTarget?.authMode || (syncedApiType === 'google' ? (formData.authMode || 'header') : undefined);
    const syncedForwardModel = primaryTarget?.model || formData.forwardModelName || undefined;
    const syncedPath = primaryTarget?.path || formData.api_url_path.trim() || undefined;
    const syncedStreamPath = primaryTarget?.streamPath || formData.api_url_path_2.trim() || undefined;

    // 根据转发模式设置相关字段
    const forwardingMode = formData.forwardingMode;
    const providerId = forwardingMode === 'provider' ? formData.providerId : undefined;
    const nodeId = forwardingMode === 'node' ? formData.nodeId : undefined;
    const nodeGroupId = forwardingMode === 'node' ? (formData.nodeGroupId || undefined) : undefined;

    const modelData = {
      id: formData.id,
      owned_by: formData.owned_by,
      description: formData.description,
      type: formData.type,
      context_length: formData.context_length,
      aliases: formData.aliases ? formData.aliases.split(',').map(s => s.trim()).filter(Boolean) : undefined,
      max_output_tokens: formData.max_output_tokens,
      pricing: (formData.pricing_type === 'token' && (formData.pricing_input > 0 || formData.pricing_output > 0 || formData.pricing_cache_read > 0)) ||
               (formData.pricing_type === 'request' && formData.pricing_per_request > 0) ||
               (formData.pricing_type === 'tiered' && formData.tiered_tiers.length > 0) ? {
        type: formData.pricing_type,
        input: formData.pricing_input,
        output: formData.pricing_output,
        perRequest: formData.pricing_per_request,
        cacheRead: formData.pricing_cache_read || undefined,
        tieredPricing: formData.pricing_type === 'tiered' ? {
          baseOn: formData.tiered_base_on,
           tiers: formData.tiered_tiers.filter(tier =>
             (tier.pricePerToken || 0) > 0 || (tier.inputMultiplier || 0) > 0 || (tier.outputMultiplier || 0) > 0,
           ),
        } : undefined,
      } : undefined,
      // 转发配置
      forwardingMode,
      providerId,
      nodeId,
      nodeGroupId,
      api_type: syncedApiType,
      authMode: syncedAuthMode,
      forwardModelName: syncedForwardModel,
      api_url_path: syncedPath,
      api_url_path_2: syncedStreamPath,
      supported_features: formData.supported_features ? formData.supported_features.split(',').map(s => s.trim()).filter(Boolean) : undefined,
      icon: formData.icon || undefined,
      allowManualReply: formData.allowManualReply,
      thinkingModel: formData.thinkingModel || undefined,
       thinkingModelType: (formData.thinkingModelType || undefined) as Model['thinkingModelType'],
      // 新增字段
      rpm: formData.rpm || undefined,
      tpm: formData.tpm || undefined,
      maxConcurrentRequests: formData.maxConcurrentRequests || undefined,
      concurrentQueues: formData.concurrentQueues || undefined,
       allowOveruse: formData.allowOveruse || undefined,
       targets,
    };

    if (editingModel) {
      if (formData.id !== editingModel.id) {
        const updateParams: ModelUpdateParams = { ...modelData, newId: formData.id };
        await updateModel(editingModel.id, updateParams);
      } else {
        await updateModel(editingModel.id, modelData);
      }
    } else {
      await addModel(modelData);
    }
    handleCloseDialog();
  };

  const handleDelete = async (id: string) => {
    if (confirm(t('models.manager.confirmDelete', { id }))) {
      await deleteModel(id);
    }
  };

  const ownerColors: Record<string, 'primary' | 'secondary' | 'success' | 'warning' | 'error' | 'info'> = {
    google: 'primary',
    anthropic: 'secondary',
    deepseek: 'success',
    openai: 'info',
  };

  const filteredModels = models.filter((m) => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const hit =
        m.id.toLowerCase().includes(q) ||
        (m.owned_by || '').toLowerCase().includes(q) ||
        (m.description || '').toLowerCase().includes(q);
      if (!hit) return false;
    }
    if (typeFilter !== 'all' && (m.type || 'text') !== typeFilter) return false;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filteredModels.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedModels = filteredModels.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const wizardSteps = ['基本信息', '定价与限流', '转发与路由', '预览与保存'];

  return (
    <Box>
      <PageHeader
        title="模型管理"
        subtitle="分步配置模型基础信息、计费限流、多端点路由策略与实时请求预览"
        actions={
          <Button
            variant="contained"
            startIcon={<Plus size={16} />}
            onClick={() => handleOpenDialog()}
          >
            {t('models.manager.addModel', '添加模型')}
          </Button>
        }
      />

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
          gap: 2,
          mb: 3,
        }}
      >
        <StatCard label="模型总数" value={models.length} icon={<Sparkles size={18} />} />
        <StatCard
          label="已配置转发"
          value={models.filter((m) => m.forwardingMode && m.forwardingMode !== 'none').length}
          icon={<Cloud size={18} />}
        />
        <StatCard
          label="支持多端点"
          value={models.filter((m) => (m.targets?.length || 0) > 0).length}
          icon={<Server size={18} />}
        />
      </Box>

      {/* Search & Filter bar */}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        alignItems={{ sm: 'center' }}
        justifyContent="space-between"
        sx={{ mb: 2.5 }}
      >
        <Box sx={{ flex: 1, maxWidth: { sm: 380 } }}>
          <SearchField
            value={searchQuery}
            onChange={(v) => {
              setSearchQuery(v);
              setPage(1);
            }}
            placeholder="搜索模型 ID、提供商或描述..."
            size="small"
          />
        </Box>
        <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
          {['all', 'text', 'image', 'embedding', 'rerank'].map((tp) => (
            <Chip
              key={tp}
              size="small"
              label={tp === 'all' ? '全部' : tp}
              onClick={() => {
                setTypeFilter(tp);
                setPage(1);
              }}
              color={typeFilter === tp ? 'primary' : 'default'}
              variant={typeFilter === tp ? 'filled' : 'outlined'}
            />
          ))}
        </Stack>
      </Stack>

      <Stack spacing={1.25}>
        {pagedModels.length === 0 ? (
          <Card>
            <CardContent sx={{ py: 6, textAlign: 'center' }}>
              <Typography color="text.secondary">没有找到匹配的模型</Typography>
            </CardContent>
          </Card>
        ) : (
          pagedModels.map((model) => (
            <Card key={model.id}>
              <CardContent
                sx={{
                  p: { xs: 1.75, sm: 2 },
                  '&:last-child': { pb: { xs: 1.75, sm: 2 } },
                  display: 'flex',
                  flexDirection: { xs: 'column', sm: 'row' },
                  alignItems: { sm: 'center' },
                  justifyContent: 'space-between',
                  gap: 2,
                }}
              >
                <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start', minWidth: 0, flex: 1 }}>
                  <ModelIcon modelId={model.id} icon={model.icon} apiType={model.api_type} size={40} />
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                      <Typography variant="subtitle2" sx={{ fontFamily: 'monospace', fontWeight: 700 }}>
                        {model.id}
                      </Typography>
                      <Chip
                        label={model.owned_by}
                        size="small"
                        color={ownerColors[model.owned_by] || 'default'}
                        variant="outlined"
                      />
                      <Chip
                        label={model.forwardingMode || 'none'}
                        size="small"
                        color={model.forwardingMode && model.forwardingMode !== 'none' ? 'success' : 'default'}
                        variant="outlined"
                      />
                      {(model.targets?.length || 0) > 0 && (
                        <Chip size="small" label={`${model.targets!.length} targets`} variant="outlined" />
                      )}
                    </Stack>
                    {model.description && (
                      <Typography variant="body2" color="text.secondary" noWrap sx={{ mt: 0.4 }}>
                        {model.description}
                      </Typography>
                    )}
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 0.75 }}>
                      <Chip size="small" label={`上下文 ${formatContextLength(model.context_length)}`} />
                      {model.max_output_tokens && (
                        <Chip size="small" label={`输出 ${formatContextLength(model.max_output_tokens)}`} />
                      )}
                      {model.pricing?.type === 'token' && (
                        <Chip
                          size="small"
                          label={`$${((model.pricing.input || 0) * 1000).toFixed(2)} / $${((model.pricing.output || 0) * 1000).toFixed(2)} /M`}
                        />
                      )}
                    </Stack>
                  </Box>
                </Box>

                <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<Pencil size={14} />}
                    onClick={() => handleOpenDialog(model)}
                  >
                    {t('common.edit')}
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    color="error"
                    startIcon={<Trash2 size={14} />}
                    onClick={() => handleDelete(model.id)}
                  >
                    {t('common.delete')}
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          ))
        )}
      </Stack>

      {totalPages > 1 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
          <Pagination
            count={totalPages}
            page={safePage}
            onChange={(_, v) => setPage(v)}
            color="primary"
            size={isSmall ? 'small' : 'medium'}
          />
        </Box>
      )}

      <Dialog
        open={dialogOpen}
        onClose={handleCloseDialog}
        fullWidth
        maxWidth="md"
        fullScreen={isSmall}
      >
        <DialogTitle sx={{ fontWeight: 700, pb: 1.5 }}>
          {editingModel ? `${t('models.manager.editModel')}: ${editingModel.id}` : t('models.manager.addModel')}
        </DialogTitle>
        <DialogContent>
          <Stepper nonLinear activeStep={activeTab} alternativeLabel={!isSmall} sx={{ mb: 3, pt: 1 }}>
            {wizardSteps.map((label, idx) => (
              <Step key={label}>
                <StepButton onClick={() => setActiveTab(idx)}>{label}</StepButton>
              </Step>
            ))}
          </Stepper>

            {activeTab === 0 && (
              <Stack spacing={2} sx={{ mt: 1 }}>
                <TextField
                  label={t('models.manager.modelId')}
                  fullWidth
                  value={formData.id}
                  onChange={(e) => setFormData({ ...formData, id: e.target.value })}
                  placeholder={t('models.manager.modelIdPlaceholder')}
                  size="small"
                />
                <TextField
                  label={t('models.provider')}
                  fullWidth
                  value={formData.owned_by}
                  onChange={(e) => setFormData({ ...formData, owned_by: e.target.value })}
                  placeholder={t('models.manager.providerPlaceholder')}
                  size="small"
                />
                <TextField
                  label={t('models.details.description')}
                  fullWidth
                  multiline
                  minRows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder={t('models.manager.descriptionPlaceholder')}
                  size="small"
                />
                <TextField
                  label={t('models.manager.contextLength')}
                  fullWidth
                  value={formData.context_length}
                  onChange={(e) => setFormData({ ...formData, context_length: parseContextLength(e.target.value) })}
                  placeholder={t('models.manager.contextLengthPlaceholder')}
                  helperText={`=${formatContextLength(formData.context_length)} tokens`}
                  size="small"
                />
                <TextField
                  label={t('models.manager.maxOutputTokens')}
                  fullWidth
                  value={formData.max_output_tokens}
                  onChange={(e) => setFormData({ ...formData, max_output_tokens: parseInt(e.target.value) || 8192 })}
                  placeholder="例如: 8192"
                  size="small"
                />
                <TextField
                  label={t('models.manager.aliases')}
                  fullWidth
                  value={formData.aliases}
                  onChange={(e) => setFormData({ ...formData, aliases: e.target.value })}
                  placeholder={t('models.manager.aliasesPlaceholder')}
                  helperText={t('models.manager.aliasesHelper')}
                  size="small"
                />

                {/* 模型类型 */}
                <FormControl fullWidth size="small">
                  <InputLabel id="model-type-label">{t('models.type')}</InputLabel>
                  <Select
                    labelId="model-type-label"
                    id="model-type-select"
                    value={formData.type}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value as any })}
                    label={t('models.type')}
                  >
                    <MenuItem value="text">Text</MenuItem>
                    <MenuItem value="image">Image</MenuItem>
                    <MenuItem value="video">Video</MenuItem>
                    <MenuItem value="tts">TTS</MenuItem>
                    <MenuItem value="stt">STT</MenuItem>
                    <MenuItem value="embedding">Embedding</MenuItem>
                    <MenuItem value="rerank">Rerank</MenuItem>
                  </Select>
                </FormControl>

                {/* 图标选择 */}
                <Box>
                  <Typography variant="subtitle2" sx={{ mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Image size={16} /> {t('models.manager.icon', '模型图标')}
                  </Typography>
                  
                  {/* 当前选中的图标 */}
                  {formData.icon && (
                    <Box sx={{ mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Avatar 
                        src={formData.icon} 
                        sx={{ width: 48, height: 48, borderRadius: 1 }}
                        variant="rounded"
                      >
                        <Image size={24} />
                      </Avatar>
                      <Typography variant="body2" color="text.secondary">
                        {formData.icon.split('/').pop()}
                      </Typography>
                      <IconButton 
                        size="small" 
                        onClick={() => setFormData({ ...formData, icon: '' })}
                        title={t('common.remove', '移除')}
                      >
                        <X size={16} />
                      </IconButton>
                    </Box>
                  )}
                  
                  {/* 上传按钮 */}
                  <Box sx={{ mb: 2 }}>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/gif,image/svg+xml,image/webp"
                      style={{ display: 'none' }}
                      ref={fileInputRef}
                      onChange={handleUploadIcon}
                    />
                    <Button
                      variant="outlined"
                      component="span"
                      startIcon={uploadingIcon ? <CircularProgress size={16} /> : <Upload size={16} />}
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingIcon}
                      size="small"
                    >
                      {uploadingIcon ? t('models.manager.uploading', '上传中...') : t('models.manager.uploadIcon', '上传新图标')}
                    </Button>
                  </Box>
                  
                  {/* 已有图标列表 */}
                  {loadingIcons ? (
                    <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                      <CircularProgress size={24} />
                    </Box>
                  ) : availableIcons.length > 0 ? (
                    <Box>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                        {t('models.manager.selectIcon', '选择已有图标')}:
                      </Typography>
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                        {availableIcons.map((icon) => (
                          <Tooltip key={icon.filename} title={icon.filename}>
                            <Avatar
                              src={icon.url}
                              sx={{
                                width: 40,
                                height: 40,
                                borderRadius: 1,
                                cursor: 'pointer',
                                border: formData.icon === icon.url ? '2px solid' : '1px solid',
                                borderColor: formData.icon === icon.url ? 'primary.main' : 'divider',
                                '&:hover': { opacity: 0.8 },
                              }}
                              variant="rounded"
                              onClick={() => setFormData({ ...formData, icon: icon.url })}
                            />
                          </Tooltip>
                        ))}
                      </Box>
                    </Box>
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      {t('models.manager.noIcons', '暂无已上传的图标')}
                    </Typography>
                  )}
                </Box>
              </Stack>
            )}

            {activeTab === 1 && (
              <Stack spacing={2} sx={{ mt: 1 }}>
                <Alert severity="info" sx={{ mb: 1 }}>
                  {t('models.manager.advancedInfo')}
                </Alert>
                
                <Typography variant="subtitle2" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <DollarSign size={16} /> {t('models.manager.pricingTitle')}
                </Typography>
                <FormControl fullWidth size="small">
                  <InputLabel>{t('models.manager.pricingType')}</InputLabel>
                  <Select
                    value={formData.pricing_type}
                    label={t('models.manager.pricingType')}
                    onChange={(e) => setFormData({ ...formData, pricing_type: e.target.value })}
                  >
                    <MenuItem value="token">{t('models.manager.pricingByToken')}</MenuItem>
                    <MenuItem value="request">{t('models.manager.pricingByRequest')}</MenuItem>
                    <MenuItem value="tiered">{t('models.manager.pricingByTiered', '阶梯计费')}</MenuItem>
                  </Select>
                </FormControl>

                {formData.pricing_type === 'token' ? (
                  <Stack direction="row" spacing={2}>
                    <TextField
                      label={t('models.manager.inputPrice')}
                      type="number"
                      value={formData.pricing_input}
                      onChange={(e) => setFormData({ ...formData, pricing_input: parseFloat(e.target.value) || 0 })}
                      size="small"
                      inputProps={{ min: 0, step: 0.0001 }}
                      helperText={`前端展示: $${(formData.pricing_input * 1000).toFixed(2)}/M toks`}
                    />
                    <TextField
                      label={t('models.manager.cacheReadPrice', '输入(缓存命中)')}
                      type="number"
                      value={formData.pricing_cache_read}
                      onChange={(e) => setFormData({ ...formData, pricing_cache_read: parseFloat(e.target.value) || 0 })}
                      size="small"
                      inputProps={{ min: 0, step: 0.0001 }}
                      helperText={`前端展示: $${(formData.pricing_cache_read * 1000).toFixed(2)}/M toks`}
                    />
                    <TextField
                      label={t('models.manager.outputPrice')}
                      type="number"
                      value={formData.pricing_output}
                      onChange={(e) => setFormData({ ...formData, pricing_output: parseFloat(e.target.value) || 0 })}
                      size="small"
                      inputProps={{ min: 0, step: 0.0001 }}
                      helperText={`前端展示: $${(formData.pricing_output * 1000).toFixed(2)}/M toks`}
                    />
                  </Stack>
                ) : formData.pricing_type === 'request' ? (
                  <TextField
                    label={t('models.manager.pricePerRequest')}
                    type="number"
                    fullWidth
                    value={formData.pricing_per_request}
                    onChange={(e) => setFormData({ ...formData, pricing_per_request: parseFloat(e.target.value) || 0 })}
                    size="small"
                    inputProps={{ min: 0, step: 0.0001 }}
                    helperText={t('models.manager.pricePerRequestHelper')}
                  />
                ) : (
                  // 阶梯计费UI
                  <Stack spacing={2}>
                    <Stack direction="row" spacing={2}>
                      <TextField
                        label="基础输入价格 (每K tokens)"
                        type="number"
                        value={formData.pricing_input}
                        onChange={(e) => setFormData({ ...formData, pricing_input: parseFloat(e.target.value) || 0 })}
                        size="small"
                        inputProps={{ min: 0, step: 0.0001 }}
                      />
                      <TextField
                        label={t('models.manager.cacheReadPrice', '输入(缓存命中)')}
                        type="number"
                        value={formData.pricing_cache_read}
                        onChange={(e) => setFormData({ ...formData, pricing_cache_read: parseFloat(e.target.value) || 0 })}
                        size="small"
                        inputProps={{ min: 0, step: 0.0001 }}
                      />
                      <TextField
                        label="基础输出价格 (每K tokens)"
                        type="number"
                        value={formData.pricing_output}
                        onChange={(e) => setFormData({ ...formData, pricing_output: parseFloat(e.target.value) || 0 })}
                        size="small"
                        inputProps={{ min: 0, step: 0.0001 }}
                      />
                    </Stack>
                    <FormControl fullWidth size="small">
                      <InputLabel>{t('models.manager.tieredBaseOn', '阶梯基数')}</InputLabel>
                      <Select
                        value={formData.tiered_base_on}
                        label={t('models.manager.tieredBaseOn', '阶梯基数')}
                        onChange={(e) => setFormData({ ...formData, tiered_base_on: e.target.value })}
                      >
                        <MenuItem value="total">{t('models.manager.tieredBaseTotal', '总Token数')}</MenuItem>
                        <MenuItem value="input">{t('models.manager.tieredBaseInput', '输入Token数')}</MenuItem>
                        <MenuItem value="output">{t('models.manager.tieredBaseOutput', '输出Token数')}</MenuItem>
                      </Select>
                    </FormControl>
                    
                    <Typography variant="body2" color="text.secondary">
                      基础价格会乘以下面每个阶梯的输入/输出倍率，不能留空或为 0。
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {t('models.manager.tieredTiers', '阶梯配置')}
                    </Typography>
                    
                    {formData.tiered_tiers.map((tier, index) => (
                      <Stack key={index} direction="row" spacing={1} alignItems="center">
                        <TextField
                          label={t('models.manager.tierMin', '最小')}
                          type="number"
                          value={tier.min}
                          onChange={(e) => {
                            const newTiers = [...formData.tiered_tiers];
                            newTiers[index].min = parseInt(e.target.value) || 0;
                            setFormData({ ...formData, tiered_tiers: newTiers });
                          }}
                          size="small"
                          inputProps={{ min: 0 }}
                          sx={{ width: '120px' }}
                        />
                        <Typography>-</Typography>
                        <TextField
                          label={t('models.manager.tierMax', '最大')}
                          type="number"
                          value={tier.max || ''}
                          onChange={(e) => {
                            const newTiers = [...formData.tiered_tiers];
                            newTiers[index].max = e.target.value ? parseInt(e.target.value) : null;
                            setFormData({ ...formData, tiered_tiers: newTiers });
                          }}
                          size="small"
                          inputProps={{ min: 0 }}
                          placeholder="∞"
                          sx={{ width: '120px' }}
                        />
                        <TextField
                          label={t('models.manager.tierPrice', '每K tokens价格($)')}
                          type="number"
                          value={tier.pricePerToken}
                          onChange={(e) => {
                            const newTiers = [...formData.tiered_tiers];
                            newTiers[index].pricePerToken = parseFloat(e.target.value) || 0;
                            setFormData({ ...formData, tiered_tiers: newTiers });
                          }}
                          size="small"
                          inputProps={{ min: 0, step: 0.0001 }}
                          sx={{ flex: 1 }}
                        />
                        <TextField
                          label="输入倍率"
                          type="number"
                          value={tier.inputMultiplier ?? ''}
                          onChange={(e) => {
                            const newTiers = [...formData.tiered_tiers];
                            newTiers[index].inputMultiplier = e.target.value ? parseFloat(e.target.value) : undefined;
                            setFormData({ ...formData, tiered_tiers: newTiers });
                          }}
                          size="small"
                          inputProps={{ min: 0, step: 0.1 }}
                          sx={{ width: '100px' }}
                        />
                        <TextField
                          label="输出倍率"
                          type="number"
                          value={tier.outputMultiplier ?? ''}
                          onChange={(e) => {
                            const newTiers = [...formData.tiered_tiers];
                            newTiers[index].outputMultiplier = e.target.value ? parseFloat(e.target.value) : undefined;
                            setFormData({ ...formData, tiered_tiers: newTiers });
                          }}
                          size="small"
                          inputProps={{ min: 0, step: 0.1 }}
                          sx={{ width: '100px' }}
                        />
                        {formData.tiered_tiers.length > 1 && (
                          <IconButton
                            size="small"
                            onClick={() => {
                              const newTiers = formData.tiered_tiers.filter((_, i) => i !== index);
                              setFormData({ ...formData, tiered_tiers: newTiers });
                            }}
                          >
                            <X size={16} />
                          </IconButton>
                        )}
                      </Stack>
                    ))}
                    
                    <Button
                      size="small"
                      startIcon={<Plus size={16} />}
                      onClick={() => {
                        const lastTier = formData.tiered_tiers[formData.tiered_tiers.length - 1];
                        const newMin = lastTier.max !== null ? lastTier.max + 1 : 0;
                        setFormData({
                          ...formData,
                          tiered_tiers: [...formData.tiered_tiers, { min: newMin, max: null, pricePerToken: 0 }],
                        });
                      }}
                    >
                      {t('models.manager.addTier', '添加阶梯')}
                    </Button>
                  </Stack>
                )}
              </Stack>
            )}

            {activeTab === 2 && (
              <Stack spacing={2} sx={{ mt: 1 }}>
                <Typography variant="subtitle2" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Cloud size={16} /> {t('models.manager.apiConfig')}
                </Typography>
                
                {/* 转发模式选择 */}
                <FormControl fullWidth size="small">
                  <InputLabel>{t('models.manager.forwardingMode', '转发模式')}</InputLabel>
                  <Select
                    value={formData.forwardingMode}
                    label={t('models.manager.forwardingMode', '转发模式')}
                    onChange={(e) => setFormData({ 
                      ...formData, 
                      forwardingMode: e.target.value as 'provider' | 'node' | 'none',
                      providerId: e.target.value !== 'provider' ? '' : formData.providerId,
                      nodeId: e.target.value !== 'node' ? '' : formData.nodeId,
                    })}
                  >
                    <MenuItem value="none">{t('models.manager.forwardingNone', '无转发（模拟响应）')}</MenuItem>
                    <MenuItem value="provider">{t('models.manager.forwardingProvider', '通过提供商转发')}</MenuItem>
                    <MenuItem value="node">{t('models.manager.forwardingNode', '通过节点转发')}</MenuItem>
                  </Select>
                </FormControl>

                {/* 提供商选择 */}
                {formData.forwardingMode === 'provider' && (
                  <FormControl fullWidth size="small">
                    <InputLabel>{t('models.manager.selectProvider', '选择提供商')}</InputLabel>
                    <Select
                      value={formData.providerId}
                      label={t('models.manager.selectProvider', '选择提供商')}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        const matched = providers.find(p => p.id === nextId);
                        const nextApiType = (matched?.api_type as ApiType) || formData.api_type;
                        const nextVariant =
                          nextApiType === 'google'
                            ? 'generate-content'
                            : nextApiType === 'anthropic'
                              ? 'messages'
                              : 'chat-completions';
                        const existingTargets = formData.targets || [];
                        const nextTargets: ModelTarget[] = existingTargets.length === 0
                          ? [{
                              id: 'default',
                              protocol: nextApiType,
                              variant: nextVariant,
                              authMode: nextApiType === 'google' ? 'header' : undefined,
                              enabled: true,
                              priority: 0,
                            }]
                          : existingTargets.map((t, idx) =>
                              idx === 0 && !t.providerId
                                ? {
                                    ...t,
                                    protocol: nextApiType,
                                    variant: nextVariant,
                                    authMode: nextApiType === 'google' ? (t.authMode || 'header') : undefined,
                                  }
                                : t
                            );
                        setFormData({
                          ...formData,
                          providerId: nextId,
                          api_type: nextApiType,
                          authMode: nextApiType === 'google' ? 'header' : undefined,
                          targets: nextTargets,
                          targets_json: JSON.stringify(nextTargets, null, 2),
                        });
                      }}
                    >
                      {providers.length === 0 ? (
                        <MenuItem disabled value="">
                          {t('models.manager.noProviders', '暂无提供商，请先添加')}
                        </MenuItem>
                      ) : (
                        providers.map(p => (
                          <MenuItem key={p.id} value={p.id}>
                            {p.name} ({p.slug} · {p.api_type})
                          </MenuItem>
                        ))
                      )}
                    </Select>
                  </FormControl>
                )}

                {/* 节点选择 */}
                {formData.forwardingMode === 'node' && (
                  <FormControl fullWidth size="small">
                    <InputLabel>{t('models.manager.selectNode', '选择节点')}</InputLabel>
                    <Select
                      value={formData.nodeId}
                      label={t('models.manager.selectNode', '选择节点')}
                      onChange={(e) => setFormData({ ...formData, nodeId: e.target.value })}
                    >
                      {nodes.length === 0 ? (
                        <MenuItem disabled value="">
                          {t('models.manager.noNodes', '暂无节点，请先添加')}
                        </MenuItem>
                      ) : (
                        nodes.map(n => (
                          <MenuItem key={n.id} value={n.id}>
                            {n.name} ({n.status === 'online' ? t('nodes.connected') : t('nodes.disconnected')})
                          </MenuItem>
                        ))
                      )}
                    </Select>
                  </FormControl>
                )}

                {/* 节点组选择（号池） */}
                {formData.forwardingMode === 'node' && (
                  <FormControl fullWidth size="small">
                    <InputLabel>{t('models.manager.selectNodeGroup', '选择节点组（号池）')}</InputLabel>
                    <Select
                      value={formData.nodeGroupId}
                      label={t('models.manager.selectNodeGroup', '选择节点组（号池）')}
                      onChange={(e) => setFormData({ ...formData, nodeGroupId: e.target.value })}
                    >
                      <MenuItem value="">
                        {t('models.manager.noNodeGroup', '不使用节点组')}
                      </MenuItem>
                      {nodeGroups.length === 0 ? (
                        <MenuItem disabled value="">
                          {t('models.manager.noNodeGroups', '暂无节点组')}
                        </MenuItem>
                      ) : (
                        nodeGroups.map(g => (
                          <MenuItem key={g.id} value={g.id}>
                            {g.name} ({g.schedule === 'round-robin' ? '轮换' : g.schedule === 'random' ? '随机' : '优先级'})
                          </MenuItem>
                        ))
                      )}
                    </Select>
                  </FormControl>
                )}

                {/* 节点模式下的转发模型名称 */}
                {formData.forwardingMode === 'node' && (
                  <TextField
                    label={t('models.manager.forwardModelName', '转发模型名称')}
                    fullWidth
                    value={formData.forwardModelName}
                    onChange={(e) => setFormData({ ...formData, forwardModelName: e.target.value })}
                    placeholder={t('models.manager.forwardModelNamePlaceholder', '留空则使用原模型名称')}
                    size="small"
                    helperText={t('models.manager.forwardModelNameHelper', '不同平台的模型名称可能不同，可在此指定转发时使用的模型名称')}
                  />
                )}

                {/* 提供商模式：统一使用 Targets 路由表 + 实时请求预览 */}
                {formData.forwardingMode === 'provider' && (
                  <TargetListEditor
                    targets={formData.targets || []}
                    onChange={(nextTargets) =>
                      setFormData({
                        ...formData,
                        targets: nextTargets,
                        targets_json: nextTargets.length > 0 ? JSON.stringify(nextTargets, null, 2) : '',
                      })
                    }
                    providers={providers}
                    defaultProtocol={formData.api_type}
                  />
                )}
              </Stack>
            )}

            {activeTab === 3 && (
              <Stack spacing={2} sx={{ mt: 1 }}>
                <RequestPreviewPanel
                  payload={{
                    id: formData.id || 'preview-model',
                    owned_by: formData.owned_by,
                    type: formData.type,
                    api_type: formData.targets?.[0]?.protocol || formData.api_type,
                    authMode: formData.targets?.[0]?.authMode || formData.authMode,
                    api_url_path: formData.targets?.[0]?.path || formData.api_url_path,
                    api_url_path_2: formData.targets?.[0]?.streamPath || formData.api_url_path_2,
                    forwardModelName: formData.targets?.[0]?.model || formData.forwardModelName,
                    forwardingMode: formData.forwardingMode,
                    providerId: formData.providerId || undefined,
                    nodeId: formData.nodeId || undefined,
                    nodeGroupId: formData.nodeGroupId || undefined,
                    targets: formData.targets,
                  }}
                />
                
                <FormControlLabel
                  control={
                    <Switch
                      checked={formData.allowManualReply}
                      onChange={(e) => setFormData({ ...formData, allowManualReply: e.target.checked })}
                    />
                  }
                  label={t('models.manager.allowManualReply', '允许人工回复')}
                />
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                  {t('models.manager.allowManualReplyHelper', '开启后，该模型的请求会在请求列表中显示，供管理员手动回复')}
                </Typography>

                {/* 思考模式配置 */}
                <FormControlLabel
                  control={
                    <Switch
                      checked={formData.thinkingModel}
                      onChange={(e) => {
                        setFormData({ ...formData, thinkingModel: e.target.checked });
                        if (!e.target.checked) setFormData(f => ({ ...f, thinkingModelType: '' }));
                      }}
                    />
                  }
                  label={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      <Brain size={16} />
                      {t('models.manager.thinkingModel', '思考模型')}
                    </Box>
                  }
                />
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                  {t('models.manager.thinkingModelHelper', '开启后，前端会话将显示思考模式开关；思考参数的注入方式由下方的思考模型类型决定')}
                </Typography>

                {formData.thinkingModel && (
                  <FormControl fullWidth size="small" sx={{ mb: 1.5 }}>
                    <InputLabel>{t('models.manager.thinkingModelType', '思考模型类型')}</InputLabel>
                    <Select
                      value={formData.thinkingModelType}
                      label={t('models.manager.thinkingModelType', '思考模型类型')}
                      onChange={(e) => setFormData({ ...formData, thinkingModelType: e.target.value })}
                    >
                      <MenuItem value="" disabled>
                        {t('models.manager.selectThinkingType', '请选择思考模型类型')}
                      </MenuItem>
                      <MenuItem value="openai">
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Sparkles size={14} /> OpenAI (o1/o3 — reasoning_effort)
                        </Box>
                      </MenuItem>
                      <MenuItem value="deepseek">
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Brain size={14} /> DeepSeek (R1 — reasoning_effort)
                        </Box>
                      </MenuItem>
                      <MenuItem value="gemini">
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Zap size={14} /> Gemini (gemini 2.5 — thinking_config)
                        </Box>
                      </MenuItem>
                      <MenuItem value="claude">
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <MessageSquare size={14} /> Claude (anthropic — thinking block)
                        </Box>
                      </MenuItem>
                    </Select>
                  </FormControl>
                )}

                <Divider sx={{ my: 1 }} />

                <Typography variant="subtitle2" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Tag size={16} /> {t('models.manager.supportedFeatures')}
                </Typography>
                <TextField
                  label={t('models.manager.supportedFeatures')}
                  fullWidth
                  value={formData.supported_features}
                  onChange={(e) => setFormData({ ...formData, supported_features: e.target.value })}
                  placeholder={t('models.manager.featuresPlaceholder')}
                  helperText="用逗号分隔"
                  size="small"
                />

                <Divider sx={{ my: 1 }} />

                <Typography variant="subtitle2" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Gauge size={16} /> {t('models.manager.rateLimits', '速率限制')}
                </Typography>
                <Stack direction="row" spacing={2}>
                  <TextField
                    label={t('models.manager.rpm', 'RPM (每分钟请求数)')}
                    type="number"
                    fullWidth
                    value={formData.rpm}
                    onChange={(e) => setFormData({ ...formData, rpm: parseInt(e.target.value) || 0 })}
                    size="small"
                    inputProps={{ min: 0 }}
                    helperText="0 表示无限制"
                  />
                  <TextField
                    label={t('models.manager.tpm', 'TPM (每分钟Token数)')}
                    type="number"
                    fullWidth
                    value={formData.tpm}
                    onChange={(e) => setFormData({ ...formData, tpm: parseInt(e.target.value) || 0 })}
                    size="small"
                    inputProps={{ min: 0 }}
                    helperText="0 表示无限制"
                  />
                </Stack>

                <Divider sx={{ my: 1 }} />

                <Typography variant="subtitle2" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Settings size={16} /> {t('models.manager.concurrentSettings', '并发配置')}
                </Typography>
                <Stack direction="row" spacing={2}>
                  <TextField
                    label={t('models.manager.maxConcurrentRequests', '最大同时请求数')}
                    type="number"
                    fullWidth
                    value={formData.maxConcurrentRequests}
                    onChange={(e) => setFormData({ ...formData, maxConcurrentRequests: parseInt(e.target.value) || 100 })}
                    size="small"
                    inputProps={{ min: 1 }}
                  />
                  <TextField
                    label={t('models.manager.concurrentQueues', '同时进行队列数')}
                    type="number"
                    fullWidth
                    value={formData.concurrentQueues}
                    onChange={(e) => setFormData({ ...formData, concurrentQueues: parseInt(e.target.value) || 10 })}
                    size="small"
                    inputProps={{ min: 1 }}
                  />
                </Stack>
                <TextField
                  label={t('models.manager.allowOveruse', '允许超开倍率')}
                  type="number"
                  fullWidth
                  value={formData.allowOveruse}
                  onChange={(e) => setFormData({ ...formData, allowOveruse: parseFloat(e.target.value) || 0 })}
                  size="small"
                  inputProps={{ min: 0, step: 0.1 }}
                  helperText={t('models.manager.allowOveruseHelper', '0表示不允许超开，1以上表示最大请求数*倍率')}
                />
              </Stack>
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5, justifyContent: 'space-between' }}>
            <Button onClick={handleCloseDialog}>{t('common.cancel')}</Button>
            <Stack direction="row" spacing={1}>
              {activeTab > 0 && (
                <Button variant="outlined" onClick={() => setActiveTab((s) => s - 1)}>
                  上一步
                </Button>
              )}
              {activeTab < wizardSteps.length - 1 ? (
                <Button
                  variant="contained"
                  onClick={() => setActiveTab((s) => s + 1)}
                  disabled={activeTab === 0 && !formData.id.trim()}
                >
                  下一步
                </Button>
              ) : (
                <Button
                  variant="contained"
                  onClick={handleSave}
                  disabled={!formData.id.trim()}
                >
                  {editingModel ? t('common.save') : t('common.add')}
                </Button>
              )}
            </Stack>
          </DialogActions>
        </Dialog>
      </Box>
    );
}
