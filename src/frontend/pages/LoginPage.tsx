import { useState, useEffect } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import {
  Box,
  TextField,
  Button,
  Typography,
  Card,
  CardContent,
  Alert,
  CircularProgress,
  Stack,
} from '@mui/material';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { useErrorHandler } from '../utils/errorHandler';
import { AuthShell } from '../components/ui/AuthShell';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawRedirect = searchParams.get('redirect') || '/dashboard';
  const redirectTarget = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '/dashboard';
  const { login, user } = useAuth();
  const { t } = useTranslation();
  const { handleError } = useErrorHandler();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user) {
      navigate(redirectTarget, { replace: true });
    }
  }, [user, navigate, redirectTarget]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await axios.post('/api/auth/login', { email, password });
      login(response.data.token, response.data.user);
      navigate(redirectTarget);
    } catch (err: any) {
      setError(handleError(err, false));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell subtitle={t('auth.loginSubtitle', '登录以管理 API Keys 与使用在线对话')}>
      <Card>
        <CardContent sx={{ p: { xs: 3, sm: 3.5 } }}>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 2.5 }}>
            {t('auth.login', '登录')}
          </Typography>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          <form onSubmit={handleLogin}>
            <Stack spacing={2}>
              <TextField
                fullWidth
                label={t('auth.email', '邮箱')}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={loading}
              />

              <TextField
                fullWidth
                label={t('auth.password', '密码')}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
              />

              <Button
                fullWidth
                variant="contained"
                type="submit"
                size="large"
                disabled={loading}
                sx={{ mt: 0.5, py: 1.25 }}
              >
                {loading ? <CircularProgress size={22} color="inherit" /> : t('auth.loginButton', '登录')}
              </Button>
            </Stack>
          </form>

          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 2.5 }}>
            <Typography variant="body2" color="text.secondary">
              {t('auth.noAccount', '还没有账号？')}{' '}
              <Link to="/register" style={{ color: 'inherit', fontWeight: 600 }}>
                {t('auth.registerNow', '立即注册')}
              </Link>
            </Typography>
            <Link to="/models" style={{ fontSize: '0.85rem', color: 'inherit', opacity: 0.8 }}>
              浏览模型广场
            </Link>
          </Stack>
        </CardContent>
      </Card>
    </AuthShell>
  );
}
