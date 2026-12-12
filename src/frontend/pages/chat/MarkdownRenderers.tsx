import { useState, useEffect, useRef, useMemo, memo } from 'react';
import {
  Box,
  IconButton,
  Button,
  Paper,
  Typography,
  Chip,
  useTheme,
  CircularProgress,
  Tooltip,
  Fade,
  Collapse,
  Stack,
} from '@mui/material';
import {
  Trash2,
  Edit3,
  Paperclip,
  Copy,
  RotateCcw,
  Check,
  ChevronDown,
  ChevronUp,
  Brain,
  Wrench,
  ChevronRight,
  Info,
  Zap,
  Layers,
  GitFork,
} from 'lucide-react';
import { ModelIcon } from '../../components/ModelIcon';
import ReactMarkdown from 'react-markdown';
import hljs from 'highlight.js';
import 'highlight.js/styles/github.css';
import 'highlight.js/styles/github-dark.css';
import remarkGfm from 'remark-gfm';
import { useAuth } from '../../contexts/AuthContext';
import { useTranslation } from 'react-i18next';
import { copyToClipboard } from '../../utils/clipboard';
import {
  type ChatMessage,
  type ToolCall,
  formatContextLength,
  estimateMessagesTokens,
  getContextUsageRatio,
  parseThinkingContent,
  formatToolLine,
} from './types';

// ==================== Context Warning Bar ====================

interface ContextWarningProps {
  messages: any[];
  contextLength?: number;
  onCompress: () => void;
  compressing: boolean;
}

