import { useRef } from 'react';
import {
  Box,
  TextField,
  IconButton,
  Button,
  Chip,
  Stack,
  Tooltip,
  Typography,
  CircularProgress,
  useTheme,
} from '@mui/material';
import {
  Send,
  Paperclip,
  X,
  Square,
  Settings,
  Brain,
  Zap,
  Wrench,
  ChevronDown,
  Plus,
} from 'lucide-react';
import type { UploadedFile } from './types';

interface ChatComposerProps {
  input: string;
  onInputChange: (val: string) => void;
  files: UploadedFile[];
  onChooseFiles: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveFile: (id: string) => void;
  onSend: () => void;
  onAddToQueue: () => void;
  onPause: () => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
  onPaste: (e: React.ClipboardEvent) => void;
  loading: boolean;
  isReadOnly: boolean;
  queueLength: number;
  currentModelName: string;
  onOpenModelMenu: (anchor: HTMLElement) => void;
  stream: boolean;
  onToggleStream: () => void;
  thinking: boolean;
  onToggleThinking: () => void;
  enableBuiltinTools: boolean;
  onToggleBuiltinTools: () => void;
  onOpenSettings: () => void;
}

export function ChatComposer({
  input,
  onInputChange,
  files,
  onChooseFiles,
  onRemoveFile,
  onSend,
  onAddToQueue,
  onPause,
  onKeyDown,
  onPaste,
  loading,
  isReadOnly,
  queueLength,
  currentModelName,
  onOpenModelMenu,
  stream,
  onToggleStream,
  thinking,
  onToggleThinking,
  enableBuiltinTools,
  onToggleBuiltinTools,
  onOpenSettings,
}: ChatComposerProps) {
  const theme = useTheme();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canSend = (input.trim().length > 0 || files.length > 0) && !isReadOnly;

  return (
    <Box
      sx={{
        px: { xs: 1.5, sm: 3 },
        pb: { xs: 1.5, sm: 2.5 },
        pt: 1,
        maxWidth: 920,
        width: '100%',
        mx: 'auto',
      }}
    >
      {/* Attached files preview */}
      {files.length > 0 && (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
          {files.map((file) => (
            <Chip
              key={file.id}
              size="small"
              icon={file.loading ? <CircularProgress size={12} /> : <Paperclip size={13} />}
              label={
                file.loading
                  ? `${file.name} (${file.progress || 0}%)`
                  : file.name
              }
              onDelete={() => onRemoveFile(file.id)}
              deleteIcon={<X size={14} />}
              sx={{
                bgcolor: theme.palette.surfaceContainerHigh,
                border: `1px solid ${theme.palette.outlineVariant}`,
              }}
            />
          ))}
        </Stack>
      )}

      {/* Main MD3 Composer Container */}
      <Box
        sx={{
          borderRadius: 4,
          bgcolor: theme.palette.surfaceContainerHigh,
          border: `1px solid ${theme.palette.outlineVariant}`,
          p: 1.25,
          transition: 'border-color 0.2s, box-shadow 0.2s',
          '&:focus-within': {
            borderColor: theme.palette.primary.main,
          },
        }}
      >
        <TextField
          fullWidth
          multiline
          maxRows={8}
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          disabled={isReadOnly}
          placeholder={
            isReadOnly
              ? '此公开会话为只读模式'
              : '输入消息… (Enter 发送，Shift + Enter 换行，支持粘贴图片)'
          }
          variant="standard"
          InputProps={{
            disableUnderline: true,
            sx: {
              px: 1,
              py: 0.5,
              fontSize: '0.95rem',
              lineHeight: 1.55,
            },
          }}
        />

        {/* Toolbar row */}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 1,
            mt: 1,
            pt: 0.75,
            borderTop: `1px solid ${theme.palette.outlineVariant}`,
          }}
        >
          {/* Left: Model & Quick Controls */}
          <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              hidden
              onChange={onChooseFiles}
            />
            <Tooltip title="上传图片或代码文件">
              <span>
                <IconButton
                  size="small"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isReadOnly}
                >
                  <Paperclip size={17} />
                </IconButton>
              </span>
            </Tooltip>

            <Button
              size="small"
              variant="outlined"
              endIcon={<ChevronDown size={14} />}
              onClick={(e) => onOpenModelMenu(e.currentTarget)}
              disabled={isReadOnly}
              sx={{
                py: 0.35,
                px: 1.25,
                fontSize: '0.78rem',
                maxWidth: { xs: 140, sm: 220 },
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              <Typography variant="caption" noWrap sx={{ fontWeight: 600 }}>
                {currentModelName || '选择模型'}
              </Typography>
            </Button>

            <Tooltip title="流式输出">
              <Chip
                size="small"
                icon={<Zap size={13} />}
                label="流式"
                onClick={onToggleStream}
                disabled={isReadOnly}
                color={stream ? 'primary' : 'default'}
                variant={stream ? 'filled' : 'outlined'}
                sx={{ height: 26, fontSize: '0.73rem', cursor: 'pointer' }}
              />
            </Tooltip>

            <Tooltip title="深度思考">
              <Chip
                size="small"
                icon={<Brain size={13} />}
                label="思考"
                onClick={onToggleThinking}
                disabled={isReadOnly}
                color={thinking ? 'primary' : 'default'}
                variant={thinking ? 'filled' : 'outlined'}
                sx={{ height: 26, fontSize: '0.73rem', cursor: 'pointer' }}
              />
            </Tooltip>

            <Tooltip title="内置工作区工具">
              <Chip
                size="small"
                icon={<Wrench size={13} />}
                label="工具"
                onClick={onToggleBuiltinTools}
                disabled={isReadOnly}
                color={enableBuiltinTools ? 'primary' : 'default'}
                variant={enableBuiltinTools ? 'filled' : 'outlined'}
                sx={{ height: 26, fontSize: '0.73rem', cursor: 'pointer' }}
              />
            </Tooltip>

            <Tooltip title="对话参数与系统提示词">
              <span>
                <IconButton size="small" onClick={onOpenSettings} disabled={isReadOnly}>
                  <Settings size={16} />
                </IconButton>
              </span>
            </Tooltip>
          </Stack>

          {/* Right: Queue & Send/Stop */}
          <Stack direction="row" spacing={1} alignItems="center">
            {queueLength > 0 && (
              <Chip
                size="small"
                color="info"
                label={`队列: ${queueLength}`}
                sx={{ height: 26, fontSize: '0.73rem' }}
              />
            )}

            {loading ? (
              <>
                {canSend && (
                  <Tooltip title="加入发送队列">
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<Plus size={14} />}
                      onClick={onAddToQueue}
                    >
                      排队
                    </Button>
                  </Tooltip>
                )}
                <Button
                  size="small"
                  variant="contained"
                  color="error"
                  startIcon={<Square size={14} />}
                  onClick={onPause}
                >
                  停止
                </Button>
              </>
            ) : (
              <Button
                size="small"
                variant="contained"
                endIcon={<Send size={15} />}
                onClick={onSend}
                disabled={!canSend}
              >
                发送
              </Button>
            )}
          </Stack>
        </Box>
      </Box>
    </Box>
  );
}
