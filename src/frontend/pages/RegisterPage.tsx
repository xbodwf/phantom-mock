import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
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

export function RegisterPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, login } = useAuth();
  const { handleError } = useErrorHandler();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    if (user) {
      navigate(user.role === 'admin' ? '/console/dashboard' : '/dashboard', { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('invite');
    if (code) setInviteCode(code);
  }, []);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const handleSendCode = async () => {
    if (!email) {
      setError(t('auth.emailRequired'));
      return;
    }
    setSendingCode(true);
    setError('');
    setSuccess('');
    try {
      await axios.post('/api/auth/send-verification-code', { email });
      setCountdown(60);
      setSuccess(t('auth.codeSentSuccess'));
    } catch (err: any) {
      setError(handleError(err, false));
    } finally {
      setSendingCode(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError(t('auth.passwordMismatch'));
      return;
    }
    if (password.length < 6) {
      setError(t('auth.passwordTooShort'));
      return;
    }
    if (!inviteCode) {
      setError(t('auth.inviteCodeRequired'));
      return;
    }

    setLoading(true);
    try {
      const response = await axios.post('/api/auth/register', {
        username,
        email,
        password,
        verificationCode,
        inviteCode,
      });
      if (response.data.refreshToken) {
        localStorage.setItem('refreshToken', response.data.refreshToken);
      }
      login(response.data.token, response.data.user);
      navigate('/dashboard');
    } catch (err: any) {
      setError(handleError(err, false));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell subtitle={t('auth.registerSubtitle', '创建账号以获取 API Key 与使用在线对话')}>
      <Card>
        <CardContent sx={{ p: { xs: 3, sm: 3.5 } }}>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 2.5 }}>
            {t('auth.register', '注册')}
          </Typography>

          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {success && <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>}

          <form onSubmit={handleRegister}>
            <Stack spacing={1.75}>
              <TextField
                fullWidth
                size="small"
                label={t('auth.username', '用户名')}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                disabled={loading}
              />

              <TextField
                fullWidth
                size="small"
                label={t('auth.email', '邮箱')}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={loading}
              />

              <Stack direction="row" spacing={1}>
                <TextField
                  fullWidth
                  size="small"
                  label={t('auth.verificationCode', '邮箱验证码')}
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value)}
                  disabled={loading}
                />
                <Button
                  variant="outlined"
                  onClick={handleSendCode}
                  disabled={sendingCode || countdown > 0 || !email}
                  sx={{ flexShrink: 0, minWidth: 112 }}
                >
                  {sendingCode ? <CircularProgress size={16} /> : countdown > 0 ? `${countdown}s` : '发送验证码'}
                </Button>
              </Stack>

              <TextField
                fullWidth
                size="small"
                label={t('auth.inviteCode', '邀请码')}
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                required
                disabled={loading}
              />

              <TextField
                fullWidth
                size="small"
                label={t('auth.password', '密码')}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
              />

              <TextField
                fullWidth
                size="small"
                label={t('auth.confirmPassword', '确认密码')}
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                disabled={loading}
              />

              <Button
                fullWidth
                variant="contained"
                type="submit"
                size="large"
                disabled={loading}
                sx={{ mt: 0.5, py: 1.15 }}
              >
                {loading ? <CircularProgress size={22} color="inherit" /> : t('auth.registerButton', '注册')}
              </Button>
            </Stack>
          </form>

          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 2.5 }}>
            <Typography variant="body2" color="text.secondary">
              {t('auth.hasAccount', '已有账号？')}{' '}
              <Link to="/login" style={{ color: 'inherit', fontWeight: 600 }}>
                {t('auth.loginNow', '立即登录')}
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
