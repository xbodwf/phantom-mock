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

  const isDark = theme.palette.mode === 'dark';

  return (
    <Box
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: isDark ? '#13161b' : theme.palette.surfaceContainerLow,
      }}
    >
      {/* Top + New Conversation */}
      <Box sx={{ px: 1.5, pt: 1.5, pb: 1 }}>
        <Button
          fullWidth
          variant="text"
          startIcon={<Plus size={16} />}
          onClick={onCreateSession}
          sx={{
            justifyContent: 'flex-start',
            px: 1.5,
            py: 0.75,
            color: 'text.primary',
            fontWeight: 500,
            fontSize: '0.825rem',
            '&:hover': { bgcolor: theme.palette.surfaceContainer },
          }}
        >
          {t('chat.newSession', 'New Conversation')}
        </Button>
      </Box>

      {/* Compact Antigravity-style conversation list */}
      <List dense sx={{ flex: 1, overflowY: 'auto', py: 0.5, px: 1 }}>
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
                    borderRadius: 2,
                    px: 1.25,
                    py: 0.65,
                    minHeight: 34,
                    '&.Mui-selected': {
                      bgcolor: theme.palette.surfaceContainerHigh,
                      color: 'text.primary',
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

      {/* Bottom Settings button */}
      {onOpenSettings && (
        <Box sx={{ p: 1, borderTop: `1px solid ${theme.palette.outlineVariant}` }}>
          <Button
            fullWidth
            variant="text"
            startIcon={<Settings size={15} />}
            onClick={onOpenSettings}
            disabled={settingsDisabled}
            sx={{
              justifyContent: 'flex-start',
              px: 1.5,
              py: 0.65,
              color: 'text.secondary',
              fontSize: '0.8rem',
              '&:hover': { bgcolor: theme.palette.surfaceContainer, color: 'text.primary' },
            }}
          >
            {t('chat.settings', 'Settings')}
          </Button>
        </Box>
      )}
    </Box>
  );
}
