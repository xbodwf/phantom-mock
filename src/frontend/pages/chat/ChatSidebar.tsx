import { useTranslation } from 'react-i18next';
import {
  Box,
  List,
  ListItem,
  ListItemButton,
  IconButton,
  Button,
  Typography,
  useTheme,
} from '@mui/material';
import { Plus, MoreVertical, Trash2, Globe2, Settings } from 'lucide-react';
import type { ChatSession } from './types';

function formatRelativeTime(ts?: number): string {
  if (!ts) return '';
  const diffSec = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  return `${day}d`;
}

interface ChatSidebarProps {
  sessions: ChatSession[];
  currentSessionId: string | null;
  onSelectSession: (id: string) => void;
  onCreateSession: () => void;
  onDeleteSession: (id: string) => void;
  onOpenMenu: (sessionId: string, anchor: HTMLElement) => void;
  onOpenSettings?: () => void;
  settingsDisabled?: boolean;
}

export function ChatSidebar({
  sessions,
  currentSessionId,
  onSelectSession,
  onCreateSession,
  onDeleteSession,
  onOpenMenu,
  onOpenSettings,
  settingsDisabled,
}: ChatSidebarProps) {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <Box
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: theme.palette.surfaceContainerLow,
      }}
    >
      {/* MD3 Extended FAB: New Conversation */}
      <Box sx={{ px: 2, pt: 2, pb: 1.5 }}>
        <Button
          fullWidth
          variant="contained"
          startIcon={<Plus size={18} />}
          onClick={onCreateSession}
          sx={{
            height: 48,
            borderRadius: 4,
            fontWeight: 600,
            fontSize: '0.875rem',
            justifyContent: 'center',
            boxShadow: 'none',
            bgcolor: theme.palette.primaryContainer,
            color: theme.palette.onPrimaryContainer,
            '&:hover': {
              bgcolor: theme.palette.primaryContainer,
              filter: 'brightness(0.96)',
              boxShadow: 1,
            },
          }}
        >
          {t('chat.newSession', '新对话')}
        </Button>
      </Box>

      {/* MD3 Navigation Drawer Section Label */}
      <Typography
        variant="overline"
        sx={{
          px: 2.5,
          pt: 0.5,
          pb: 0.5,
          fontSize: '0.6875rem',
          fontWeight: 600,
          letterSpacing: '0.08em',
          color: 'text.secondary',
        }}
      >
        {t('chat.history', '对话历史')}
      </Typography>

      {/* MD3 Navigation Drawer Pill List */}
      <List dense sx={{ flex: 1, overflowY: 'auto', py: 0.5, px: 1.5 }}>
        {sessions.length === 0 ? (
          <Typography variant="caption" color="text.disabled" sx={{ display: 'block', px: 1.5, py: 2 }}>
            {t('chat.noSessions', '暂无对话记录')}
          </Typography>
        ) : (
          sessions.map((session) => {
            const isSelected = currentSessionId === session.id;
            return (
              <ListItem
                key={session.id}
                disablePadding
                sx={{
                  mb: 0.25,
                  '& .session-actions': { opacity: 0, transition: 'opacity 0.15s' },
                  '&:hover .session-actions': { opacity: 1 },
                  '&:hover .session-time': { display: 'none' },
                }}
              >
                <ListItemButton
                  selected={isSelected}
                  onClick={() => onSelectSession(session.id)}
                  sx={{
                    borderRadius: 999,
                    px: 2,
                    py: 0.85,
                    minHeight: 44,
                    '&:hover': {
                      bgcolor: isSelected ? theme.palette.secondaryContainer : theme.palette.surfaceContainer,
                    },
                    '&.Mui-selected': {
                      bgcolor: theme.palette.secondaryContainer,
                      color: theme.palette.onSecondaryContainer,
                    },
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flex: 1, minWidth: 0 }}>
                    {session.isPublic && <Globe2 size={12} style={{ flexShrink: 0, opacity: 0.65 }} />}
                    <Typography
                      variant="body2"
                      noWrap
                      sx={{
                        fontSize: '0.8rem',
                        fontWeight: isSelected ? 600 : 400,
                        flex: 1,
                      }}
                    >
                      {session.title}
                    </Typography>
                    <Typography
                      className="session-time"
                      variant="caption"
                      sx={{ fontSize: '0.7rem', color: 'text.disabled', flexShrink: 0, ml: 0.5 }}
                    >
                      {formatRelativeTime(session.updatedAt || session.createdAt)}
                    </Typography>
                    <Box className="session-actions" sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                      <IconButton
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenMenu(session.id, e.currentTarget);
                        }}
                        sx={{ p: 0.25 }}
                      >
                        <MoreVertical size={13} />
                      </IconButton>
                      <IconButton
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (confirm(t('chat.confirmDelete', '确定要删除这个对话吗？'))) {
                            onDeleteSession(session.id);
                          }
                        }}
                        sx={{ p: 0.25, color: 'error.main' }}
                      >
                        <Trash2 size={13} />
                      </IconButton>
                    </Box>
                  </Box>
                </ListItemButton>
              </ListItem>
            );
          })
        )}
      </List>

      {/* Bottom MD3 Settings Item */}
      {onOpenSettings && (
        <Box sx={{ p: 1.5, borderTop: `1px solid ${theme.palette.outlineVariant}` }}>
          <Button
            fullWidth
            variant="text"
            startIcon={<Settings size={16} />}
            onClick={onOpenSettings}
            disabled={settingsDisabled}
            sx={{
              justifyContent: 'flex-start',
              borderRadius: 999,
              px: 2,
              height: 42,
              color: 'text.secondary',
              fontSize: '0.84rem',
              fontWeight: 500,
              '&:hover': { bgcolor: theme.palette.surfaceContainer, color: 'text.primary' },
            }}
          >
            {t('chat.settings', '对话设置')}
          </Button>
        </Box>
      )}
    </Box>
  );
}
