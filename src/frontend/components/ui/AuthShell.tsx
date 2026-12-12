import { Box, Typography, Stack } from '@mui/material';
import { Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { LanguageSwitcher } from '../LanguageSwitcher';
import { ThemeSwitcher } from '../ThemeSwitcher';
import type { ReactNode } from 'react';

interface AuthShellProps {
  title?: string;
  subtitle?: string;
  children: ReactNode;
}

/**
 * Centered Material You auth shell matching Modrift AuthLayout.
 */
export function AuthShell({
  title = 'Phantom Mock',
  subtitle = 'Unified Multi-Protocol AI Gateway',
  children,
}: AuthShellProps) {
  const navigate = useNavigate();

  return (
    <Box
      sx={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        px: 2,
        py: 4,
        bgcolor: 'surfaceContainerLow',
        position: 'relative',
      }}
    >
      <Stack direction="row" spacing={0.5} sx={{ position: 'absolute', top: 16, right: 16 }}>
        <LanguageSwitcher />
        <ThemeSwitcher />
      </Stack>

      <Box
        onClick={() => navigate('/models')}
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          mb: 1,
          cursor: 'pointer',
        }}
      >
        <Box
          sx={{
            width: 42,
            height: 42,
            borderRadius: 3,
            bgcolor: 'primaryContainer',
            color: 'onPrimaryContainer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Sparkles size={22} />
        </Box>
        <Typography variant="h4" sx={{ fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1 }}>
          {title}
        </Typography>
      </Box>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        {subtitle}
      </Typography>

      <Box className="page-root" sx={{ width: '100%', maxWidth: 440 }}>
        {children}
      </Box>
    </Box>
  );
}
