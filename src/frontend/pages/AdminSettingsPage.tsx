import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Container,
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
} from '@mui/material';
import { useAuth } from '../contexts/AuthContext';
import { LoadingSpinner } from '../components/LoadingSpinner';
import axios from 'axios';

interface EmailSettings {
  emailVerificationEnabled: boolean;
  resend?: {
    apiKey: string;
    from: string;
    brandName: string;
  };
  supportEmail?: string;
}

export function AdminSettingsPage() {
  const navigate = useNavigate();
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
      await axios.put(
        '/api/settings',
        settings,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setSuccess(t('admin.settingsSaved'));
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" sx={{ fontWeight: 600, mb: 1 }}>
          {t('admin.loginSettings')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('admin.loginSettingsDesc')}
        </Typography>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {success && (
        <Alert severity="success" sx={{ mb: 3 }} onClose={() => setSuccess('')}>
          {success}
        </Alert>
      )}

      <Card>
        <CardContent>
          <Stack spacing={3}>
            {/* 邮箱验证开关 */}
            <Box>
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
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                {t('admin.emailVerificationHelper')}
              </Typography>
            </Box>

            <Divider />

            {/* Resend 邮件配置 */}
            <Box>
              <Typography variant="h6" sx={{ mb: 2 }}>
                Resend 邮件服务配置
              </Typography>
              <Alert severity="info" sx={{ mb: 2 }}>
                使用 Resend 发送注册验证码与系统邮件。API Key 与发件地址也可通过服务端环境变量 RESEND_API_KEY / EMAIL_FROM 配置。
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
                  helperText="需为在 Resend 控制台验证通过的域名邮箱"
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

                <Stack direction="row" spacing={1.5} alignItems="center">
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
                    disabled={testingEmail || !testEmailTo.trim()}
                    onClick={async () => {
                      setTestingEmail(true);
                      setError('');
                      setSuccess('');
                      try {
                        await axios.post(
                          '/api/settings/test-email',
                          { to: testEmailTo.trim() },
                          { headers: { Authorization: `Bearer ${token}` } },
                        );
                        setSuccess('测试邮件已发送，请查收！');
                      } catch (err: any) {
                        setError(err.response?.data?.error || '测试邮件发送失败');
                      } finally {
                        setTestingEmail(false);
                      }
                    }}
                  >
                    {testingEmail ? '发送中...' : '发送测试邮件'}
                  </Button>
                </Stack>
              </Stack>
            </Box>

            <Divider />

            {/* 联系支持配置 */}
            <Box>
              <Typography variant="h6" sx={{ mb: 2 }}>
                {t('admin.supportEmailConfig', '联系支持配置')}
              </Typography>
              <TextField
                fullWidth
                label={t('admin.supportEmailLabel', '联系支持邮箱')}
                type="email"
                value={settings.supportEmail || ''}
                onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
                helperText={t('admin.supportEmailHelper', '用于用户在遇到问题时联系支持团队')}
                placeholder={t('admin.supportEmailPlaceholder', 'support@example.com')}
              />
            </Box>

            <Divider />

            {/* 模板说明 */}
            <Box>
              <Typography variant="h6" sx={{ mb: 1 }}>
                {t('admin.templateInstructions')}
              </Typography>
              
              <Alert severity="warning" sx={{ mb: 2 }}>
                <Typography variant="body2">
                  {t('admin.templateImportant')}
                </Typography>
              </Alert>

              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                {t('admin.templateVariables')}
              </Typography>
              <Box
                component="pre"
                sx={{
                  p: 2,
                  bgcolor: 'background.default',
                  borderRadius: 1,
                  fontSize: '0.875rem',
                  overflow: 'auto',
                }}
              >
                {`{{to_email}} - 收件人邮箱（必须在EmailJS模板的"To Email"字段中使用此变量）
{{to_name}} - 收件人名称
{{verification_code}} - 验证码`}
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                {t('admin.templateExample')}
              </Typography>
              <Box
                component="pre"
                sx={{
                  p: 2,
                  bgcolor: 'background.default',
                  borderRadius: 1,
                  fontSize: '0.875rem',
                  overflow: 'auto',
                }}
              >
                {`您好 {{to_name}}，

您的验证码是：{{verification_code}}

验证码有效期为 5 分钟，请尽快完成验证。

如果这不是您的操作，请忽略此邮件。`}
              </Box>
            </Box>
          </Stack>
        </CardContent>
      </Card>

      <Box sx={{ mt: 3, display: 'flex', justifyContent: 'flex-end', gap: 2 }}>
        <Button variant="outlined" onClick={() => navigate('/console/dashboard')}>
          {t('admin.back')}
        </Button>
        <Button variant="contained" onClick={handleSave} disabled={saving}>
          {saving ? t('admin.saving') : t('admin.saveSettings')}
        </Button>
      </Box>
    </Container>
  );
}