export const ContextWarningBar = memo(function ContextWarningBar({
  messages,
  contextLength,
  onCompress,
  compressing,
}: ContextWarningProps) {
  const { t } = useTranslation();
  const theme = useTheme();

  if (!contextLength || contextLength <= 0 || messages.length < 4) return null;

  const ratio = getContextUsageRatio(messages, contextLength);
  const tokens = estimateMessagesTokens(messages);

  if (ratio < 0.5) return null;

  const severity = ratio >= 0.9 ? 'critical' : ratio >= 0.75 ? 'warning' : 'info';

  const colors = {
    info: { bg: 'rgba(59,130,246,0.08)', border: 'rgba(59,130,246,0.28)', text: theme.palette.primary.main, bar: theme.palette.primary.main },
    warning: { bg: 'rgba(245,158,11,0.08)', border: 'rgba(245,158,11,0.3)', text: theme.palette.warning.main, bar: theme.palette.warning.main },
    critical: { bg: 'rgba(239,68,68,0.08)', border: 'rgba(239,68,68,0.3)', text: theme.palette.error.main, bar: theme.palette.error.main },
  };

  const c = colors[severity];

  return (
    <Fade in>
      <Box
        sx={{
          mx: 2,
          mb: 1.5,
          p: 1.5,
          borderRadius: 3,
          bgcolor: c.bg,
          border: `1px solid ${c.border}`,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          <Info size={14} style={{ color: c.text, flexShrink: 0 }} />
          <Typography variant="caption" sx={{ flex: 1, color: c.text, fontWeight: 500, fontSize: '0.75rem' }}>
            {severity === 'critical'
              ? t('chat.contextCritical', '上下文即将耗尽 ({{pct}}%)，建议压缩', { pct: Math.round(ratio * 100) })
              : severity === 'warning'
              ? t('chat.contextWarning', '上下文使用 {{pct}}%', { pct: Math.round(ratio * 100) })
              : t('chat.contextInfo', '上下文已使用 {{pct}}% ({{used}}/{{total}})', {
                  pct: Math.round(ratio * 100),
                  used: formatContextLength(tokens),
                  total: formatContextLength(contextLength),
                })}
          </Typography>
          <Button
            size="small"
            variant="outlined"
            disabled={compressing}
            onClick={onCompress}
            sx={{
              minWidth: 0,
              px: 1.5,
              py: 0.25,
              fontSize: '0.7rem',
              borderColor: c.bar,
              color: c.text,
            }}
          >
            {compressing ? t('chat.compressing', '压缩中...') : t('chat.compress', '压缩')}
          </Button>
        </Box>
        <Box
          sx={{
            width: '100%',
            height: 3,
            borderRadius: 2,
            bgcolor: theme.palette.surfaceContainerHigh,
            overflow: 'hidden',
          }}
        >
          <Box
            sx={{
              width: `${Math.min(ratio * 100, 100)}%`,
              height: '100%',
              borderRadius: 2,
              bgcolor: c.bar,
              transition: 'width 0.5s ease',
            }}
          />
        </Box>
      </Box>
    </Fade>
  );
});

// ==================== Code Block ====================

const CodeBlock = memo(function CodeBlock({ className, children }: { className?: string; children: React.ReactNode }) {
  const theme = useTheme();
  const [copied, setCopied] = useState(false);
  const codeRef = useRef<HTMLElement>(null);

  const language = className?.replace(/language-/, '') || 'text';
  const codeString = String(children).replace(/\n$/, '');

  useEffect(() => {
    if (codeRef.current && language !== 'text') {
      try {
        hljs.highlightElement(codeRef.current);
      } catch {
        // ignore unknown language
      }
    }
  }, [codeString, language]);

  const handleCopy = async () => {
    try {
      await copyToClipboard(codeString);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <Box
      sx={{
        my: 1.5,
        borderRadius: 3,
        overflow: 'hidden',
        border: `1px solid ${theme.palette.outlineVariant}`,
        bgcolor: theme.palette.surfaceContainer,
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2,
          py: 0.75,
          bgcolor: theme.palette.surfaceContainerHigh,
          borderBottom: `1px solid ${theme.palette.outlineVariant}`,
        }}
      >
        <Typography variant="caption" sx={{ fontFamily: 'monospace', color: 'text.secondary', fontWeight: 600 }}>
          {language}
        </Typography>
        <IconButton size="small" onClick={handleCopy} sx={{ color: 'text.secondary' }}>
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </IconButton>
      </Box>
      <Box
        component="pre"
        sx={{
          m: 0,
          p: 2,
          overflowX: 'auto',
          fontSize: '0.84rem',
          lineHeight: 1.55,
          fontFamily: '"JetBrains Mono", "Fira Code", Consolas, monospace',
        }}
      >
        <code ref={codeRef} className={className}>
          {codeString}
        </code>
      </Box>
    </Box>
  );
});

const InlineCode = memo(function InlineCode({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <Box
      component="code"
      sx={{
        px: 0.75,
        py: 0.15,
        borderRadius: 1,
        bgcolor: theme.palette.surfaceContainerHigh,
        border: `1px solid ${theme.palette.outlineVariant}`,
        fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        fontSize: '0.85em',
      }}
    >
      {children}
    </Box>
  );
});

// ==================== Markdown Content ====================

export const MarkdownContent = memo(function MarkdownContent({ content }: { content: string }) {
  const theme = useTheme();
  const components = useMemo(
    () => ({
      code({ className, children, ...props }: any) {
        const isBlock = Boolean(className) || String(children).includes('\n');
        if (isBlock) {
          return <CodeBlock className={className}>{children}</CodeBlock>;
        }
        return <InlineCode {...props}>{children}</InlineCode>;
      },
      p({ children }: any) {
        return (
          <Typography component="p" sx={{ my: 0.75, lineHeight: 1.65, fontSize: '0.9375rem' }}>
            {children}
          </Typography>
        );
      },
      a({ href, children }: any) {
        return (
          <Box
            component="a"
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            sx={{ color: 'primary.main', textDecoration: 'underline', '&:hover': { opacity: 0.8 } }}
          >
            {children}
          </Box>
        );
      },
      table({ children }: any) {
        return (
          <Box
            sx={{
              overflowX: 'auto',
              my: 1.5,
              borderRadius: 2,
              border: `1px solid ${theme.palette.outlineVariant}`,
            }}
          >
            <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
              {children}
            </Box>
          </Box>
        );
      },
      th({ children }: any) {
        return (
          <Box
            component="th"
            sx={{
              p: 1.25,
              textAlign: 'left',
              bgcolor: theme.palette.surfaceContainerHigh,
              borderBottom: `1px solid ${theme.palette.outlineVariant}`,
              fontWeight: 600,
            }}
          >
            {children}
          </Box>
        );
      },
      td({ children }: any) {
        return (
          <Box
            component="td"
            sx={{
              p: 1.25,
              borderBottom: `1px solid ${theme.palette.outlineVariant}`,
            }}
          >
            {children}
          </Box>
        );
      },
      blockquote({ children }: any) {
        return (
          <Box
            component="blockquote"
            sx={{
              my: 1.25,
              pl: 2,
              ml: 0,
              borderLeft: `3px solid ${theme.palette.primary.main}`,
              color: 'text.secondary',
            }}
          >
            {children}
          </Box>
        );
      },
    }),
    [theme]
  );

  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {content}
    </ReactMarkdown>
  );
});

// ==================== Reasoning & Thinking ====================

const ReasoningBlock = memo(function ReasoningBlock({
  content,
  isStreaming,
  startedAt,
  durationSec,
}: {
  content: string;
  isStreaming?: boolean;
  startedAt?: number;
  durationSec?: number;
}) {
  const [expanded, setExpanded] = useState(true);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const startRef = useRef<number>(startedAt || Date.now());
  const [elapsedSec, setElapsedSec] = useState<number>(() => {
    if (typeof durationSec === 'number' && durationSec > 0) return durationSec;
    return startedAt ? Math.max((Date.now() - startedAt) / 1000, 0) : 0;
  });
  const theme = useTheme();

  useEffect(() => {
    if (startedAt) {
      startRef.current = startedAt;
    }
  }, [startedAt]);

  useEffect(() => {
    if (!isStreaming) {
      if (typeof durationSec === 'number' && durationSec > 0) {
        setElapsedSec(durationSec);
      }
      return;
    }
    const tick = () => {
      setElapsedSec(Math.max((Date.now() - startRef.current) / 1000, 0));
    };
    tick();
    const timer = window.setInterval(tick, 100);
    return () => window.clearInterval(timer);
  }, [isStreaming, durationSec]);

  useEffect(() => {
    if (isStreaming && expanded && contentRef.current) {
      contentRef.current.scrollTop = contentRef.current.scrollHeight;
    }
  }, [content, isStreaming, expanded]);

  if (!content.trim()) return null;

  return (
    <Box
      sx={{
        mb: 1.5,
        borderRadius: 4,
        overflow: 'hidden',
        border: `1px solid ${theme.palette.outlineVariant}`,
        bgcolor: theme.palette.surfaceContainer,
      }}
    >
      <Box
        onClick={() => setExpanded((v) => !v)}
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          px: 1.75,
          py: 1,
          cursor: 'pointer',
          userSelect: 'none',
          transition: 'background-color 0.15s',
          '&:hover': { bgcolor: theme.palette.surfaceContainerHigh },
        }}
      >
        <Brain size={15} style={{ color: theme.palette.primary.main, flexShrink: 0 }} />
        <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 0.75, flex: 1 }}>
          <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.primary', fontSize: '0.8rem' }}>
            思考
          </Typography>
          {(elapsedSec > 0 || isStreaming) && (
            <Typography
              component="span"
              sx={{
                fontSize: '0.7rem',
                color: 'text.secondary',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {elapsedSec.toFixed(1)}s
            </Typography>
          )}
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', color: 'text.secondary' }}>
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </Box>
      </Box>
      <Collapse in={expanded}>
        <Box
          ref={contentRef}
          sx={{
            px: 1.75,
            py: 1.15,
            borderTop: `1px solid ${theme.palette.outlineVariant}`,
            bgcolor: theme.palette.surfaceContainerLow,
            color: 'text.secondary',
            fontSize: '0.8125rem',
            lineHeight: 1.55,
            whiteSpace: 'pre-wrap',
            maxHeight: 'calc(1.55em * 5 + 1.4rem)',
            overflowY: 'auto',
          }}
        >
          {content}
        </Box>
      </Collapse>
    </Box>
  );
});

