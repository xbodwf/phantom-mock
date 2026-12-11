import { Box, useTheme, useMediaQuery } from '@mui/material';
import { useLocation } from 'react-router-dom';
import { AdminNavBar } from './AdminNavBar';
import { useSidebar } from '../contexts/SidebarContext';

interface AdminLayoutProps {
  children: React.ReactNode;
}

export function AdminLayout({ children }: AdminLayoutProps) {
  const theme = useTheme();
  const location = useLocation();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const { sidebarCollapsed } = useSidebar();
  const topBarH = sidebarCollapsed && !isMobile ? '56px' : 0;

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', maxWidth: '100vw', overflow: 'hidden', bgcolor: 'background.default' }}>
      <AdminNavBar />
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          width: { xs: '100%', md: '100%' },
          backgroundColor: 'background.default',
          pt: topBarH,
          overflow: 'auto',
          minHeight: '100vh',
          maxWidth: '100%',
        }}
      >
        <Box
          key={location.pathname}
          className="page-root"
          sx={{
            p: { xs: 1.5, sm: 2.5, md: 3.5 },
            maxWidth: 1440,
            mx: 'auto',
            overflowX: 'hidden',
          }}
        >
          {children}
        </Box>
      </Box>
    </Box>
  );
}
