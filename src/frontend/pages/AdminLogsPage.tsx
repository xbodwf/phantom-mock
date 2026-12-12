import { useEffect, useRef, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Stack,
  Chip,
  Tabs,
  Tab,
  IconButton,
  Tooltip,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Alert,
  Snackbar,
  useTheme,
} from '@mui/material';
import {
  Terminal,
  AlertTriangle,
  Play,
  Pause,
  Trash2,
  Copy,
  RefreshCw,
  ChevronDown,
  FileWarning,
  CheckCircle2,
  Download,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import { SearchField } from '../components/ui/SearchField';
import { copyToClipboard } from '../utils/clipboard';
import axios from 'axios';

interface LogEntry {
  id: string;
  timestamp: number;
  level: 'info' | 'warn' | 'error';
  message: string;
}

interface ErrorEventEntry {
  id: string;
  timestamp: number;
  source: string;
  message: string;
  stack?: string;
  method?: string;
  path?: string;
  model?: string;
  userId?: string;
  requestId?: string;
  upstreamStatus?: number;
  upstreamBody?: string;
  hasRequestPayload?: boolean;
}

export function AdminLogsPage() {
  const navigate = useNavigate();
  const theme = useTheme();
  const { user, token } = useAuth();

  const [tab, setTab] = useState(0);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [errors, setErrors] = useState<ErrorEventEntry[]>([]);
  const [streaming, setStreaming] = useState(true);
  const [connected, setConnected] = useState(false);
  const [levelFilter, setLevelFilter] = useState<'all' | 'info' | 'warn' | 'error'>('all');
  const [searchText, setSearchText] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const [snackbar, setSnackbar] = useState('');
  const logContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!user || !token || user.role !== 'admin') {
      navigate('/login');
      return;
    }
    fetchErrors();
  }, [user, token, navigate]);

  // Live SSE stream via fetch (supports Authorization header)
  useEffect(() => {
    if (!token || !streaming) {
      setConnected(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    const connect = async () => {
      try {
        const res = await fetch('/api/admin/logs/stream', {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          setConnected(false);
          return;
        }
        setConnected(true);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let currentEvent = 'message';

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const rawLine of lines) {
            const line = rawLine.trimEnd();
            if (!line) {
              currentEvent = 'message';
              continue;
            }
            if (line.startsWith(':')) continue;
            if (line.startsWith('event:')) {
              currentEvent = line.slice(6).trim();
              continue;
            }
            if (line.startsWith('data:')) {
              const dataStr = line.slice(5).trim();
              try {
                const payload = JSON.parse(dataStr);
                if (currentEvent === 'init' && Array.isArray(payload)) {
                  setLogs(payload);
                } else if (currentEvent === 'log') {
                  setLogs((prev) => {
                    const next = [...prev, payload];
                    return next.length > 1000 ? next.slice(-1000) : next;
                  });
                } else if (currentEvent === 'error_event') {
                  setErrors((prev) => [payload, ...prev].slice(0, 300));
                }
              } catch {
                // ignore malformed SSE payload
              }
            }
          }
        }
      } catch {
        // aborted or disconnected
      } finally {
        if (!cancelled) setConnected(false);
      }
    };

    connect();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [token, streaming]);

  useEffect(() => {
    if (autoScroll && logContainerRef.current && tab === 0) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, autoScroll, tab]);

  const fetchErrors = async () => {
    try {
      const res = await axios.get('/api/admin/errors?limit=150', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setErrors(res.data.errors || []);
    } catch {
      // ignore
    }
  };

  const handleClearLogs = async () => {
    await axios.delete('/api/admin/logs', {
      headers: { Authorization: `Bearer ${token}` },
    });
    setLogs([]);
    setSnackbar('已清空实时日志');
  };

  const handleClearErrors = async () => {
    await axios.delete('/api/admin/errors', {
      headers: { Authorization: `Bearer ${token}` },
    });
    setErrors([]);
    setSnackbar('已清空报错记录');
  };

  const filteredLogs = useMemo(() => {
    return logs.filter((l) => {
      if (levelFilter !== 'all' && l.level !== levelFilter) return false;
      if (searchText && !l.message.toLowerCase().includes(searchText.toLowerCase())) return false;
      return true;
    });
  }, [logs, levelFilter, searchText]);

  const filteredErrors = useMemo(() => {
    if (!searchText) return errors;
    const q = searchText.toLowerCase();
    return errors.filter(
      (e) =>
        e.message.toLowerCase().includes(q) ||
        e.source.toLowerCase().includes(q) ||
        (e.model || '').toLowerCase().includes(q) ||
        (e.path || '').toLowerCase().includes(q) ||
        (e.stack || '').toLowerCase().includes(q)
    );
  }, [errors, searchText]);

  const copyStack = (err: ErrorEventEntry) => {
    const text = err.stack || err.message;
    copyToClipboard(text).then(() => setSnackbar('已复制报错堆栈')).catch(() => {});
  };

  const copyFullReport = (err: ErrorEventEntry) => {
    const report = [
      `Time: ${new Date(err.timestamp).toISOString()}`,
      `Source: ${err.source}`,
      err.method || err.path ? `Request: ${err.method || ''} ${err.path || ''}`.trim() : null,
      err.model ? `Model: ${err.model}` : null,
      err.requestId ? `RequestId: ${err.requestId}` : null,
      err.upstreamStatus ? `Upstream Status: ${err.upstreamStatus}` : null,
      `Message: ${err.message}`,
      err.upstreamBody ? `\nUpstream Body:\n${err.upstreamBody}` : null,
      err.stack ? `\nStack Trace:\n${err.stack}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    copyToClipboard(report).then(() => setSnackbar('已复制完整诊断报告')).catch(() => {});
  };

  const downloadRequestPayload = async (err: ErrorEventEntry) => {
    try {
      const res = await axios.get(`/api/admin/errors/${err.id}/payload`, {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob',
      });
      const blob = new Blob([res.data], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `request-payload-${err.id}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setSnackbar('已下载请求体 JSON');
    } catch {
      setSnackbar('下载请求体失败或已过期');
    }
  };

  return (
    <Box>
      <PageHeader
        title="实时日志与报错分析"
        subtitle="实时观测服务端运行输出，并独立追踪后端异常堆栈与上游报错"
        actions={
          <Stack direction="row" spacing={1.5} alignItems="center">
            <Chip
              size="small"
              icon={connected ? <CheckCircle2 size={14} /> : <Pause size={14} />}
              label={connected ? '实时连接中' : streaming ? '重连中' : '已暂停'}
              color={connected ? 'success' : 'default'}
              variant={connected ? 'filled' : 'outlined'}
            />
            <Button
              size="small"
              variant="outlined"
              startIcon={streaming ? <Pause size={15} /> : <Play size={15} />}
              onClick={() => setStreaming((v) => !v)}
            >
              {streaming ? '暂停流' : '恢复流'}
            </Button>
          </Stack>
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
        <StatCard label="日志条数" value={logs.length} icon={<Terminal size={20} />} />
        <StatCard
          label="捕获报错"
          value={errors.length}
          icon={<AlertTriangle size={20} />}
        />
        <StatCard
          label="Error 级日志"
          value={logs.filter((l) => l.level === 'error').length}
          icon={<FileWarning size={20} />}
        />
      </Box>

      <Box sx={{ borderBottom: 1, borderColor: 'outlineVariant', mb: 3 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)}>
          <Tab icon={<Terminal size={16} />} iconPosition="start" label={`实时日志 (${logs.length})`} />
          <Tab
            icon={<AlertTriangle size={16} />}
            iconPosition="start"
            label={`报错分析 (${errors.length})`}
          />
        </Tabs>
      </Box>

      {/* Search + Controls */}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        alignItems={{ sm: 'center' }}
        justifyContent="space-between"
        sx={{ mb: 2.5 }}
      >
        <Box sx={{ flex: 1, maxWidth: { sm: 420 } }}>
          <SearchField
            value={searchText}
            onChange={setSearchText}
            placeholder={tab === 0 ? '过滤日志关键字...' : '搜索报错信息、模型、路径或堆栈...'}
            size="small"
          />
        </Box>

        {tab === 0 ? (
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
            {(['all', 'info', 'warn', 'error'] as const).map((lvl) => (
              <Chip
                key={lvl}
                size="small"
                label={lvl.toUpperCase()}
                onClick={() => setLevelFilter(lvl)}
                color={levelFilter === lvl ? 'primary' : 'default'}
                variant={levelFilter === lvl ? 'filled' : 'outlined'}
                sx={{ cursor: 'pointer' }}
              />
            ))}
            <Chip
              size="small"
              label={autoScroll ? '自动滚动: 开' : '自动滚动: 关'}
              onClick={() => setAutoScroll((v) => !v)}
              variant="outlined"
              color={autoScroll ? 'primary' : 'default'}
              sx={{ cursor: 'pointer' }}
            />
            <Button
              size="small"
              color="error"
              variant="outlined"
              startIcon={<Trash2 size={14} />}
              onClick={handleClearLogs}
            >
              清空
            </Button>
          </Stack>
        ) : (
          <Stack direction="row" spacing={1}>
            <Button
              size="small"
              variant="outlined"
              startIcon={<RefreshCw size={14} />}
              onClick={fetchErrors}
            >
              刷新
            </Button>
            <Button
              size="small"
              color="error"
              variant="outlined"
              startIcon={<Trash2 size={14} />}
              onClick={handleClearErrors}
            >
              清空报错
            </Button>
          </Stack>
        )}
      </Stack>

      {/* Tab 0: Live Logs */}
      {tab === 0 && (
        <Card
          sx={{
            backgroundColor: theme.palette.surfaceContainerLow,
            borderColor: theme.palette.outlineVariant,
          }}
        >
          <CardContent sx={{ p: 0 }}>
            <Box
              ref={logContainerRef}
              sx={{
                height: { xs: '55dvh', md: '62dvh' },
                overflowY: 'auto',
                p: 2,
                fontFamily: '"JetBrains Mono", "Fira Code", Consolas, monospace',
                fontSize: '0.8rem',
                lineHeight: 1.55,
              }}
            >
              {filteredLogs.length === 0 ? (
                <Typography color="text.secondary" sx={{ textAlign: 'center', py: 8 }}>
                  暂无匹配的日志输出
                </Typography>
              ) : (
                filteredLogs.map((entry) => {
                  const levelColor =
                    entry.level === 'error'
                      ? theme.palette.error.main
                      : entry.level === 'warn'
                      ? theme.palette.warning.main
                      : theme.palette.text.secondary;
                  return (
                    <Box
                      key={entry.id}
                      sx={{
                        display: 'flex',
                        gap: 1.5,
                        py: 0.35,
                        borderBottom: `1px solid ${theme.palette.outlineVariant}40`,
                        wordBreak: 'break-word',
                      }}
                    >
                      <Box component="span" sx={{ color: 'text.disabled', flexShrink: 0 }}>
                        {new Date(entry.timestamp).toLocaleTimeString()}
                      </Box>
                      <Box
                        component="span"
                        sx={{
                          color: levelColor,
                          fontWeight: 700,
                          width: 48,
                          flexShrink: 0,
                          textTransform: 'uppercase',
                        }}
                      >
                        [{entry.level}]
                      </Box>
                      <Box component="span" sx={{ color: 'text.primary', whiteSpace: 'pre-wrap' }}>
                        {entry.message}
                      </Box>
                    </Box>
                  );
                })
              )}
            </Box>
          </CardContent>
        </Card>
      )}

      {/* Tab 1: Error Analysis */}
      {tab === 1 && (
        <Box>
          {filteredErrors.length === 0 ? (
            <Alert severity="success" sx={{ borderRadius: 3 }}>
              当前没有捕获到后端报错记录
            </Alert>
          ) : (
            <Stack spacing={1.5}>
              {filteredErrors.map((err) => (
                <Accordion
                  key={err.id}
                  disableGutters
                  sx={{
                    backgroundColor: theme.palette.surfaceContainerLow,
                    border: `1px solid ${theme.palette.outlineVariant}`,
                    borderRadius: '16px !important',
                    '&:before': { display: 'none' },
                    boxShadow: 'none',
                  }}
                >
                  <AccordionSummary expandIcon={<ChevronDown size={18} />} sx={{ px: 2.5, py: 1 }}>
                    <Stack spacing={0.75} sx={{ width: '100%', pr: 1 }}>
                      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                        <Chip size="small" color="error" label={err.source} />
                        {err.upstreamStatus && (
                          <Chip size="small" variant="outlined" color="warning" label={`HTTP ${err.upstreamStatus}`} />
                        )}
                        {err.model && <Chip size="small" variant="outlined" label={err.model} />}
                        {err.path && (
                          <Chip size="small" variant="outlined" label={`${err.method || ''} ${err.path}`.trim()} />
                        )}
                        <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto' }}>
                          {new Date(err.timestamp).toLocaleString()}
                        </Typography>
                      </Stack>
                      <Typography variant="body2" sx={{ fontWeight: 600, color: 'error.main', wordBreak: 'break-word' }}>
                        {err.message}
                      </Typography>
                    </Stack>
                  </AccordionSummary>
                  <AccordionDetails sx={{ px: 2.5, pb: 2.5 }}>
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
                      <Button
                        size="small"
                        variant="contained"
                        startIcon={<Copy size={14} />}
                        onClick={() => copyStack(err)}
                      >
                        复制报错堆栈
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<Copy size={14} />}
                        onClick={() => copyFullReport(err)}
                      >
                        复制完整诊断报告
                      </Button>
                      {err.hasRequestPayload && (
                        <Button
                          size="small"
                          variant="outlined"
                          color="primary"
                          startIcon={<Download size={14} />}
                          onClick={() => downloadRequestPayload(err)}
                        >
                          下载请求体 (.json)
                        </Button>
                      )}
                      {err.requestId && (
                        <Chip size="small" variant="outlined" label={`Request ID: ${err.requestId}`} />
                      )}
                      {err.userId && (
                        <Chip size="small" variant="outlined" label={`User: ${err.userId}`} />
                      )}
                    </Stack>

                    {err.upstreamBody && (
                      <Box sx={{ mb: 2 }}>
                        <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary', display: 'block', mb: 0.5 }}>
                          上游响应内容
                        </Typography>
                        <Box
                          component="pre"
                          sx={{
                            m: 0,
                            p: 1.5,
                            borderRadius: 2,
                            bgcolor: theme.palette.surfaceContainer,
                            border: `1px solid ${theme.palette.outlineVariant}`,
                            fontSize: '0.78rem',
                            overflowX: 'auto',
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-word',
                          }}
                        >
                          {err.upstreamBody}
                        </Box>
                      </Box>
                    )}

                    {err.stack && (
                      <Box>
                        <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary', display: 'block', mb: 0.5 }}>
                          堆栈跟踪 (Stack Trace)
                        </Typography>
                        <Box
                          component="pre"
                          sx={{
                            m: 0,
                            p: 1.5,
                            borderRadius: 2,
                            bgcolor: theme.palette.surfaceContainer,
                            border: `1px solid ${theme.palette.outlineVariant}`,
                            fontSize: '0.78rem',
                            overflowX: 'auto',
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-word',
                          }}
                        >
                          {err.stack}
                        </Box>
                      </Box>
                    )}
                  </AccordionDetails>
                </Accordion>
              ))}
            </Stack>
          )}
        </Box>
      )}

      <Snackbar
        open={Boolean(snackbar)}
        autoHideDuration={2000}
        onClose={() => setSnackbar('')}
        message={snackbar}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </Box>
  );
}
