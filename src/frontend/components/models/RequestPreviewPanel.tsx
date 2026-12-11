import { useEffect, useState } from 'react';
import {
  Box,
  Typography,
  Stack,
  Chip,
  Tabs,
  Tab,
  IconButton,
  Tooltip,
  Alert,
  CircularProgress,
  alpha,
  useTheme,
} from '@mui/material';
import { Copy, Check, Globe, ShieldCheck, Terminal } from 'lucide-react';
import axios from 'axios';
import { useAuth } from '../../contexts/AuthContext';
import type { ForwardAuthMode, ForwardProtocol, ModelTarget } from '../../types';

export interface PreviewTargetPayload {
  id: string;
  owned_by?: string;
  type?: string;
  api_type?: ForwardProtocol;
  authMode?: ForwardAuthMode;
  api_base_url?: string;
  api_key?: string;
  api_url_path?: string;
  api_url_path_2?: string;
  forwardModelName?: string;
  defaultHeaders?: Record<string, string>;
  forwardingMode?: 'provider' | 'node' | 'none';
  providerId?: string;
  nodeId?: string;
  nodeGroupId?: string;
  targets?: ModelTarget[];
  entryVariant?: string;
}

interface PreviewItem {
  kind: 'request' | 'stream';
  targetId: string;
  protocol: string;
  variant: string;
  endpoint: string;
  forwardModel: string;
  transport: string;
  method?: string;
  url: string;
  headers: Record<string, string>;
  error?: string;
}

export function RequestPreviewPanel({ payload }: { payload: PreviewTargetPayload }) {
  const theme = useTheme();
  const { token } = useAuth();
  const [tab, setTab] = useState<'request' | 'stream'>('request');
  const [previews, setPreviews] = useState<PreviewItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setFetchError('');
      try {
        const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('token') : null);
        const res = await axios.post('/api/models/preview-target', payload, {
          headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
        });
        if (!cancelled && res.data?.success) {
          setPreviews(res.data.previews || []);
        }
      } catch (err: any) {
        if (!cancelled) {
          setFetchError(err?.response?.data?.error || err?.message || '预览加载失败');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [JSON.stringify(payload)]);

  const active = previews.find(p => p.kind === tab) || previews[0];

  const handleCopy = (text: string, which: 'url' | 'curl') => {
    navigator.clipboard.writeText(text);
    if (which === 'url') {
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1500);
    } else {
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 1500);
    }
  };

  const curlSnippet = active
    ? [
        `curl -X ${active.method || 'POST'} "${active.url}"`,
        ...Object.entries(active.headers || {}).map(([k, v]) => `  -H "${k}: ${v}"`),
        `  -d '{"model": "${active.forwardModel}", ...}'`,
      ].join(' \\\n')
    : '';

  return (
    <Box
      sx={{
        p: 2,
        borderRadius: 3,
        bgcolor: 'surfaceContainer',
        border: `1px solid ${theme.palette.outlineVariant}`,
      }}
    >
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
        <Stack direction="row" alignItems="center" spacing={1}>
          <Globe size={16} color={theme.palette.primary.main} />
          <Typography variant="subtitle2" fontWeight={700}>
            最终上游请求预览
          </Typography>
          {loading && <CircularProgress size={14} />}
        </Stack>

        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v)}
          sx={{ minHeight: 30, '& .MuiTab-root': { minHeight: 30, py: 0.5, px: 1.5, fontSize: 12 } }}
        >
          <Tab value="request" label="非流式" />
          <Tab value="stream" label="流式 SSE" />
        </Tabs>
      </Stack>

      {fetchError && (
        <Alert severity="error" sx={{ mb: 1.5, py: 0.5 }}>
          {fetchError}
        </Alert>
      )}

      {active && (
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Chip size="small" color="primary" variant="outlined" label={`协议: ${active.protocol}`} />
            <Chip size="small" variant="outlined" label={`端点变体: ${active.variant}`} />
            <Chip size="small" variant="outlined" label={`上游模型: ${active.forwardModel || '-'}`} />
          </Stack>

          {active.error ? (
            <Alert severity="warning" sx={{ py: 0.5 }}>
              {active.error}
            </Alert>
          ) : (
            <Box
              sx={{
                p: 1.25,
                borderRadius: 2,
                bgcolor: 'surfaceContainerLowest',
                border: `1px solid ${theme.palette.outlineVariant}`,
                display: 'flex',
                alignItems: 'center',
                gap: 1,
              }}
            >
              <Chip
                size="small"
                label={active.method || 'POST'}
                sx={{
                  height: 22,
                  fontWeight: 700,
                  fontSize: 11,
                  bgcolor: alpha(theme.palette.primary.main, 0.14),
                  color: 'primary.main',
                }}
              />
              <Typography
                variant="body2"
                sx={{
                  fontFamily: 'monospace',
                  fontSize: 12.5,
                  wordBreak: 'break-all',
                  flex: 1,
                }}
              >
                {active.url || '(未配置 Base URL)'}
              </Typography>
              {active.url && (
                <Tooltip title={copiedUrl ? '已复制' : '复制 URL'}>
                  <IconButton size="small" onClick={() => handleCopy(active.url, 'url')}>
                    {copiedUrl ? <Check size={14} /> : <Copy size={14} />}
                  </IconButton>
                </Tooltip>
              )}
            </Box>
          )}

          {Object.keys(active.headers || {}).length > 0 && (
            <Box
              sx={{
                p: 1.25,
                borderRadius: 2,
                bgcolor: 'surfaceContainerLowest',
                border: `1px solid ${theme.palette.outlineVariant}`,
              }}
            >
              <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 0.75 }}>
                <Stack direction="row" alignItems="center" spacing={0.75}>
                  <ShieldCheck size={14} color={theme.palette.success.main} />
                  <Typography variant="caption" fontWeight={700} color="text.secondary">
                    请求头 (Headers)
                  </Typography>
                </Stack>
                {active.transport === 'http' && !active.error && (
                  <Tooltip title={copiedCurl ? '已复制 cURL' : '复制 cURL'}>
                    <IconButton size="small" onClick={() => handleCopy(curlSnippet, 'curl')}>
                      {copiedCurl ? <Check size={14} /> : <Terminal size={14} />}
                    </IconButton>
                  </Tooltip>
                )}
              </Stack>
              <Stack spacing={0.5}>
                {Object.entries(active.headers).map(([k, v]) => (
                  <Box
                    key={k}
                    sx={{
                      display: 'flex',
                      gap: 1,
                      fontFamily: 'monospace',
                      fontSize: 12,
                      alignItems: 'baseline',
                    }}
                  >
                    <Typography
                      component="span"
                      sx={{
                        fontFamily: 'inherit',
                        fontSize: 'inherit',
                        fontWeight: 700,
                        color:
                          k.toLowerCase().includes('key') || k.toLowerCase() === 'authorization'
                            ? 'primary.main'
                            : 'text.secondary',
                        minWidth: 140,
                      }}
                    >
                      {k}:
                    </Typography>
                    <Typography
                      component="span"
                      sx={{ fontFamily: 'inherit', fontSize: 'inherit', wordBreak: 'break-all' }}
                    >
                      {v}
                    </Typography>
                  </Box>
                ))}
              </Stack>
            </Box>
          )}
        </Stack>
      )}
    </Box>
  );
}
