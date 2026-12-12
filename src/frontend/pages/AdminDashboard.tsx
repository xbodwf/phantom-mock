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
  Alert,
} from '@mui/material';
import { Users, Shield, Key, Cpu, Wallet, TrendingUp, Activity, DollarSign } from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import { useAuth } from '../contexts/AuthContext';
import { LoadingSpinner } from '../components/LoadingSpinner';
import axios from 'axios';
import { formatCurrency } from '../utils/currency';

interface AdminStats {
  totalUsers: number;
  totalApiKeys: number;
  totalActions: number;
  totalModels: number;
  activeUsers: number;
  adminUsers: number;
}

interface UsageStats {
  totalUsers: number;
  totalBalance: number;
  totalUsage: number;
  totalCost: number;
  averageBalance: number;
  averageUsage: number;
}

export function AdminDashboard() {
  const navigate = useNavigate();
  const { user, token } = useAuth();
  const { t } = useTranslation();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [usageStats, setUsageStats] = useState<UsageStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user || !token || user.role !== 'admin') {
      navigate('/login');
      return;
    }

    fetchStats();
  }, [user, token, navigate]);

  const fetchStats = async () => {
    try {
      const [systemRes, usageRes] = await Promise.all([
        axios.get('/api/admin/analytics/system', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        axios.get('/api/admin/analytics/usage', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      setStats(systemRes.data);
      setUsageStats(usageRes.data);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load stats');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <Container maxWidth="lg" sx={{ py: 1 }}>
      <PageHeader
        title={t('admin.dashboard')}
        subtitle={t('admin.systemOverview')}
      />

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {/* 系统统计 */}
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.75 }}>
        {t('admin.systemStatistics')}
      </Typography>
      <Box className="stagger" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2.5, mb: 3.5 }}>
        <StatCard
          label={t('admin.totalUsers')}
          value={stats?.totalUsers || 0}
          subtext={`${stats?.activeUsers || 0} ${t('common.active')}`}
          icon={<Users size={18} />}
        />
        <StatCard
          label={t('admin.adminUsers')}
          value={stats?.adminUsers || 0}
          icon={<Shield size={18} />}
        />
        <StatCard
          label={t('admin.totalApiKeys')}
          value={stats?.totalApiKeys || 0}
          icon={<Key size={18} />}
        />
        <StatCard
          label={t('admin.totalModels')}
          value={stats?.totalModels || 0}
          icon={<Cpu size={18} />}
        />
      </Box>

      {/* 使用统计 */}
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.75 }}>
        {t('admin.usageAnalytics')}
      </Typography>
      <Box className="stagger" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2.5, mb: 3.5 }}>
        <StatCard
          label={t('admin.totalBalance')}
          value={formatCurrency(usageStats?.totalBalance || 0, 2)}
          icon={<Wallet size={18} />}
        />
        <StatCard
          label={t('admin.averageBalance')}
          value={formatCurrency(usageStats?.averageBalance || 0, 2)}
          icon={<TrendingUp size={18} />}
        />
        <StatCard
          label={t('admin.totalUsage')}
          value={`${(usageStats?.totalUsage || 0).toLocaleString()} toks`}
          icon={<Activity size={18} />}
        />
        <StatCard
          label={t('admin.totalCost')}
          value={formatCurrency(usageStats?.totalCost || 0)}
          icon={<DollarSign size={18} />}
        />
      </Box>

      {/* 快速操作 */}
      <Card>
        <CardContent>
          <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>
            {t('admin.quickActions')}
          </Typography>
          <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
            <Button
              variant="contained"
              onClick={() => navigate('/console/users')}
            >
              {t('admin.manageUsers')}
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </Container>
  );
}
