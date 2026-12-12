import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Container,
  Box,
  Card,
  CardContent,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Alert,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Stack,
  Chip,
  LinearProgress,
  ToggleButton,
  ToggleButtonGroup,
  useTheme,
} from '@mui/material';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ModelIcon } from '../components/ModelIcon';
import api from '../utils/api';
import { formatDateTime } from '../utils/dateUtils';
import { formatCurrency } from '../utils/currency';

interface UsageRecord {
  id: string;
  userId: string;
  apiKeyId: string;
  model: string;
  endpoint: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cost: number;
  timestamp: number;
  requestId: string;
}

interface ApiKeyItem {
  id: string;
  name: string;
  key?: string;
}

const MODEL_PALETTE = [
  '#ff8c38',
  '#60a5fa',
  '#34d399',
  '#a78bfa',
  '#f472b6',
  '#fbbf24',
  '#38bdf8',
  '#fb7185',
];

function toDateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortDate(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

function isWebChatRecord(apiKeyId?: string): boolean {
  return !apiKeyId || apiKeyId === 'chat-ui' || apiKeyId === 'jwt-auth';
}

export function UserUsagePage() {
  const navigate = useNavigate();
  const theme = useTheme();
  const { user, token } = useAuth();
  const { t } = useTranslation();

  const [records, setRecords] = useState<UsageRecord[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [timeRange, setTimeRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [selectedModel, setSelectedModel] = useState<string>('all');
  const [selectedEndpoint, setSelectedEndpoint] = useState<string>('all');
  const [dimension, setDimension] = useState<'callType' | 'apiKey'>('callType');
  const [callTypeFilter, setCallTypeFilter] = useState<'all' | 'apiKey' | 'webchat'>('all');
  const [selectedApiKeyId, setSelectedApiKeyId] = useState<string>('all');
  const [chartMetric, setChartMetric] = useState<'cost' | 'tokens' | 'requests'>('cost');

  useEffect(() => {
    if (!user || !token) {
      navigate('/login');
      return;
    }
    const load = async () => {
      try {
        const [usageRes, keysRes] = await Promise.all([
          api.get('/api/user/usage/records'),
          api.get('/api/user/api-keys').catch(() => ({ data: { keys: [] } })),
        ]);
        setRecords(Array.isArray(usageRes.data) ? usageRes.data : []);
        setApiKeys(Array.isArray(keysRes.data?.keys) ? keysRes.data.keys : []);
      } catch (err: any) {
        setError(err.response?.data?.error || 'Failed to load usage records');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [user, token, navigate]);

  const apiKeyNameMap = useMemo(() => {
    const map = new Map<string, string>();
    apiKeys.forEach((k) => map.set(k.id, k.name || k.id.slice(0, 8)));
    return map;
  }, [apiKeys]);

  const allModels = useMemo(() => [...new Set(records.map((r) => r.model))], [records]);
  const allEndpoints = useMemo(() => [...new Set(records.map((r) => r.endpoint))], [records]);

  const filteredRecords = useMemo(() => {
    const now = Date.now();
    const startMs =
      timeRange === '7d'
        ? now - 7 * 24 * 60 * 60 * 1000
        : timeRange === '30d'
        ? now - 30 * 24 * 60 * 60 * 1000
        : timeRange === '90d'
        ? now - 90 * 24 * 60 * 60 * 1000
        : 0;

    return records.filter((record) => {
      if (timeRange !== 'all' && record.timestamp < startMs) return false;
      if (selectedModel !== 'all' && record.model !== selectedModel) return false;
      if (selectedEndpoint !== 'all' && record.endpoint !== selectedEndpoint) return false;
      if (dimension === 'callType') {
        if (callTypeFilter === 'apiKey' && isWebChatRecord(record.apiKeyId)) return false;
        if (callTypeFilter === 'webchat' && !isWebChatRecord(record.apiKeyId)) return false;
      } else if (dimension === 'apiKey') {
        if (isWebChatRecord(record.apiKeyId)) return false;
        if (selectedApiKeyId !== 'all' && record.apiKeyId !== selectedApiKeyId) return false;
      }
      return true;
    });
  }, [records, timeRange, selectedModel, selectedEndpoint, dimension, callTypeFilter, selectedApiKeyId]);

  const summary = useMemo(() => {
    const totalRequests = filteredRecords.length;
    const totalInputTokens = filteredRecords.reduce((sum, r) => sum + (r.promptTokens || 0), 0);
    const totalOutputTokens = filteredRecords.reduce((sum, r) => sum + (r.completionTokens || 0), 0);
    const totalCost = filteredRecords.reduce((sum, r) => sum + (r.cost || 0), 0);
    const apiKeyRequests = filteredRecords.filter((r) => !isWebChatRecord(r.apiKeyId)).length;
    const webChatRequests = totalRequests - apiKeyRequests;
    const avgCostPerReq = totalRequests > 0 ? totalCost / totalRequests : 0;
    return {
      totalRequests,
      totalInputTokens,
      totalOutputTokens,
      totalTokens: totalInputTokens + totalOutputTokens,
      totalCost,
      apiKeyRequests,
      webChatRequests,
      avgCostPerReq,
    };
  }, [filteredRecords]);

  // Top models ranked by total cost (for stacked bar series)
  const topSeriesKeys = useMemo(() => {
    const totals = new Map<string, number>();
    filteredRecords.forEach((r) => {
      const val =
        chartMetric === 'cost'
          ? r.cost || 0
          : chartMetric === 'tokens'
          ? r.totalTokens || 0
          : 1;
      totals.set(r.model, (totals.get(r.model) || 0) + val);
    });
    return Array.from(totals.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([model]) => model);
  }, [filteredRecords, chartMetric]);

  const seriesColorMap = useMemo(() => {
    const map = new Map<string, string>();
    topSeriesKeys.forEach((m, idx) => {
      map.set(m, MODEL_PALETTE[idx % MODEL_PALETTE.length]);
    });
    return map;
  }, [topSeriesKeys]);

  // Build daily stacked dataset with zero-filled days
  const dailyChartData = useMemo(() => {
    const daysCount = timeRange === '7d' ? 7 : timeRange === '90d' ? 90 : 30;
    const dayMap = new Map<string, Record<string, any>>();

    if (timeRange !== 'all') {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      for (let i = daysCount - 1; i >= 0; i--) {
        const d = new Date(today.getTime() - i * 24 * 60 * 60 * 1000);
        const key = toDateKey(d.getTime());
        const row: Record<string, any> = {
          dateKey: key,
          label: formatShortDate(key),
          total: 0,
        };
        topSeriesKeys.forEach((m) => {
          row[m] = 0;
        });
        row['__other'] = 0;
        dayMap.set(key, row);
      }
    }

    filteredRecords.forEach((r) => {
      const key = toDateKey(r.timestamp);
      if (!dayMap.has(key)) {
        const row: Record<string, any> = {
          dateKey: key,
          label: formatShortDate(key),
          total: 0,
        };
        topSeriesKeys.forEach((m) => {
          row[m] = 0;
        });
        row['__other'] = 0;
        dayMap.set(key, row);
      }
      const row = dayMap.get(key)!;
      const val =
        chartMetric === 'cost'
          ? r.cost || 0
          : chartMetric === 'tokens'
          ? r.totalTokens || 0
          : 1;
      const seriesKey = topSeriesKeys.includes(r.model) ? r.model : '__other';
      row[seriesKey] = (row[seriesKey] || 0) + val;
      row.total += val;
    });

    return Array.from(dayMap.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }, [filteredRecords, timeRange, topSeriesKeys, chartMetric]);

  const byModel = useMemo(() => {
    const map: Record<string, { requests: number; inputTokens: number; outputTokens: number; cost: number }> = {};
    filteredRecords.forEach((record) => {
      if (!map[record.model]) {
        map[record.model] = { requests: 0, inputTokens: 0, outputTokens: 0, cost: 0 };
      }
      map[record.model].requests += 1;
      map[record.model].inputTokens += record.promptTokens || 0;
      map[record.model].outputTokens += record.completionTokens || 0;
      map[record.model].cost += record.cost || 0;
    });
    return map;
  }, [filteredRecords]);

  const byEndpoint = useMemo(() => {
    const map: Record<string, { requests: number; tokens: number; cost: number }> = {};
    filteredRecords.forEach((record) => {
      const ep = record.endpoint || 'unknown';
      if (!map[ep]) map[ep] = { requests: 0, tokens: 0, cost: 0 };
      map[ep].requests += 1;
      map[ep].tokens += record.totalTokens || 0;
      map[ep].cost += record.cost || 0;
    });
    return map;
  }, [filteredRecords]);

  const formatMetricValue = (v: number) => {
    if (chartMetric === 'cost') return formatCurrency(v);
    if (chartMetric === 'tokens') return v >= 1000000 ? `${(v / 1000000).toFixed(2)}M` : v >= 1000 ? `${(v / 1000).toFixed(1)}K` : String(v);
    return v.toLocaleString();
  };

  const CustomBarTooltip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const row = payload[0]?.payload;
    if (!row) return null;
    const nonZeroEntries = payload.filter((p: any) => Number(p.value) > 0);
    return (
      <Box
        sx={{
          bgcolor: theme.palette.surfaceContainerHigh,
          border: `1px solid ${theme.palette.outlineVariant}`,
          borderRadius: 4,
          p: 1.75,
          minWidth: 210,
          boxShadow: 4,
        }}
      >
        <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={3} sx={{ mb: nonZeroEntries.length ? 1 : 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
            {row.dateKey}
          </Typography>
          <Typography variant="body2" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
            {formatMetricValue(row.total || 0)}
          </Typography>
        </Stack>
        <Stack spacing={0.6}>
          {nonZeroEntries.map((entry: any) => (
            <Stack key={entry.dataKey} direction="row" justifyContent="space-between" alignItems="center" spacing={2}>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
                <Box
                  sx={{
                    width: 10,
                    height: 10,
                    borderRadius: 0.75,
                    bgcolor: entry.color,
                    flexShrink: 0,
                  }}
                />
                <Typography variant="caption" noWrap sx={{ color: 'text.secondary', fontSize: '0.78rem' }}>
                  {entry.dataKey === '__other' ? '其他模型' : entry.dataKey}
                </Typography>
              </Stack>
              <Typography variant="caption" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                {formatMetricValue(Number(entry.value) || 0)}
              </Typography>
            </Stack>
          ))}
        </Stack>
      </Box>
    );
  };

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <Container maxWidth="lg" sx={{ px: { xs: 1.5, sm: 2.5, md: 3 }, py: 4 }}>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 700, mb: 0.75 }}>
          {t('usage.title', '使用详情')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('usage.description', '查看消费金额、模型调用分布、Token 用量与请求明细')}
        </Typography>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3, borderRadius: 3 }}>
          {error}
        </Alert>
      )}

      {/* Main Modrift-style MD3 Stacked Chart Card */}
      <Card
        elevation={0}
        sx={{
          mb: 3,
          borderRadius: 5,
          bgcolor: theme.palette.surfaceContainerLow,
          border: `1px solid ${theme.palette.outlineVariant}`,
        }}
      >
        <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            justifyContent="space-between"
            alignItems={{ xs: 'flex-start', sm: 'center' }}
            spacing={2}
            sx={{ mb: 2.5 }}
          >
            <Stack direction="row" spacing={1.5} alignItems="baseline" flexWrap="wrap">
              <Typography variant="subtitle1" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                {chartMetric === 'cost'
                  ? '消费金额'
                  : chartMetric === 'tokens'
                  ? 'Token 用量'
                  : '请求次数'}
              </Typography>
              <Typography variant="h5" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                {chartMetric === 'cost'
                  ? formatCurrency(summary.totalCost)
                  : chartMetric === 'tokens'
                  ? summary.totalTokens.toLocaleString()
                  : summary.totalRequests.toLocaleString()}
              </Typography>
            </Stack>

            <Stack direction="row" spacing={1} flexWrap="wrap" alignItems="center" useFlexGap>
              {/* Segmented Pill Toggle: 调用类型 | API Key */}
              <ToggleButtonGroup
                size="small"
                exclusive
                value={dimension}
                onChange={(_, val) => {
                  if (val) setDimension(val);
                }}
                sx={{
                  bgcolor: theme.palette.surfaceContainerHigh,
                  borderRadius: 999,
                  p: 0.35,
                  '& .MuiToggleButton-root': {
                    border: 'none',
                    borderRadius: 999,
                    px: 1.75,
                    py: 0.45,
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    textTransform: 'none',
                    '&.Mui-selected': {
                      bgcolor: theme.palette.secondaryContainer,
                      color: theme.palette.onSecondaryContainer,
                    },
                  },
                }}
              >
                <ToggleButton value="callType">调用类型</ToggleButton>
                <ToggleButton value="apiKey">API Key</ToggleButton>
              </ToggleButtonGroup>

              <ToggleButtonGroup
                size="small"
                exclusive
                value={chartMetric}
                onChange={(_, val) => {
                  if (val) setChartMetric(val);
                }}
                sx={{
                  bgcolor: theme.palette.surfaceContainerHigh,
                  borderRadius: 999,
                  p: 0.35,
                  '& .MuiToggleButton-root': {
                    border: 'none',
                    borderRadius: 999,
                    px: 1.4,
                    py: 0.45,
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    textTransform: 'none',
                    '&.Mui-selected': {
                      bgcolor: theme.palette.primaryContainer,
                      color: theme.palette.onPrimaryContainer,
                    },
                  },
                }}
              >
                <ToggleButton value="cost">金额</ToggleButton>
                <ToggleButton value="tokens">Tokens</ToggleButton>
                <ToggleButton value="requests">请求</ToggleButton>
              </ToggleButtonGroup>
            </Stack>
          </Stack>

          {/* Filter Bar */}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 3 }} flexWrap="wrap" useFlexGap>
            <FormControl size="small" sx={{ minWidth: 120 }}>
              <InputLabel>{t('usage.timeRange', '时间范围')}</InputLabel>
              <Select
                value={timeRange}
                label={t('usage.timeRange', '时间范围')}
                onChange={(e) => setTimeRange(e.target.value as any)}
              >
                <MenuItem value="7d">{t('usage.last7Days', '最近 7 天')}</MenuItem>
                <MenuItem value="30d">{t('usage.last30Days', '最近 30 天')}</MenuItem>
                <MenuItem value="90d">{t('usage.last90Days', '最近 90 天')}</MenuItem>
                <MenuItem value="all">{t('usage.allTime', '全部时间')}</MenuItem>
              </Select>
            </FormControl>

            {dimension === 'callType' ? (
              <FormControl size="small" sx={{ minWidth: 130 }}>
                <InputLabel>调用类型</InputLabel>
                <Select
                  value={callTypeFilter}
                  label="调用类型"
                  onChange={(e) => setCallTypeFilter(e.target.value as any)}
                >
                  <MenuItem value="all">全部来源</MenuItem>
                  <MenuItem value="apiKey">API Key</MenuItem>
                  <MenuItem value="webchat">WebChat</MenuItem>
                </Select>
              </FormControl>
            ) : (
              <FormControl size="small" sx={{ minWidth: 160 }}>
                <InputLabel>选择 API Key</InputLabel>
                <Select
                  value={selectedApiKeyId}
                  label="选择 API Key"
                  onChange={(e) => setSelectedApiKeyId(e.target.value)}
                >
                  <MenuItem value="all">全部 API Keys</MenuItem>
                  {apiKeys.map((k) => (
                    <MenuItem key={k.id} value={k.id}>
                      {k.name || k.id}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}

            <FormControl size="small" sx={{ minWidth: 150 }}>
              <InputLabel>{t('usage.model', '模型')}</InputLabel>
              <Select
                value={selectedModel}
                label={t('usage.model', '模型')}
                onChange={(e) => setSelectedModel(e.target.value)}
              >
                <MenuItem value="all">{t('usage.allModels', '全部模型')}</MenuItem>
                {allModels.map((model) => (
                  <MenuItem key={model} value={model}>
                    {model}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size="small" sx={{ minWidth: 130 }}>
              <InputLabel>{t('usage.endpoint', '端点')}</InputLabel>
              <Select
                value={selectedEndpoint}
                label={t('usage.endpoint', '端点')}
                onChange={(e) => setSelectedEndpoint(e.target.value)}
              >
                <MenuItem value="all">{t('usage.allEndpoints', '全部端点')}</MenuItem>
                {allEndpoints.map((endpoint) => (
                  <MenuItem key={endpoint} value={endpoint} sx={{ textTransform: 'capitalize' }}>
                    {endpoint}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Stack>

          {/* Chart Canvas */}
          <Box sx={{ width: '100%', height: 280 }}>
            {dailyChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyChartData} barCategoryGap="24%">
                  <CartesianGrid
                    vertical={false}
                    stroke={theme.palette.outlineVariant}
                    strokeOpacity={0.6}
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={{ stroke: theme.palette.outlineVariant }}
                    tickLine={false}
                    minTickGap={28}
                    tick={{ fontSize: 12, fill: theme.palette.text.secondary }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    width={52}
                    tick={{ fontSize: 12, fill: theme.palette.text.secondary }}
                    tickFormatter={(v) =>
                      chartMetric === 'cost'
                        ? Number(v).toFixed(v > 0 && v < 1 ? 2 : 0)
                        : v >= 1000
                        ? `${Math.round(v / 1000)}k`
                        : String(v)
                    }
                  />
                  <Tooltip
                    cursor={{
                      fill: 'transparent',
                      stroke: theme.palette.outline,
                      strokeDasharray: '4 4',
                    }}
                    content={<CustomBarTooltip />}
                  />
                  {topSeriesKeys.map((modelKey, idx) => (
                    <Bar
                      key={modelKey}
                      dataKey={modelKey}
                      stackId="daily"
                      fill={seriesColorMap.get(modelKey) || MODEL_PALETTE[0]}
                      radius={idx === topSeriesKeys.length - 1 ? [6, 6, 0, 0] : [0, 0, 0, 0]}
                    />
                  ))}
                  <Bar
                    dataKey="__other"
                    stackId="daily"
                    fill="#94a3b8"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <Box sx={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Typography color="text.secondary">{t('usage.noUsageData', '暂无使用记录')}</Typography>
              </Box>
            )}
          </Box>
        </CardContent>
      </Card>

      {/* MD3 Tonal KPI Grid */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2, mb: 3 }}>
        <Card elevation={0} sx={{ borderRadius: 4, bgcolor: theme.palette.surfaceContainerLow, border: `1px solid ${theme.palette.outlineVariant}` }}>
          <CardContent>
            <Typography variant="caption" color="text.secondary">
              {t('usage.totalRequests', '总请求数')}
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 700, mt: 0.5, fontVariantNumeric: 'tabular-nums' }}>
              {summary.totalRequests.toLocaleString()}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              API {summary.apiKeyRequests} · Web {summary.webChatRequests}
            </Typography>
          </CardContent>
        </Card>

        <Card elevation={0} sx={{ borderRadius: 4, bgcolor: theme.palette.surfaceContainerLow, border: `1px solid ${theme.palette.outlineVariant}` }}>
          <CardContent>
            <Typography variant="caption" color="text.secondary">
              {t('usage.promptTokens', '输入 Tokens')}
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 700, mt: 0.5, fontVariantNumeric: 'tabular-nums' }}>
              {summary.totalInputTokens.toLocaleString()}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              输出 {summary.totalOutputTokens.toLocaleString()}
            </Typography>
          </CardContent>
        </Card>

        <Card elevation={0} sx={{ borderRadius: 4, bgcolor: theme.palette.surfaceContainerLow, border: `1px solid ${theme.palette.outlineVariant}` }}>
          <CardContent>
            <Typography variant="caption" color="text.secondary">
              总 Tokens
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 700, mt: 0.5, fontVariantNumeric: 'tabular-nums' }}>
              {summary.totalTokens.toLocaleString()}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              输入 + 输出合计
            </Typography>
          </CardContent>
        </Card>

        <Card elevation={0} sx={{ borderRadius: 4, bgcolor: theme.palette.surfaceContainerLow, border: `1px solid ${theme.palette.outlineVariant}` }}>
          <CardContent>
            <Typography variant="caption" color="text.secondary">
              {t('usage.totalCost', '总消费')}
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 700, mt: 0.5, fontVariantNumeric: 'tabular-nums' }}>
              {formatCurrency(summary.totalCost)}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              均价 {formatCurrency(summary.avgCostPerReq)} / 次
            </Typography>
          </CardContent>
        </Card>
      </Box>

      {/* Usage by Model + Endpoint Breakdown */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '2fr 1fr' }, gap: 3, mb: 3 }}>
        <Card elevation={0} sx={{ borderRadius: 4, bgcolor: theme.palette.surfaceContainerLow, border: `1px solid ${theme.palette.outlineVariant}` }}>
          <CardContent>
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>
              {t('usage.usageByModel', '模型用量分布')}
            </Typography>
            {Object.keys(byModel).length > 0 ? (
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>{t('usage.model', '模型')}</TableCell>
                      <TableCell align="right">{t('usage.requests', '请求数')}</TableCell>
                      <TableCell align="right">{t('usage.promptTokens', '输入')}</TableCell>
                      <TableCell align="right">{t('usage.completionTokens', '输出')}</TableCell>
                      <TableCell align="right">{t('usage.cost', '消费')}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {Object.entries(byModel)
                      .sort((a, b) => b[1].cost - a[1].cost || (b[1].inputTokens + b[1].outputTokens) - (a[1].inputTokens + a[1].outputTokens))
                      .map(([model, data]) => {
                        const totalToks = data.inputTokens + data.outputTokens;
                        const maxToks = Math.max(1, ...Object.values(byModel).map((d) => d.inputTokens + d.outputTokens));
                        const pct = Math.round((totalToks / maxToks) * 100);
                        return (
                          <TableRow key={model} hover>
                            <TableCell>
                              <Stack spacing={0.5}>
                                <Stack direction="row" spacing={1} alignItems="center">
                                  <ModelIcon modelId={model} size={18} />
                                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                    {model}
                                  </Typography>
                                </Stack>
                                <LinearProgress
                                  variant="determinate"
                                  value={pct}
                                  sx={{
                                    height: 4,
                                    borderRadius: 999,
                                    maxWidth: 180,
                                    bgcolor: theme.palette.surfaceContainerHigh,
                                    '& .MuiLinearProgress-bar': {
                                      bgcolor: seriesColorMap.get(model) || theme.palette.primary.main,
                                    },
                                  }}
                                />
                              </Stack>
                            </TableCell>
                            <TableCell align="right">{data.requests.toLocaleString()}</TableCell>
                            <TableCell align="right">{data.inputTokens.toLocaleString()}</TableCell>
                            <TableCell align="right">{data.outputTokens.toLocaleString()}</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 600 }}>{formatCurrency(data.cost)}</TableCell>
                          </TableRow>
                        );
                      })}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : (
              <Typography sx={{ color: 'text.secondary' }}>{t('usage.noUsageData', '暂无数据')}</Typography>
            )}
          </CardContent>
        </Card>

        <Card elevation={0} sx={{ borderRadius: 4, bgcolor: theme.palette.surfaceContainerLow, border: `1px solid ${theme.palette.outlineVariant}` }}>
          <CardContent>
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>
              端点统计
            </Typography>
            {Object.keys(byEndpoint).length > 0 ? (
              <Stack spacing={1.5}>
                {Object.entries(byEndpoint)
                  .sort((a, b) => b[1].requests - a[1].requests)
                  .map(([ep, data]) => {
                    const pct = summary.totalRequests > 0 ? Math.round((data.requests / summary.totalRequests) * 100) : 0;
                    return (
                      <Box
                        key={ep}
                        sx={{
                          p: 1.5,
                          borderRadius: 3,
                          bgcolor: theme.palette.surfaceContainer,
                        }}
                      >
                        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.75 }}>
                          <Chip
                            size="small"
                            label={ep}
                            sx={{
                              textTransform: 'capitalize',
                              fontWeight: 600,
                              bgcolor: theme.palette.secondaryContainer,
                              color: theme.palette.onSecondaryContainer,
                            }}
                          />
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            {formatCurrency(data.cost)}
                          </Typography>
                        </Stack>
                        <LinearProgress
                          variant="determinate"
                          value={pct}
                          sx={{ height: 5, borderRadius: 999, mb: 0.5 }}
                        />
                        <Stack direction="row" justifyContent="space-between">
                          <Typography variant="caption" color="text.secondary">
                            {data.requests} 次请求 ({pct}%)
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {data.tokens.toLocaleString()} toks
                          </Typography>
                        </Stack>
                      </Box>
                    );
                  })}
              </Stack>
            ) : (
              <Typography sx={{ color: 'text.secondary' }}>{t('usage.noUsageData', '暂无数据')}</Typography>
            )}
          </CardContent>
        </Card>
      </Box>

      {/* Detailed Records */}
      <Card elevation={0} sx={{ borderRadius: 4, bgcolor: theme.palette.surfaceContainerLow, border: `1px solid ${theme.palette.outlineVariant}` }}>
        <CardContent>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>
            {t('usage.detailedRecords', '调用明细')}
          </Typography>
          {filteredRecords.length > 0 ? (
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>{t('usage.time', '时间')}</TableCell>
                    <TableCell>{t('usage.model', '模型')}</TableCell>
                    <TableCell>来源</TableCell>
                    <TableCell>{t('usage.endpoint', '端点')}</TableCell>
                    <TableCell align="right">{t('usage.promptTokens', '输入')}</TableCell>
                    <TableCell align="right">{t('usage.completionTokens', '输出')}</TableCell>
                    <TableCell align="right">{t('usage.cost', '消费')}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredRecords.slice(0, 100).map((record) => {
                    const sourceLabel = isWebChatRecord(record.apiKeyId)
                      ? 'WebChat'
                      : apiKeyNameMap.get(record.apiKeyId) || 'API Key';
                    return (
                      <TableRow key={record.id} hover>
                        <TableCell sx={{ fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                          {formatDateTime(record.timestamp)}
                        </TableCell>
                        <TableCell sx={{ fontWeight: 500 }}>{record.model}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={sourceLabel}
                            variant="outlined"
                            sx={{ height: 22, fontSize: '0.72rem' }}
                          />
                        </TableCell>
                        <TableCell sx={{ textTransform: 'capitalize' }}>{record.endpoint}</TableCell>
                        <TableCell align="right">{(record.promptTokens || 0).toLocaleString()}</TableCell>
                        <TableCell align="right">{(record.completionTokens || 0).toLocaleString()}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>{formatCurrency(record.cost || 0)}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {filteredRecords.length > 100 && (
                <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2, textAlign: 'center' }}>
                  {t('usage.showingFirst100', { total: filteredRecords.length })}
                </Typography>
              )}
            </TableContainer>
          ) : (
            <Typography sx={{ color: 'text.secondary', textAlign: 'center', py: 4 }}>
              {t('usage.noUsageData', '暂无使用记录')}
            </Typography>
          )}
        </CardContent>
      </Card>
    </Container>
  );
}
