import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Container,
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Stack,
  Divider,
  Alert,
  Chip,
  LinearProgress,
} from '@mui/material';
import { useAuth } from '../contexts/AuthContext';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { NotificationCenter } from '../components/NotificationCenter';
import axios from 'axios';
import { formatCurrency } from '../utils/currency';

interface DashboardStats {
  balance: number;
  totalUsage: number;
  totalRequests: number;
  totalCost: number;
}

interface ModelUsageSummary {
  model: string;
  requests: number;
  tokens: number;
  cost: number;
}

export function UserDashboard() {
  const navigate = useNavigate();
  const { user, token } = useAuth();
  const { t } = useTranslation();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [modelBreakdown, setModelBreakdown] = useState<ModelUsageSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user || !token) {
      navigate('/login');
      return;
    }

    const fetchStats = async () => {
      try {
        const [profileRes, recordsRes] = await Promise.all([
          axios.get('/api/user/profile', {
            headers: { Authorization: `Bearer ${token}` },
          }),
          axios.get('/api/user/usage/records', {
            headers: { Authorization: `Bearer ${token}` },
          }).catch(() => ({ data: [] })),
        ]);

        const records: Array<{ model: string; totalTokens?: number; promptTokens?: number; completionTokens?: number; cost?: number }> =
          Array.isArray(recordsRes.data) ? recordsRes.data : [];

        const map = new Map<string, ModelUsageSummary>();
        let totalRequests = 0;
        let totalCost = 0;

        for (const r of records) {
          const modelName = r.model || 'unknown';
          const tokens = r.totalTokens ?? ((r.promptTokens || 0) + (r.completionTokens || 0));
          const cost = r.cost || 0;
          totalRequests += 1;
          totalCost += cost;
          const prev = map.get(modelName) || { model: modelName, requests: 0, tokens: 0, cost: 0 };
          prev.requests += 1;
          prev.tokens += tokens;
          prev.cost += cost;
          map.set(modelName, prev);
        }

        const sortedModels = Array.from(map.values()).sort((a, b) => b.tokens - a.tokens);
        setModelBreakdown(sortedModels);
        setStats({
          balance: profileRes.data.balance,
          totalUsage: profileRes.data.totalUsage,
          totalRequests,
          totalCost,
        });
      } catch (err: any) {
        setError(err.response?.data?.error || 'Failed to load stats');
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, [user, token, navigate]);

  if (loading) {
    return <LoadingSpinner />;
  }

  const maxModelTokens = Math.max(1, ...modelBreakdown.map((m) => m.tokens));

  return (
    <Container maxWidth="lg" sx={{ py: 1 }}>
      {/* 头部 */}
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" sx={{ fontWeight: 600, mb: 1 }}>
          {t('dashboard.welcome', { user: user?.username })}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('dashboard.manageYourAccount')}
        </Typography>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {/* 统计卡片 */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 3, mb: 4 }}>
        <Card>
          <CardContent>
            <Typography color="textSecondary" gutterBottom>
              {t('dashboard.accountBalance')}
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 600 }}>
              {formatCurrency(stats?.balance || 0, 2)}
            </Typography>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography color="textSecondary" gutterBottom>
              {t('dashboard.totalUsage')}
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 600 }}>
              {stats?.totalUsage || 0} tokens
            </Typography>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography color="textSecondary" gutterBottom>
              {t('dashboard.totalRequests')}
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 600 }}>
              {stats?.totalRequests || 0}
            </Typography>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography color="textSecondary" gutterBottom>
              {t('dashboard.totalCost')}
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 600 }}>
              {formatCurrency(stats?.totalCost || 0, 2)}
            </Typography>
          </CardContent>
        </Card>
      </Box>

      {/* 模型用量分布 */}
      <Card sx={{ mb: 4 }}>
        <CardContent>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              模型用量明细
            </Typography>
            <Button size="small" onClick={() => navigate('/usage')}>
              查看完整报表
            </Button>
          </Stack>
          {modelBreakdown.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              暂无模型调用记录
            </Typography>
          ) : (
            <Stack spacing={1.75}>
              {modelBreakdown.slice(0, 8).map((item) => {
                const pct = Math.round((item.tokens / maxModelTokens) * 100);
                return (
                  <Box key={item.model}>
                    <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} sx={{ mb: 0.5 }} spacing={0.5}>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Chip label={item.model} size="small" color="primary" variant="outlined" />
                        <Typography variant="caption" color="text.secondary">
                          {item.requests.toLocaleString()} 次请求
                        </Typography>
                      </Stack>
                      <Typography variant="body2" fontWeight={600}>
                        {item.tokens.toLocaleString()} toks · {formatCurrency(item.cost, 4)}
                      </Typography>
                    </Stack>
                    <LinearProgress variant="determinate" value={pct} sx={{ height: 6, borderRadius: 999 }} />
                  </Box>
                );
              })}
            </Stack>
          )}
        </CardContent>
      </Card>

      {/* 快速操作 */}
      <Card sx={{ mb: 4 }}>
        <CardContent>
          <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>
            {t('dashboard.quickActions')}
          </Typography>
          <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
            <Button
              variant="contained"
              onClick={() => navigate('/keys')}
            >
              {t('dashboard.manageApiKeys')}
            </Button>
            <Button
              variant="outlined"
              onClick={() => navigate('/usage')}
            >
              {t('dashboard.viewUsage')}
            </Button>
            <Button
              variant="outlined"
              onClick={() => navigate('/billing')}
            >
              {t('dashboard.viewBilling')}
            </Button>
            <Button
              variant="outlined"
              onClick={() => navigate('/profile')}
            >
              {t('dashboard.editProfile')}
            </Button>
            <Button
              variant="outlined"
              onClick={() => navigate('/invitation')}
            >
              {t('userNav.invitation')}
            </Button>
            <Button
              variant="outlined"
              onClick={() => navigate('/actions')}
            >
              {t('dashboard.manageActions')}
            </Button>
          </Stack>
        </CardContent>
      </Card>

      {/* 公告通知 */}
      <Box sx={{ mb: 4 }}>
        <NotificationCenter maxItems={3} />
      </Box>

      {/* 用户信息 */}
      <Card>
        <CardContent>
          <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>
            {t('dashboard.accountInformation')}
          </Typography>
          <Divider sx={{ mb: 2 }} />
          <Stack spacing={1}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 0.5, columnGap: 1 }}>
              <Typography color="textSecondary">{t('auth.username')}:</Typography>
              <Typography>{user?.username}</Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 0.5, columnGap: 1 }}>
              <Typography color="textSecondary">{t('auth.email')}:</Typography>
              <Typography>{user?.email}</Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 0.5, columnGap: 1 }}>
              <Typography color="textSecondary">{t('common.role')}:</Typography>
              <Typography sx={{ textTransform: 'capitalize' }}>{user?.role}</Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 0.5, columnGap: 1 }}>
              <Typography color="textSecondary">{t('common.status')}:</Typography>
              <Typography sx={{ color: user?.enabled ? 'success.main' : 'error.main' }}>
                {user?.enabled ? t('common.active') : t('common.disabled')}
              </Typography>
            </Box>
          </Stack>
        </CardContent>
      </Card>
    </Container>
  );
}
