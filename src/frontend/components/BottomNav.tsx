import { useNavigate, useLocation } from 'react-router-dom';
import { BottomNavigation, BottomNavigationAction } from '@mui/material';
import { ShoppingBag, MessageSquare, Key, LayoutDashboard, LogIn } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function BottomNav() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const value = pathname === '/' || pathname.startsWith('/models')
    ? '/models'
    : pathname.startsWith('/chat')
      ? '/chat'
      : pathname.startsWith('/keys')
        ? '/keys'
        : pathname.startsWith('/dashboard')
          ? '/dashboard'
          : pathname.startsWith('/login')
            ? '/login'
            : '/models';

  return (
    <BottomNavigation
      value={value}
      onChange={(_, v) => navigate(v)}
      showLabels
      sx={{
        height: 66,
        bgcolor: 'surfaceContainer',
        borderTop: '1px solid',
        borderColor: 'outlineVariant',
        flexShrink: 0,
        pb: 'env(safe-area-inset-bottom)',
        '& .MuiBottomNavigationAction-root': {
          minWidth: 56,
          color: 'text.secondary',
          '& .MuiBottomNavigationAction-label': {
            fontSize: '0.72rem',
            mt: 0.25,
          },
          '&.Mui-selected': {
            color: 'onSecondaryContainer',
          },
          '&.Mui-selected svg': {
            bgcolor: 'secondaryContainer',
            color: 'onSecondaryContainer',
            px: 1.75,
            py: 0.35,
            borderRadius: 999,
            boxSizing: 'content-box',
          },
        },
      }}
    >
      <BottomNavigationAction label="模型" value="/models" icon={<ShoppingBag size={18} />} />
      <BottomNavigationAction label="对话" value="/chat" icon={<MessageSquare size={18} />} />
      {user ? (
        <BottomNavigationAction label="Keys" value="/keys" icon={<Key size={18} />} />
      ) : null}
      {user ? (
        <BottomNavigationAction label="概览" value="/dashboard" icon={<LayoutDashboard size={18} />} />
      ) : (
        <BottomNavigationAction label="登录" value="/login" icon={<LogIn size={18} />} />
      )}
    </BottomNavigation>
  );
}