const ThinkingBlock = memo(function ThinkingBlock({ content }: { content: string }) {
  return <ReasoningBlock content={content} isStreaming={false} />;
});

// ==================== Tool Call Block ====================

const ToolCallBlock = memo(function ToolCallBlock({ toolCalls }: { toolCalls: ToolCall[] }) {
  const [expanded, setExpanded] = useState(false);
  const theme = useTheme();

  if (!toolCalls || toolCalls.length === 0) return null;

  const executingTools = toolCalls.filter((t) => t.status === 'executing');
  const completedCount = toolCalls.length - executingTools.length;

  return (
    <Box
      sx={{
        mb: 1.25,
        borderRadius: 2.5,
        overflow: 'hidden',
        border: `1px solid ${theme.palette.outlineVariant}`,
        bgcolor: theme.palette.surfaceContainerLow,
      }}
    >
      <Box
        onClick={() => setExpanded((v) => !v)}
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          px: 1.5,
          py: 0.875,
          cursor: 'pointer',
          userSelect: 'none',
          '&:hover': { bgcolor: theme.palette.surfaceContainer },
        }}
      >
        <Wrench size={14} style={{ color: theme.palette.primary.main, flexShrink: 0 }} />
        <Typography variant="caption" sx={{ fontWeight: 600, flex: 1 }}>
          {executingTools.length > 0
            ? `正在执行: ${formatToolLine(executingTools[0])}`
            : `已调用 ${completedCount} 个工具`}
        </Typography>
        {executingTools.length > 0 && <CircularProgress size={12} />}
        <ChevronRight
          size={14}
          style={{
            transform: expanded ? 'rotate(90deg)' : 'none',
            transition: 'transform 0.2s',
            color: theme.palette.text.secondary,
          }}
        />
      </Box>
      <Collapse in={expanded}>
        <Box
          sx={{
            px: 1.5,
            py: 1,
            borderTop: `1px solid ${theme.palette.outlineVariant}`,
            display: 'flex',
            flexDirection: 'column',
            gap: 0.75,
          }}
        >
          {toolCalls.map((tool, i) => (
            <Box
              key={tool.id || i}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                fontSize: '0.78rem',
                color: 'text.secondary',
                fontFamily: 'monospace',
              }}
            >
              <Chip
                size="small"
                label={tool.status === 'executing' ? '运行中' : '完成'}
                color={tool.status === 'executing' ? 'primary' : 'success'}
                variant="outlined"
                sx={{ height: 20, fontSize: '0.68rem' }}
              />
              <Typography variant="caption" noWrap sx={{ fontFamily: 'monospace', flex: 1 }}>
                {formatToolLine(tool)}
              </Typography>
            </Box>
          ))}
        </Box>
      </Collapse>
    </Box>
  );
});

