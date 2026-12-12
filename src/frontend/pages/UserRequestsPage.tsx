import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Box, Card, CardContent, Chip, useTheme } from '@mui/material';
import { Radio } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useServer } from '../contexts/ServerContext';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { PageHeader } from '../components/ui/PageHeader';
import RequestList from '../components/RequestList';

export function UserRequestsPage() {
  const navigate = useNavigate();
  const theme = useTheme();
  const { user, token } = useAuth();
  const { t } = useTranslation();
  const { connected, connectWebSocket, disconnectWebSocket } = useServer();

  useEffect(() => {
    if (!user || !token) {
      navigate('/login');
      return;
    }

    connectWebSocket();

    return () => {
      disconnectWebSocket();
    };
  }, [user, token, navigate, connectWebSocket, disconnectWebSocket]);

  if (!user) {
    return <LoadingSpinner />;
  }

  return (
    <Box>
      <PageHeader
        title={t('nav.requests')}
        subtitle={t('requests.description')}
        actions={
          <Chip
            icon={<Radio size={14} />}
            label={connected ? t('common.active') : t('common.disabled')}
            color={connected ? 'success' : 'default'}
            variant={connected ? 'filled' : 'outlined'}
            size="small"
          />
        }
      />

      <Card
        sx={{
          backgroundColor: theme.palette.surfaceContainerLow,
          borderColor: theme.palette.outlineVariant,
        }}
      >
        <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
          <RequestList />
        </CardContent>
      </Card>
    </Box>
  );
}
