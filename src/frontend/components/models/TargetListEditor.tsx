import { useState } from 'react';
import {
  Box,
  Button,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Switch,
  TextField,
  Typography,
  FormControlLabel,
  Collapse,
  useTheme,
} from '@mui/material';
import { Plus, Trash2, Code2 } from 'lucide-react';
import type { ForwardAuthMode, ForwardProtocol, ForwardVariant, ModelTarget } from '../../types';

interface ProviderOption {
  id: string;
  name: string;
  api_type: ForwardProtocol;
}

interface TargetListEditorProps {
  targets: ModelTarget[];
  onChange: (next: ModelTarget[]) => void;
  providers: ProviderOption[];
  defaultProtocol: ForwardProtocol;
}

const VARIANT_OPTIONS: Array<{ value: ForwardVariant; label: string }> = [
  { value: 'chat-completions', label: 'Chat Completions (/v1/chat/completions)' },
  { value: 'responses', label: 'Responses (/v1/responses)' },
  { value: 'messages', label: 'Anthropic Messages (/v1/messages)' },
  { value: 'generate-content', label: 'Gemini GenerateContent' },
  { value: 'stream-generate-content', label: 'Gemini StreamGenerateContent' },
  { value: 'embeddings', label: 'Embeddings' },
  { value: 'rerank', label: 'Rerank' },
  { value: 'image-generations', label: 'Image Generations' },
  { value: 'image-edits', label: 'Image Edits' },
];

