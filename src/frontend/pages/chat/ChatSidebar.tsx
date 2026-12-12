import { useTranslation } from 'react-i18next';
import {
  Box,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  IconButton,
  Button,
  Typography,
  useTheme,
} from '@mui/material';
import { Plus, MoreVertical, Trash2, Globe2, MessageSquare } from 'lucide-react';
import type { ChatSession } from './types';

interface ChatSidebarProps {
  sessions: ChatSession[];
  currentSessionId: string | null;
  onSelectSession: (id: string) => void;
  onCreateSession: () => void;
  onDeleteSession: (id: string) => void;
  onOpenMenu: (sessionId: string, anchor: HTMLElement) => void;
}

export function ChatSidebar({
  sessions,
  currentSessionId,
  onSelectSession,
  onCreateSession,
  onDeleteSession,
  onOpenMenu,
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
      <Box
        sx={{
          p: 2,
          borderBottom: `1px solid ${theme.palette.outlineVariant}`,
        }}
      >
        <Button
          fullWidth
          variant="contained"
          startIcon={<Plus size={18} />}
          onClick={onCreateSession}
        >
          {t('chat.newSession', '新对话')}
        </Button>
      </Box>

      <List sx={{ flex: 1, overflowY: 'auto', py: 1.5, px: 1 }}>
        {sessions.length === 0 ? (
          <Box sx={{ textAlign: 'center', py: 6, px: 2, color: 'text.secondary' }}>
            <MessageSquare size={28} style={{ opacity: 0.4, marginBottom: 8 }} />
            <Typography variant="body2">{t('chat.noSessions', '暂无对话记录')}</Typography>
          </Box>
        ) : (
          sessions.map((session) => {
            const isSelected = currentSessionId === session.id;
            return (
              <ListItem
                key={session.id}
                disablePadding
                sx={{ mb: 0.5 }}
                secondaryAction={
                  <Box sx={{ display: 'flex', gap: 0.25 }}>
                    <IconButton
                      edge="end"
                      size="small"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenMenu(session.id, e.currentTarget);
                      }}
                      sx={{ opacity: 0.65 }}
                    >
                      <MoreVertical size={15} />
                    </IconButton>
                    <IconButton
                      edge="end"
                      size="small"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(t('chat.confirmDelete', '确定要删除这个对话吗？'))) {
                          onDeleteSession(session.id);
                        }
                      }}
                      sx={{ opacity: 0.65, color: 'error.main' }}
                    >
                      <Trash2 size={15} />
                    </IconButton>
                  </Box>
                }
              >
                <ListItemButton
                  selected={isSelected}
                  onClick={() => onSelectSession(session.id)}
                  sx={{
                    borderRadius: 3,
                    pr: 7.5,
                    '&.Mui-selected': {
                      bgcolor: theme.palette.secondaryContainer,
                      color: theme.palette.onSecondaryContainer,
                    },
                  }}
                >
                  <ListItemText
                    primary={
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
                        {session.isPublic && <Globe2 size={13} style={{ flexShrink: 0, opacity: 0.7 }} />}
                        <Typography variant="body2" noWrap fontWeight={isSelected ? 600 : 500}>
                          {session.title}
                        </Typography>
                      </Box>
                    }
                    secondary={`${session.messages.length} 条消息`}
                    secondaryTypographyProps={{
                      noWrap: true,
                      fontSize: '0.72rem',
                    }}
                  />
                </ListItemButton>
              </ListItem>
            );
          })
        )}
      </List>
    </Box>
  );
}