// ==================== Image Attachment ====================

const ImageAttachment = memo(function ImageAttachment({
  file,
  onPreview,
}: {
  file: { id: string; name: string; type: string; dataUrl?: string; attachmentId?: string };
  onPreview: (url: string) => void;
}) {
  const { token } = useAuth();
  const [blobUrl, setBlobUrl] = useState<string>('');
  const [error, setError] = useState(false);

  useEffect(() => {
    if (file.attachmentId && token) {
      const loadBlobUrl = async () => {
        try {
          const { getAttachmentBlobUrl } = await import('../../utils/attachments');
          const url = await getAttachmentBlobUrl(token, file.attachmentId);
          setBlobUrl(url);
        } catch {
          setError(true);
        }
      };
      loadBlobUrl();
    }
    return () => {
      if (blobUrl.startsWith('blob:')) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [file.attachmentId, token]);

  const displayUrl = blobUrl || file.dataUrl;

  if (error && !file.dataUrl) {
    return (
      <Box
        sx={{
          width: 80,
          height: 80,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 3,
          bgcolor: 'action.hover',
        }}
      >
        <Typography variant="caption" color="text.secondary">
          加载失败
        </Typography>
      </Box>
    );
  }

  if (!displayUrl) {
    return (
      <Box
        sx={{
          width: 80,
          height: 80,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 3,
          bgcolor: 'action.hover',
        }}
      >
        <CircularProgress size={20} />
      </Box>
    );
  }

  return (
    <Box
      component="img"
      src={displayUrl}
      alt={file.name}
      onClick={() => onPreview(displayUrl)}
      sx={{
        width: 80,
        height: 80,
        objectFit: 'cover',
        borderRadius: 3,
        cursor: 'pointer',
        transition: 'transform 0.2s',
        '&:hover': { transform: 'scale(1.04)' },
      }}
    />
  );
});

// ==================== Message Bubble ====================

interface MessageBubbleProps {
  message: ChatMessage;
  fallbackModel?: string;
  fallbackIcon?: string;
  isLoading: boolean;
  isLastMessage: boolean;
  isReadOnly: boolean;
  isPublicSession?: boolean;
  onCopy: () => void;
  onDelete: () => void;
  onEdit: () => void;
  onResend: () => void;
  onRegenerate: () => void;
  onFork?: () => void;
  onImagePreview: (url: string) => void;
  onInfo?: () => void;
}

export const MessageBubble = memo(function MessageBubble({
  message,
  fallbackModel,
  fallbackIcon,
  isLoading,
  isLastMessage,
  isReadOnly,
  isPublicSession,
  onCopy,
  onDelete,
  onEdit,
  onResend,
  onRegenerate,
  onFork,
  onImagePreview,
  onInfo,
}: MessageBubbleProps) {
  const theme = useTheme();
  const isUser = message.role === 'user';
  const { t } = useTranslation();
  const [showActions, setShowActions] = useState(false);

  if (message.role === 'system') return null;

  const { thinking, output } = useMemo(() => {
    if (!isUser && message.content) {
      return parseThinkingContent(message.content);
    }
    return { thinking: message.thinking || '', output: message.content };
  }, [message.content, message.thinking, isUser]);

  if (isUser) {
    return (
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'flex-end',
          mb: 2.25,
          px: { xs: 1.5, sm: 2.5 },
        }}
        onMouseEnter={() => setShowActions(true)}
        onMouseLeave={() => setShowActions(false)}
      >
        <Box sx={{ maxWidth: { xs: '86%', sm: '72%' }, minWidth: 0 }}>
          {message.files && message.files.length > 0 && (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1, justifyContent: 'flex-end' }}>
              {message.files.map((file) => (
                <Box key={file.id}>
                  {file.type.startsWith('image/') ? (
                    <ImageAttachment file={file} onPreview={onImagePreview} />
                  ) : (
                    <Chip size="small" icon={<Paperclip size={14} />} label={file.name} />
                  )}
                </Box>
              ))}
            </Box>
          )}

          <Paper
            elevation={0}
            sx={{
              px: 2.25,
              py: 1.25,
              borderRadius: '20px 20px 6px 20px',
              bgcolor: theme.palette.primaryContainer,
              color: theme.palette.onPrimaryContainer,
              wordBreak: 'break-word',
            }}
          >
            <Typography sx={{ whiteSpace: 'pre-wrap', lineHeight: 1.55, fontSize: '0.875rem' }}>
              {message.content}
            </Typography>
          </Paper>

          <Fade in={showActions}>
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.25, mt: 0.35 }}>
              <Tooltip title="复制">
                <IconButton size="small" onClick={onCopy} sx={{ opacity: 0.65, p: 0.45 }}>
                  <Copy size={13} />
                </IconButton>
              </Tooltip>
              <Tooltip title="编辑并回滚继续">
                <span>
                  <IconButton size="small" onClick={onEdit} sx={{ opacity: isReadOnly ? 0.3 : 0.65, p: 0.45 }} disabled={isReadOnly}>
                    <Edit3 size={13} />
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title="重新生成">
                <span>
                  <IconButton size="small" onClick={onResend} sx={{ opacity: isReadOnly ? 0.3 : 0.65, p: 0.45 }} disabled={isReadOnly}>
                    <RotateCcw size={13} />
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title="删除">
                <span>
                  <IconButton size="small" onClick={onDelete} sx={{ opacity: isReadOnly ? 0.3 : 0.65, p: 0.45 }} disabled={isReadOnly}>
                    <Trash2 size={13} />
                  </IconButton>
                </span>
              </Tooltip>
            </Box>
          </Fade>
        </Box>
      </Box>
    );
  }

  const displayModel = message.model || fallbackModel || 'Assistant';
  const isCurrentlyStreaming = Boolean(message._isStreaming || (isLoading && isLastMessage));
  const hasTelemetry =
    (message.tokensPerSecond !== undefined && message.tokensPerSecond > 0) ||
    message.contextTokens !== undefined ||
    message.usage?.total_tokens !== undefined;

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        mb: 2.5,
        px: { xs: 1.5, sm: 2.5 },
      }}
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => setShowActions(false)}
    >
      {/* MD3 Tonal Assistant Header */}
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.875, pl: 0.25 }}>
        <ModelIcon modelId={displayModel} icon={fallbackIcon} size={22} />
        <Typography variant="subtitle2" sx={{ fontWeight: 600, fontSize: '0.84rem', letterSpacing: '0.01em' }}>
          {displayModel}
        </Typography>
        {isCurrentlyStreaming && (
          <CircularProgress size={12} thickness={5} sx={{ ml: 0.5 }} />
        )}
      </Stack>

      {/* MD3 Assistant Tonal Surface Card */}
      <Paper
        elevation={0}
        sx={{
          p: { xs: 1.75, sm: 2.25 },
          borderRadius: '6px 20px 20px 20px',
          bgcolor: theme.palette.surfaceContainerLow,
          border: `1px solid ${theme.palette.outlineVariant}`,
          minWidth: 0,
        }}
      >
        {message.reasoning_content ? (
          <ReasoningBlock
            content={message.reasoning_content}
            isStreaming={isCurrentlyStreaming}
            startedAt={message.timestamp}
          />
        ) : thinking ? (
          <ThinkingBlock content={thinking} />
        ) : null}

        {message.toolCalls && message.toolCalls.length > 0 && <ToolCallBlock toolCalls={message.toolCalls} />}

        <Box sx={{ wordBreak: 'break-word' }}>
          {output ? (
            <Box sx={{ fontSize: '0.925rem' }}>
              <MarkdownContent content={output} />
            </Box>
          ) : isCurrentlyStreaming ? (
            <Typography variant="body2" color="text.secondary" sx={{ py: 0.25 }}>
              {t('chat.thinking', '正在生成回复...')}
            </Typography>
          ) : null}
        </Box>

        {/* MD3 Action Bar + Live Telemetry Footer */}
        {(output || hasTelemetry) && (
          <Box
            sx={{
              mt: 1.25,
              pt: 0.875,
              borderTop: `1px solid ${theme.palette.outlineVariant}`,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1,
            }}
          >
            {output ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, opacity: showActions ? 1 : 0.72, transition: 'opacity 0.15s' }}>
                <Tooltip title="复制">
                  <IconButton size="small" onClick={onCopy} sx={{ p: 0.55, borderRadius: 999 }}>
                    <Copy size={14} />
                  </IconButton>
                </Tooltip>
                {!isReadOnly && (
                  <Tooltip title="重新生成">
                    <IconButton size="small" onClick={onRegenerate} sx={{ p: 0.55, borderRadius: 999 }}>
                      <RotateCcw size={14} />
                    </IconButton>
                  </Tooltip>
                )}
                {(isPublicSession || isReadOnly) && onFork && (
                  <Tooltip title="Fork Conversation">
                    <IconButton size="small" onClick={onFork} sx={{ p: 0.55, borderRadius: 999 }}>
                      <GitFork size={14} />
                    </IconButton>
                  </Tooltip>
                )}
                {onInfo && (
                  <Tooltip title="查看信息">
                    <IconButton size="small" onClick={onInfo} sx={{ p: 0.55, borderRadius: 999 }}>
                      <Info size={14} />
                    </IconButton>
                  </Tooltip>
                )}
                {!isReadOnly && (
                  <Tooltip title="删除">
                    <IconButton size="small" onClick={onDelete} sx={{ p: 0.55, borderRadius: 999 }}>
                      <Trash2 size={14} />
                    </IconButton>
                  </Tooltip>
                )}
              </Box>
            ) : (
              <Box />
            )}

            {hasTelemetry && (
              <Stack
                direction="row"
                spacing={1.5}
                alignItems="center"
                sx={{ color: 'text.secondary', fontSize: '0.73rem', fontVariantNumeric: 'tabular-nums' }}
              >
                {message.tokensPerSecond !== undefined && message.tokensPerSecond > 0 && (
                  <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.4 }}>
                    <Zap size={12} />
                    <span>{message.tokensPerSecond.toFixed(1)} tok/s</span>
                  </Box>
                )}
                {(message.contextTokens !== undefined || message.usage?.total_tokens !== undefined) && (
                  <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.4 }}>
                    <Layers size={12} />
                    <span>{message.usage?.total_tokens ?? message.contextTokens} 上下文</span>
                  </Box>
                )}
              </Stack>
            )}
          </Box>
        )}
      </Paper>
    </Box>
  );
});
