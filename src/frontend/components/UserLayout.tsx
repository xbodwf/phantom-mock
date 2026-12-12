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
  ListItemText,
  ListItemIcon,
  Divider,
  Button,
  Typography,
  useMediaQuery,
  useTheme,
  Avatar,
  Menu,
  MenuItem,
  Stack,
} from '@mui/material';
import {
  Menu as MenuIcon,
  LogOut,
  Settings as SettingsIcon,
  BookOpen,
  LayoutDashboard,
  Key,
  CreditCard,
  Activity,
  BarChart3,
  FileText,
  ShoppingBag,
  Zap,
  MessageSquare,
  Shield,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeSwitcher } from './ThemeSwitcher';
import { BottomNav } from './BottomNav';

const SIDEBAR_WIDTH = 240;

interface UserLayoutProps {
  children: React.ReactNode;
}

export function UserLayout({ children }: UserLayoutProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [userMenuAnchor, setUserMenuAnchor] = useState<HTMLElement | null>(null);

  const isAdmin = user?.role === 'admin';
  const isChatRoute = location.pathname === '/chat' || location.pathname.startsWith('/chat/session/');

  const isActive = (path: string, matcher?: (p: string) => boolean) =>
    matcher ? matcher(location.pathname) : location.pathname === path || location.pathname.startsWith(`${path}/`);

  const publicItems = [
    { label: t('nav.modelMarketplace', '模型广场'), path: '/models', icon: <ShoppingBag size={18} /> },
    { label: t('common.docs', '接入文档'), path: '/docs', icon: <BookOpen size={18} /> },
  ];

  const workspaceItems = user
    ? [
        { label: t('userNav.dashboard', '概览'), path: '/dashboard', icon: <LayoutDashboard size={18} /> },
        {
          label: t('userNav.chat', '在线对话'),
          path: '/chat',
          icon: <MessageSquare size={18} />,
          matcher: (p: string) => p === '/chat' || p.startsWith('/chat/session/'),
        },
        { label: t('userNav.apiKeys', 'API Keys'), path: '/keys', icon: <Key size={18} /> },
        { label: t('userNav.requests', '请求日志'), path: '/requests', icon: <Activity size={18} /> },
        { label: t('userNav.usage', '用量统计'), path: '/usage', icon: <BarChart3 size={18} /> },
        { label: t('userNav.billing', '账单充值'), path: '/billing', icon: <CreditCard size={18} /> },
        { label: t('userNav.invitation', '邀请返利'), path: '/invitation', icon: <FileText size={18} /> },
      ]
    : [];

  const accountItems = user
    ? [
        { label: t('userNav.actions', 'Actions'), path: '/actions', icon: <Zap size={18} /> },
        { label: t('userNav.profile', '个人设置'), path: '/profile', icon: <SettingsIcon size={18} /> },
      ]
    : [];

  const go = (path: string) => {
    navigate(path);
    setMobileDrawerOpen(false);
    setUserMenuAnchor(null);
  };

  const sidebarContent = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', py: 1.5 }}>
      <List dense disablePadding sx={{ px: 1 }}>
        {publicItems.map((item) => (
          <ListItem key={item.path} disablePadding>
            <ListItemButton selected={isActive(item.path)} onClick={() => go(item.path)}>
              <ListItemIcon sx={{ minWidth: 32, color: 'inherit' }}>{item.icon}</ListItemIcon>
              <ListItemText primary={item.label} />
            </ListItemButton>
          </ListItem>
        ))}
      </List>

      {workspaceItems.length > 0 && (
        <>
          <Divider sx={{ mx: 2, my: 1 }} />
          <Typography
            variant="caption"
            color="text.disabled"
            sx={{ px: 2.5, py: 0.5, textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}
          >
            工作台
          </Typography>
          <List dense disablePadding sx={{ px: 1 }}>
            {workspaceItems.map((item) => (
              <ListItem key={item.path} disablePadding>
                <ListItemButton
                  selected={isActive(item.path, item.matcher)}
                  onClick={() => go(item.path)}
                >
                  <ListItemIcon sx={{ minWidth: 32, color: 'inherit' }}>{item.icon}</ListItemIcon>
                  <ListItemText primary={item.label} />
                </ListItemButton>
              </ListItem>
            ))}
          </List>
        </>
      )}

      {accountItems.length > 0 && (
        <>
          <Divider sx={{ mx: 2, my: 1 }} />
          <List dense disablePadding sx={{ px: 1 }}>
            {accountItems.map((item) => (
              <ListItem key={item.path} disablePadding>
                <ListItemButton selected={isActive(item.path)} onClick={() => go(item.path)}>
                  <ListItemIcon sx={{ minWidth: 32, color: 'inherit' }}>{item.icon}</ListItemIcon>
                  <ListItemText primary={item.label} />
                </ListItemButton>
              </ListItem>
            ))}
          </List>
        </>
      )}

      <Box sx={{ flex: 1 }} />

      {isAdmin && (
        <Box sx={{ px: 1.5, mb: 1 }}>
          <Button
            fullWidth
            size="small"
            variant="outlined"
            startIcon={<Shield size={15} />}
            onClick={() => go('/console/dashboard')}
          >
            管理控制台
          </Button>
        </Box>
      )}

      {user && (
        <>
          <Divider sx={{ mx: 2, mb: 1 }} />
          <Box
            onClick={() => go('/profile')}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.25,
              px: 1.5,
              py: 0.75,
              mx: 1,
              borderRadius: 2,
              cursor: 'pointer',
              '&:hover': { bgcolor: alpha(theme.palette.text.primary, 0.05) },
            }}
          >
            <Avatar
              sx={{
                width: 28,
                height: 28,
                fontSize: '0.78rem',
                fontWeight: 700,
                bgcolor: 'primaryContainer',
                color: 'onPrimaryContainer',
              }}
            >
              {user.username?.charAt(0)?.toUpperCase() || 'U'}
            </Avatar>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography variant="caption" fontWeight={700} noWrap display="block" sx={{ lineHeight: 1.25 }}>
                {user.username}
              </Typography>
              <Typography variant="caption" color="text.secondary" noWrap display="block" sx={{ fontSize: '0.7rem' }}>
                余额 ${(user.balance ?? 0).toFixed(4)}
              </Typography>
            </Box>
          </Box>
        </>
      )}
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100dvh', overflow: 'hidden', bgcolor: 'background.default' }}>
      <AppBar position="sticky">
        <Toolbar sx={{ minHeight: 56, gap: 1 }}>
          {!isDesktop && (
            <IconButton edge="start" onClick={() => setMobileDrawerOpen(true)} aria-label="menu">
              <MenuIcon size={20} />
            </IconButton>
          )}

          <Box
            onClick={() => go('/models')}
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
                width: 28,
                height: 28,
                borderRadius: 1.5,
                bgcolor: 'primary.main',
                color: 'primary.contrastText',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Sparkles size={16} />
            </Box>
            <Typography variant="subtitle1" fontWeight={800} sx={{ letterSpacing: '-0.02em' }}>
              Phantom Mock
            </Typography>
          </Box>

          {/* Modrift-style top navigation links */}
          {isDesktop && (
            <Stack direction="row" spacing={0.5} sx={{ ml: 2, height: 56, alignItems: 'stretch' }}>
              {[
                { label: '模型广场', path: '/models', active: isActive('/models') || location.pathname === '/' },
                { label: '在线对话', path: '/chat', active: isActive('/chat') },
                { label: '控制台', path: '/dashboard', active: isActive('/dashboard') || isActive('/keys') || isActive('/usage') || isActive('/billing') },
                { label: 'API 文档', path: '/docs', active: isActive('/docs') },
              ].map((item) => (
                <Box
                  key={item.path}
                  onClick={() => go(item.path)}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    px: 1.5,
                    cursor: 'pointer',
                    fontSize: '0.84rem',
                    fontWeight: item.active ? 600 : 500,
                    color: item.active ? 'text.primary' : 'text.secondary',
                    borderBottom: item.active ? `2px solid ${theme.palette.primary.main}` : '2px solid transparent',
                    transition: 'color 0.15s, border-color 0.15s',
                    '&:hover': { color: 'text.primary' },
                  }}
                >
                  {item.label}
                </Box>
              ))}
            </Stack>
          )}

          <Box sx={{ flex: 1 }} />

          <Stack direction="row" alignItems="center" spacing={0.5}>
            <LanguageSwitcher />
            <ThemeSwitcher />

            {user ? (
              <>
                <Button
                  size="small"
                  onClick={(e) => setUserMenuAnchor(e.currentTarget)}
                  endIcon={<ChevronDown size={14} />}
                  sx={{ px: 1, minWidth: 0, color: 'text.primary' }}
                >
                  <Avatar
                    sx={{
                      width: 28,
                      height: 28,
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      bgcolor: 'primaryContainer',
                      color: 'onPrimaryContainer',
                      mr: { xs: 0, sm: 0.75 },
                    }}
                  >
                    {user.username?.charAt(0)?.toUpperCase() || 'U'}
                  </Avatar>
                  <Typography variant="body2" fontWeight={600} sx={{ display: { xs: 'none', sm: 'block' } }}>
                    {user.username}
                  </Typography>
                </Button>
                <Menu
                  anchorEl={userMenuAnchor}
                  open={Boolean(userMenuAnchor)}
                  onClose={() => setUserMenuAnchor(null)}
                >
                  <MenuItem onClick={() => go('/dashboard')}>
                    <ListItemIcon><LayoutDashboard size={16} /></ListItemIcon>
                    概览仪表板
                  </MenuItem>
                  <MenuItem onClick={() => go('/profile')}>
                    <ListItemIcon><SettingsIcon size={16} /></ListItemIcon>
                    个人设置
                  </MenuItem>
                  {isAdmin && (
                    <MenuItem onClick={() => go('/console/dashboard')}>
                      <ListItemIcon><Shield size={16} /></ListItemIcon>
                      管理控制台
                    </MenuItem>
                  )}
                  <Divider />
                  <MenuItem
                    onClick={() => {
                      logout();
                      setUserMenuAnchor(null);
                      navigate('/models');
                    }}
                    sx={{ color: 'error.main' }}
                  >
                    <ListItemIcon sx={{ color: 'error.main' }}><LogOut size={16} /></ListItemIcon>
                    {t('common.logout', '退出登录')}
                  </MenuItem>
                </Menu>
              </>
            ) : (
              <Stack direction="row" spacing={1} sx={{ ml: 0.5 }}>
                <Button size="small" variant="text" onClick={() => go('/register')} sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>
                  {t('common.register', '注册')}
                </Button>
                <Button size="small" variant="contained" onClick={() => go('/login')}>
                  {t('common.login', '登录')}
                </Button>
              </Stack>
            )}
          </Stack>
        </Toolbar>
      </AppBar>

      <Box sx={{ display: 'flex', flex: 1, minHeight: 0 }}>
        {isDesktop && !isChatRoute && !isActive('/models') && location.pathname !== '/' && (
          <Box
            component="aside"
            sx={{
              width: SIDEBAR_WIDTH,
              flexShrink: 0,
              bgcolor: 'surfaceContainerLow',
              borderRight: '1px solid',
              borderColor: 'outlineVariant',
              overflowY: 'auto',
              overflowX: 'hidden',
            }}
          >
            {sidebarContent}
          </Box>
        )}

        <Drawer
          anchor="left"
          open={mobileDrawerOpen}
          onClose={() => setMobileDrawerOpen(false)}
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
            overflowY: isChatRoute ? 'hidden' : 'auto',
            display: 'flex',
            flexDirection: 'column',
            px: isChatRoute ? 0 : { xs: 1.5, sm: 3, md: 4 },
            py: isChatRoute ? 0 : { xs: 2, md: 3 },
          }}
        >
          <Box
            key={location.pathname}
            className="page-root"
            sx={{
              display: 'flex',
              flexDirection: 'column',
              flex: 1,
              minHeight: 0,
              width: '100%',
              maxWidth: isChatRoute ? '100%' : 1400,
              mx: 'auto',
            }}
          >
            {children}
          </Box>
        </Box>
      </Box>

      {!isDesktop && !isChatRoute && <BottomNav />}
    </Box>
  );
}
