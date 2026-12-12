import { useState } from 'react';
import { alpha } from '@mui/material/styles';
import {
  AppBar,
  Box,
  Toolbar,
  IconButton,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Divider,
  Button,
  Typography,
  useMediaQuery,
  useTheme,
  Stack,
} from '@mui/material';
import {
  Menu as MenuIcon,
  LayoutDashboard,
  Users,
  Cpu,
  Cloud,
  Server,
  KeyRound,
  Bell,
  Database,
  Settings,
  ArrowLeft,
  Shield,
  Terminal,
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeSwitcher } from './ThemeSwitcher';

const SIDEBAR_WIDTH = 240;

interface AdminLayoutProps {
  children: React.ReactNode;
}

export function AdminLayout({ children }: AdminLayoutProps) {
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { label: '仪表板', path: '/console/dashboard', icon: <LayoutDashboard size={18} /> },
    { label: '模型管理', path: '/console/models', icon: <Cpu size={18} /> },
    { label: '提供商管理', path: '/console/providers', icon: <Cloud size={18} /> },
    { label: '节点管理', path: '/console/nodes', icon: <Server size={18} /> },
    { label: '用户管理', path: '/console/users', icon: <Users size={18} /> },
    { label: '兑换码', path: '/console/redeem-codes', icon: <KeyRound size={18} /> },
    { label: '系统通知', path: '/console/notifications', icon: <Bell size={18} /> },
    { label: '备份恢复', path: '/console/backup', icon: <Database size={18} /> },
    { label: '日志与报错', path: '/console/logs', icon: <Terminal size={18} /> },
    { label: '系统设置', path: '/console/settings', icon: <Settings size={18} /> },
  ];

  const go = (path: string) => {
    navigate(path);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', py: 1.5 }}>
      <Typography
        variant="caption"
        color="text.disabled"
        sx={{ px: 2.5, py: 0.75, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}
      >
        管理控制台
      </Typography>
      <List dense disablePadding sx={{ px: 1 }}>
        {navItems.map((item) => {
          const selected = location.pathname === item.path || location.pathname.startsWith(`${item.path}/`);
          return (
            <ListItem key={item.path} disablePadding>
              <ListItemButton selected={selected} onClick={() => go(item.path)}>
                <ListItemIcon sx={{ minWidth: 32, color: 'inherit' }}>{item.icon}</ListItemIcon>
                <ListItemText primary={item.label} />
              </ListItemButton>
            </ListItem>
          );
        })}
      </List>
      <Box sx={{ flex: 1 }} />
      <Divider sx={{ mx: 2, mb: 1.25 }} />
      <Box sx={{ px: 1.5 }}>
        <Button
          fullWidth
          size="small"
          variant="outlined"
          startIcon={<ArrowLeft size={15} />}
          onClick={() => go('/models')}
        >
          返回模型广场
        </Button>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100dvh', overflow: 'hidden', bgcolor: 'background.default' }}>
      <AppBar position="sticky">
        <Toolbar sx={{ minHeight: 64, gap: 1 }}>
          {!isDesktop && (
            <IconButton edge="start" onClick={() => setMobileOpen(true)} aria-label="menu">
              <MenuIcon size={20} />
            </IconButton>
          )}
          <Box
            onClick={() => go('/console/dashboard')}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              cursor: 'pointer',
              px: 1,
              py: 0.5,
              borderRadius: 2,
              '&:hover': { bgcolor: alpha(theme.palette.text.primary, 0.05) },
            }}
          >
            <Box
              sx={{
                width: 32,
                height: 32,
                borderRadius: 2,
                bgcolor: 'primaryContainer',
                color: 'onPrimaryContainer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Shield size={18} />
            </Box>
            <Typography variant="subtitle1" fontWeight={800}>
              Console
            </Typography>
          </Box>
          <Box sx={{ flex: 1 }} />
          <Stack direction="row" spacing={0.5} alignItems="center">
            <LanguageSwitcher />
            <ThemeSwitcher />
            <Button size="small" variant="text" onClick={() => go('/models')} sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>
              用户端
            </Button>
          </Stack>
        </Toolbar>
      </AppBar>

      <Box sx={{ display: 'flex', flex: 1, minHeight: 0 }}>
        {isDesktop && (
          <Box
            component="aside"
            sx={{
              width: SIDEBAR_WIDTH,
              flexShrink: 0,
              bgcolor: 'surfaceContainerLow',
              borderRight: '1px solid',
              borderColor: 'outlineVariant',
              overflowY: 'auto',
            }}
          >
            {sidebarContent}
          </Box>
        )}

        <Drawer
          anchor="left"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          PaperProps={{ sx: { width: SIDEBAR_WIDTH, bgcolor: 'surfaceContainerLow', borderRadius: 0 } }}
        >
          {sidebarContent}
        </Drawer>

        <Box
          component="main"
          sx={{
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            overflowY: 'auto',
            px: { xs: 1.5, sm: 3, md: 4 },
            py: { xs: 2, md: 3 },
          }}
        >
          <Box
            key={location.pathname}
            className="page-root"
            sx={{ maxWidth: 1400, mx: 'auto', width: '100%' }}
          >
            {children}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