export function TargetListEditor({
  targets,
  onChange,
  providers,
  defaultProtocol,
}: TargetListEditorProps) {
  const theme = useTheme();
  const [showJson, setShowJson] = useState(false);
  const [jsonError, setJsonError] = useState('');

  const addTarget = () => {
    const defaultVariant: ForwardVariant =
      defaultProtocol === 'google'
        ? 'generate-content'
        : defaultProtocol === 'anthropic'
          ? 'messages'
          : 'chat-completions';

    const next: ModelTarget = {
      id: `target-${targets.length + 1}`,
      protocol: defaultProtocol,
      variant: defaultVariant,
      authMode: defaultProtocol === 'google' ? 'header' : undefined,
      enabled: true,
      priority: targets.length,
    };
    onChange([...targets, next]);
  };

  const updateAt = (idx: number, patch: Partial<ModelTarget>) => {
    const next = targets.map((t, i) => (i === idx ? { ...t, ...patch } : t));
    onChange(next);
  };

  const removeAt = (idx: number) => {
    onChange(targets.filter((_, i) => i !== idx));
  };

  return (
    <Box>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
        <Box>
          <Typography variant="subtitle2" fontWeight={700}>
            多端点路由策略 (Targets)
          </Typography>
          <Typography variant="caption" color="text.secondary">
            可为同一模型配置多个上游协议/变体，留空则自动使用上方基础转发配置
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button
            size="small"
            variant="text"
            startIcon={<Code2 size={15} />}
            onClick={() => setShowJson(v => !v)}
          >
            {showJson ? '可视化视图' : 'JSON 视图'}
          </Button>
          <Button size="small" variant="outlined" startIcon={<Plus size={15} />} onClick={addTarget}>
            添加端点
          </Button>
        </Stack>
      </Stack>

      <Collapse in={showJson}>
        <TextField
          fullWidth
          multiline
          minRows={4}
          size="small"
          value={JSON.stringify(targets, null, 2)}
          onChange={(e) => {
            try {
              const parsed = JSON.parse(e.target.value || '[]');
              if (!Array.isArray(parsed)) throw new Error('必须是数组');
              setJsonError('');
              onChange(parsed);
            } catch (err: any) {
              setJsonError(err?.message || 'JSON 格式错误');
            }
          }}
          error={!!jsonError}
          helperText={jsonError || '可直接粘贴或编辑 targets JSON 数组'}
          sx={{ mb: 2, fontFamily: 'monospace' }}
        />
      </Collapse>

      {!showJson && (
        <Stack spacing={1.5}>
          {targets.length === 0 ? (
            <Box
              sx={{
                p: 2,
                borderRadius: 2.5,
                border: `1px dashed ${theme.palette.outlineVariant}`,
                textAlign: 'center',
              }}
            >
              <Typography variant="body2" color="text.secondary">
                当前未单独配置 Targets，将自动根据「API 类型」与「提供商」生成默认路由。
              </Typography>
            </Box>
          ) : (
            targets.map((target, idx) => (
              <Box
                key={`${target.id}-${idx}`}
                sx={{
                  p: 1.75,
                  borderRadius: 2.5,
                  bgcolor: 'surfaceContainer',
                  border: `1px solid ${theme.palette.outlineVariant}`,
                }}
              >
                <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
                  <Stack direction="row" alignItems="center" spacing={1.5}>
                    <FormControlLabel
                      control={
                        <Switch
                          size="small"
                          checked={target.enabled !== false}
                          onChange={(e) => updateAt(idx, { enabled: e.target.checked })}
                        />
                      }
                      label={<Typography variant="caption" fontWeight={700}>启用 #{idx + 1}</Typography>}
                    />
                    <TextField
                      size="small"
                      label="Target ID"
                      value={target.id}
                      onChange={(e) => updateAt(idx, { id: e.target.value })}
                      sx={{ width: 140 }}
                    />
                    <TextField
                      size="small"
                      type="number"
                      label="优先级"
                      value={target.priority ?? 0}
                      onChange={(e) => updateAt(idx, { priority: Number(e.target.value) || 0 })}
                      sx={{ width: 85 }}
                    />
                  </Stack>
                  <IconButton size="small" color="error" onClick={() => removeAt(idx)}>
                    <Trash2 size={16} />
                  </IconButton>
                </Stack>

                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: {
                      xs: '1fr',
                      sm: target.protocol === 'google' ? 'repeat(3, 1fr)' : 'repeat(2, 1fr)',
                    },
                    gap: 1.75,
                    mb: 1.75,
                  }}
                >
                  <FormControl size="small" fullWidth>
                    <InputLabel>上游协议</InputLabel>
                    <Select
                      label="上游协议"
                      value={target.protocol}
                      onChange={(e) => {
                        const nextProto = e.target.value as ForwardProtocol;
                        updateAt(idx, {
                          protocol: nextProto,
                          authMode: nextProto === 'google' ? (target.authMode || 'header') : undefined,
                        });
                      }}
                    >
                      <MenuItem value="openai">OpenAI</MenuItem>
                      <MenuItem value="anthropic">Anthropic</MenuItem>
                      <MenuItem value="google">Google (Gemini)</MenuItem>
                      <MenuItem value="azure">Azure</MenuItem>
                      <MenuItem value="custom">Custom</MenuItem>
                    </Select>
                  </FormControl>

                  <FormControl size="small" fullWidth>
                    <InputLabel>端点变体</InputLabel>
                    <Select
                      label="端点变体"
                      value={target.variant}
                      onChange={(e) => updateAt(idx, { variant: e.target.value as ForwardVariant })}
                    >
                      {VARIANT_OPTIONS.map(v => (
                        <MenuItem key={v.value} value={v.value}>{v.label}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>

                  {target.protocol === 'google' && (
                    <FormControl size="small" fullWidth>
                      <InputLabel>Gemini 鉴权</InputLabel>
                      <Select
                        label="Gemini 鉴权"
                        value={target.authMode || 'header'}
                        onChange={(e) => updateAt(idx, { authMode: e.target.value as ForwardAuthMode })}
                      >
                        <MenuItem value="header">Header (x-goog-api-key)</MenuItem>
                        <MenuItem value="query">Query (?key=...)</MenuItem>
                        <MenuItem value="both">Header + Query</MenuItem>
                      </Select>
                    </FormControl>
                  )}
                </Box>

                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                    gap: 1.75,
                    mb: 1.75,
                  }}
                >
                  <FormControl size="small" fullWidth>
                    <InputLabel>覆盖提供商 (可选)</InputLabel>
                    <Select
                      label="覆盖提供商 (可选)"
                      value={target.providerId || ''}
                      onChange={(e) => updateAt(idx, { providerId: e.target.value || undefined })}
                    >
                      <MenuItem value="">跟随模型默认</MenuItem>
                      {providers.map(p => (
                        <MenuItem key={p.id} value={p.id}>{p.name} ({p.api_type})</MenuItem>
                      ))}
                    </Select>
                  </FormControl>

                  <TextField
                    size="small"
                    fullWidth
                    label="覆盖上游模型名 (可选)"
                    value={target.model || ''}
                    onChange={(e) => updateAt(idx, { model: e.target.value || undefined })}
                    placeholder="留空跟随模型配置"
                  />
                </Box>

                <Stack spacing={1.5}>
                  <TextField
                    size="small"
                    fullWidth
                    label="非流式路径 (可选)"
                    value={target.path || ''}
                    onChange={(e) => updateAt(idx, { path: e.target.value || undefined })}
                    placeholder="/v1/.../models/{model}:generateContent"
                    helperText="支持 {model} 占位符，留空按协议自动拼接"
                  />

                  <TextField
                    size="small"
                    fullWidth
                    label="流式路径 (可选)"
                    value={target.streamPath || ''}
                    onChange={(e) => updateAt(idx, { streamPath: e.target.value || undefined })}
                    placeholder="/v1/.../models/{model}:streamGenerateContent"
                    helperText="支持 {model} 占位符，留空则复用非流式路径"
                  />
                </Stack>
              </Box>
            ))
          )}
        </Stack>
      )}
    </Box>
  );
}
