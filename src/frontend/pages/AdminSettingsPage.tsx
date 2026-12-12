import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Box,
  Card,
  CardContent,
  Typography,
  TextField,
  Button,
  Switch,
  FormControlLabel,
  Stack,
  Alert,
  Divider,
  useTheme,
} from '@mui/material';
import { Mail, ShieldCheck, Send, LifeBuoy, Save } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { PageHeader } from '../components/ui/PageHeader';
import axios from 'axios';

interface EmailSettings {
  emailVerificationEnabled: boolean;
  resend?: {
    apiKey: string;
    from: string;
    brandName: string;
  };
  supportEmail?: string;
  upstreamTimeoutMs?: number;
}

export function AdminSettingsPage() {
  const navigate = useNavigate();
  const theme = useTheme();
  const { user, token } = useAuth();
  const { t } = useTranslation();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testingEmail, setTestingEmail] = useState(false);
  const [settings, setSettings] = useState<EmailSettings>({
    emailVerificationEnabled: false,
    resend: {
      apiKey: '',
      from: '',
      brandName: '',
    },
    supportEmail: '',
    upstreamTimeoutMs: 180000,
  });

  useEffect(() => {
    if (!user || !token || user.role !== 'admin') {
      navigate('/login');
      return;
    }
    fetchSettings();
  }, [user, token, navigate]);

  const fetchSettings = async () => {
    try {
      const response = await axios.get('/api/settings', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setSettings({
        emailVerificationEnabled: response.data.emailVerificationEnabled || false,
        resend: response.data.resend || {
          apiKey: '',
          from: '',
          brandName: '',
        },
        supportEmail: response.data.supportEmail || '',
        upstreamTimeoutMs: response.data.upstreamTimeoutMs ?? 180000,
      });
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await axios.put('/api/settings', settings, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setSuccess(t('admin.settingsSaved'));
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestEmail = async () => {
    setTestingEmail(true);
    setError('');
    setSuccess('');
    try {
      await axios.post(
        '/api/settings/test-email',
        { to: testEmailTo.trim() },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setSuccess('测试邮件已发送，请查收！');
    } catch (err: any) {
      setError(err.response?.data?.error || '测试邮件发送失败');
    } finally {
      setTestingEmail(false);
    }
  };

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <Box sx={{ maxWidth: 880, mx: 'auto' }}>
      <PageHeader
        title={t('admin.loginSettings')}
        subtitle={t('admin.loginSettingsDesc')}
        actions={
          <Button
            variant="contained"
            startIcon={<Save size={18} />}
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? t('admin.saving') : t('admin.saveSettings')}
          </Button>
        }
      />

      {error && (
        <Alert severity="error" sx={{ mb: 3, borderRadius: 3 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}
      {success && (
        <Alert severity="success" sx={{ mb: 3, borderRadius: 3 }} onClose={() => setSuccess('')}>
          {success}
        </Alert>
      )}

      <Stack spacing={3}>
        {/* Verification Toggle Card */}
        <Card
          sx={{
            backgroundColor: theme.palette.surfaceContainerLow,
            borderColor: theme.palette.outlineVariant,
          }}
        >
          <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
            <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1.5 }}>
              <ShieldCheck size={20} color={theme.palette.primary.main} />
              <Typography variant="h6" sx={{ fontWeight: 600 }}>
                {t('admin.enableEmailVerification')}
              </Typography>
            </Stack>
            <FormControlLabel
              control={
                <Switch
                  checked={settings.emailVerificationEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, emailVerificationEnabled: e.target.checked })
                  }
                />
              }
              label={t('admin.enableEmailVerification')}
            />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {t('admin.emailVerificationHelper')}
            </Typography>
          </CardContent>
        </Card>

        {/* Resend Config Card */}
        <Card
          sx={{
            backgroundColor: theme.palette.surfaceContainerLow,
            borderColor: theme.palette.outlineVariant,
          }}
        >
          <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
            <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 2 }}>
              <Mail size={20} color={theme.palette.primary.main} />
              <Typography variant="h6" sx={{ fontWeight: 600 }}>
                Resend 邮件服务配置
              </Typography>
            </Stack>

            <Alert severity="info" sx={{ mb: 2.5, borderRadius: 2.5 }}>
              使用 Resend 发送注册验证码与系统邮件。API Key 与发件地址也可通过服务端 `.env` 环境变量 `RESEND_API_KEY` / `EMAIL_FROM` 配置。
            </Alert>

            <Stack spacing={2}>
              <TextField
                label="Resend API Key"
                type="password"
                value={settings.resend?.apiKey || ''}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    resend: { ...settings.resend!, apiKey: e.target.value },
                  })
                }
                placeholder="re_xxxxxxxx..."
                fullWidth
                helperText="留空则回退读取环境变量 RESEND_API_KEY"
              />

              <TextField
                label="发件人地址 (From)"
                value={settings.resend?.from || ''}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    resend: { ...settings.resend!, from: e.target.value },
                  })
                }
                placeholder="noreply@yourdomain.com"
                fullWidth
                helperText="需为在 Resend 控制台验证通过的域名邮箱（或环境变量 EMAIL_FROM）"
              />

              <TextField
                label="品牌名称 (Brand Name)"
                value={settings.resend?.brandName || ''}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    resend: { ...settings.resend!, brandName: e.target.value },
                  })
                }
                placeholder="Phantom Mock"
                fullWidth
                helperText="显示在邮件标题与正文中的站点名称"
              />

              <Divider sx={{ my: 1 }} />

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
                <TextField
                  size="small"
                  label="测试收件邮箱"
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  placeholder="you@example.com"
                  sx={{ flex: 1 }}
                />
                <Button
                  variant="outlined"
                  startIcon={<Send size={16} />}
                  disabled={testingEmail || !testEmailTo.trim()}
                  onClick={handleSendTestEmail}
                >
                  {testingEmail ? '发送中...' : '发送测试邮件'}
                </Button>
              </Stack>
            </Stack>
          </CardContent>
        </Card>

        {/* Upstream Timeout Config Card */}
        <Card
          sx={{
            backgroundColor: theme.palette.surfaceContainerLow,
            borderColor: theme.palette.outlineVariant,
          }}
        >
          <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
            <Typography variant="h6" sx={{ fontWeight: 600, mb: 1.5 }}>
              上游转发超时配置
            </Typography>
            <TextField
              fullWidth
              type="number"
              label="上游最大响应时长（秒）"
              value={Math.round((settings.upstreamTimeoutMs ?? 180000) / 1000)}
              onChange={(e) => {
                const sec = Math.max(5, Number(e.target.value) || 180);
                setSettings({ ...settings, upstreamTimeoutMs: sec * 1000 });
              }}
              inputProps={{ min: 5, max: 3600 }}
              helperText="等待上游返回首包或完整响应的最大时长（默认 180 秒）。流式请求超过 2 秒未返回会自动发送 SSE keepalive 垫着客户端防止网关超时。"
            />
          </CardContent>
        </Card>

        {/* Support Email Card */}
        <Card
          sx={{
            backgroundColor: theme.palette.surfaceContainerLow,
            borderColor: theme.palette.outlineVariant,
          }}
        >
          <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
            <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 2 }}>
              <LifeBuoy size={20} color={theme.palette.primary.main} />
              <Typography variant="h6" sx={{ fontWeight: 600 }}>
                {t('admin.supportEmailConfig', '联系支持配置')}
              </Typography>
            </Stack>
            <TextField
              fullWidth
              label={t('admin.supportEmailLabel', '联系支持邮箱')}
              type="email"
              value={settings.supportEmail || ''}
              onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
              helperText={t('admin.supportEmailHelper', '用于用户在遇到问题时联系支持团队')}
              placeholder={t('admin.supportEmailPlaceholder', 'support@example.com')}
            />
          </CardContent>
        </Card>
      </Stack>
    </Box>
  );
}
