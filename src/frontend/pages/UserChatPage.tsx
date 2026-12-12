import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Box,
  Drawer,
  IconButton,
  Typography,
  Chip,
  Menu,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  useTheme,
  useMediaQuery,
  Alert,
  Snackbar,
  GlobalStyles,
  Tooltip,
  Stack,
  Divider,
} from '@mui/material';
import {
  Plus,
  Settings,
  Trash2,
  Edit3,
  MessageSquare,
  Sparkles,
  Globe2,
  Lock,
  PanelRight,
  PanelRightClose,
  ArrowDown,
  GitFork,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useServer } from '../contexts/ServerContext';
import { useChat } from '../contexts/ChatContext';
import { useTranslation } from 'react-i18next';
import { useParams, useNavigate } from 'react-router-dom';
import { copyToClipboard } from '../utils/clipboard';
import { WorkspacePanel } from '../components/WorkspacePanel';
import { ChatSettingsDialog, type ChatSessionParams } from '../components/chat/ChatSettingsDialog';
import { ModelIcon } from '../components/ModelIcon';
import { ChatSidebar } from './chat/ChatSidebar';
import { ChatComposer } from './chat/ChatComposer';
import { ContextWarningBar, MessageBubble } from './chat/MarkdownRenderers';
import {
  type ChatMessage,
  type ChatSession,
  type ToolCall,
  type UploadedFile,
  API_TYPES,
  DEFAULT_SYSTEM_PROMPT,
  DEFAULT_TIMEOUT,
  CHAT_DRAWER_WIDTH,
  MAX_FILE_SIZE_IMAGE,
  MAX_FILE_SIZE_TEXT,
  estimateMessagesTokens,
  estimateTokens,
  isImageFile,
  isCodeFile,
} from './chat/types';

export function UserChatPage() {
  const { t } = useTranslation();
  const { token, user } = useAuth();
  const { models } = useServer();
  const {
    sessions,
    currentSessionId,
    setCurrentSessionId,
    createNewSession,
    deleteSession,
    updateSession,
    setSessions,
    loadSessionFromServer,
  } = useChat();
  const currentSession = useMemo(
    () => (sessions.find((s) => s.id === currentSessionId) || null) as ChatSession | null,
    [sessions, currentSessionId]
  );

  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const { id: sessionIdFromUrl } = useParams<{ id?: string }>();
  const navigate = useNavigate();

  // State
  const [input, setInput] = useState('');
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [sessionDrawerOpen, setSessionDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [renameDialogOpen, setRenameDialogOpen] = useState(false);
  const [renameTitle, setRenameTitle] = useState('');
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [modelAnchor, setModelAnchor] = useState<null | HTMLElement>(null);
  const [apiTypeAnchor, setApiTypeAnchor] = useState<null | HTMLElement>(null);
  const [reasoningAnchor, setReasoningAnchor] = useState<null | HTMLElement>(null);
  const [snackbar, setSnackbar] = useState({ open: false, message: '' });
  const [messageQueue, setMessageQueue] = useState<Array<{ input: string; files: UploadedFile[] }>>([]);
  const [abortController, setAbortController] = useState<AbortController | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [messageInfo, setMessageInfo] = useState<ChatMessage | null>(null);
  const [editMessageState, setEditMessageState] = useState<{ index: number; content: string } | null>(null);
  const [isUserNearBottom, setIsUserNearBottom] = useState(true);

  // Per-session customization params (persisted in localStorage per session)
  const [sessionParams, setSessionParams] = useState<ChatSessionParams>({
    systemPrompt: DEFAULT_SYSTEM_PROMPT,
    temperature: 0.7,
    topP: 1,
    maxTokens: 0,
    stream: true,
    thinking: false,
    reasoningEffort: 'medium',
    enableBuiltinTools: true,
  });

  // Workspace resize
  const [workspaceWidth, setWorkspaceWidth] = useState(() => {
    const saved = localStorage.getItem('workspaceWidth');
    return saved ? parseInt(saved, 10) : 400;
  });
  const workspaceWidthRef = useRef(workspaceWidth);
  workspaceWidthRef.current = workspaceWidth;
  const workspaceResizeRef = useRef<{ startX: number; startWidth: number } | null>(null);

  const messageContainerRef = useRef<HTMLDivElement | null>(null);
  const streamContentRef = useRef<string>('');
  const reasoningContentRef = useRef<string>('');
  const streamUpdateTimeoutRef = useRef<number | null>(null);
  const userCancelledRef = useRef<boolean>(false);

  const isReadOnly = Boolean(currentSession?.isReadOnly);
  const [sessionFetching, setSessionFetching] = useState(false);
  const [sessionNotFound, setSessionNotFound] = useState(false);
  const [forking, setForking] = useState(false);

  // Sync URL session id
  useEffect(() => {
    if (!sessionIdFromUrl) {
      setSessionNotFound(false);
      return;
    }
    const existing = sessions.find((s) => s.id === sessionIdFromUrl);
    if (existing) {
      setSessionNotFound(false);
      if (currentSessionId !== sessionIdFromUrl) {
        setCurrentSessionId(sessionIdFromUrl);
      }
      return;
    }

    let cancelled = false;
    setSessionFetching(true);
    setSessionNotFound(false);
    loadSessionFromServer(sessionIdFromUrl)
      .then((loaded) => {
        if (cancelled) return;
        if (loaded) {
          setSessions((prev) =>
            prev.some((s) => s.id === loaded.id) ? prev : [loaded, ...prev]
          );
          setCurrentSessionId(loaded.id);
        } else {
          setSessionNotFound(true);
        }
      })
      .finally(() => {
        if (!cancelled) setSessionFetching(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionIdFromUrl, currentSessionId, sessions, setCurrentSessionId, loadSessionFromServer, setSessions]);

  // Sync sessionParams when switching session
  useEffect(() => {
    if (!currentSession) return;
    let savedExtras: Partial<ChatSessionParams> = {};
    try {
      const raw = localStorage.getItem(`chat_params_${currentSession.id}`);
      if (raw) savedExtras = JSON.parse(raw);
    } catch {
      // ignore
    }
    setSessionParams({
      systemPrompt: currentSession.systemPrompt || DEFAULT_SYSTEM_PROMPT,
      temperature: savedExtras.temperature ?? 0.7,
      topP: savedExtras.topP ?? 1,
      maxTokens: savedExtras.maxTokens ?? 0,
      stream: currentSession.stream ?? true,
      thinking: currentSession.thinking ?? false,
      reasoningEffort: currentSession.reasoningEffort || 'medium',
      enableBuiltinTools: savedExtras.enableBuiltinTools ?? true,
    });
  }, [currentSession?.id]);

  useEffect(() => {
    if (!currentSession || !token || loading) return;
    const lastMsg = currentSession.messages[currentSession.messages.length - 1];
    if (!lastMsg || lastMsg.role !== 'assistant' || !lastMsg._isStreaming) return;
    if (reconnectingSessionRef.current === currentSession.id) return;

    const sessionId = currentSession.id;
    reconnectingSessionRef.current = sessionId;
    const controller = new AbortController();
    setAbortController(controller);
    setLoading(true);
    let reconnectStartedAt = lastMsg.timestamp || Date.now();
    streamContentRef.current = lastMsg.content || '';
    reasoningContentRef.current = lastMsg.reasoning_content || '';
    const toolCalls: ToolCall[] = Array.isArray(lastMsg.toolCalls) ? [...lastMsg.toolCalls] : [];

    (async () => {
      try {
        const res = await fetch(`/api/chat/sessions/${sessionId}/stream`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });

        if (res.status === 204 || !res.ok || !res.body) {
          const fresh = await loadSessionFromServer(sessionId);
          if (fresh) {
            setSessions((prev) => prev.map((s) => (s.id === sessionId ? fresh : s)));
          }
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        const applyLive = (final = false) => {
          const elapsedSec = Math.max((Date.now() - reconnectStartedAt) / 1000, 0.1);
          const outToks = estimateTokens(streamContentRef.current + reasoningContentRef.current);
          const tokPerSec = outToks > 0 ? Number((outToks / elapsedSec).toFixed(1)) : undefined;
          setSessions((prev) =>
            prev.map((s) => {
              if (s.id !== sessionId) return s;
              const messages = [...s.messages];
              const lastIdx = messages.length - 1;
              if (messages[lastIdx]) {
                messages[lastIdx] = {
                  ...messages[lastIdx],
                  content: streamContentRef.current,
                  reasoning_content: reasoningContentRef.current || undefined,
                  toolCalls: toolCalls.length > 0 ? [...toolCalls] : undefined,
                  tokensPerSecond: tokPerSec,
                  _isStreaming: final ? undefined : true,
                };
              }
              return { ...s, messages };
            })
          );
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            const data = line.slice(6);
            if (data === '[DONE]') continue;
            try {
              const parsed = JSON.parse(data);
              const delta = parsed.choices?.[0]?.delta;
              if (!delta) continue;
              if (delta.snapshot) {
                streamContentRef.current = delta.content || '';
                reasoningContentRef.current = delta.reasoning_content || '';
                if (Array.isArray(delta.tool_calls_state)) {
                  toolCalls.splice(0, toolCalls.length, ...delta.tool_calls_state);
                }
                if (delta.startedAt) reconnectStartedAt = delta.startedAt;
                applyLive(false);
                continue;
              }
              if (delta.reasoning_content) {
                reasoningContentRef.current += delta.reasoning_content;
                applyLive(false);
              }
              if (delta.content) {
                streamContentRef.current += delta.content;
                applyLive(false);
              }
              if (delta.tool_calls) {
                for (const tc of delta.tool_calls) {
                  const idx = tc.index ?? toolCalls.length;
                  let existing = toolCalls.find((item) => item._idx === idx);
                  if (!existing && tc.function?.name) {
                    existing = toolCalls.find((item) => item.name === tc.function.name && !item.status);
                  }
                  if (existing) {
                    if (tc.function?.arguments) existing.arguments += tc.function.arguments;
                    if (tc.function?.name) existing.name = tc.function.name;
                    if (tc.id) existing.id = tc.id;
                  } else {
                    toolCalls.push({
                      id: tc.id || `tc_${idx}`,
                      name: tc.function?.name || '',
                      arguments: tc.function?.arguments || '',
                      _idx: idx,
                    });
                  }
                }
                applyLive(false);
              }
              if (delta.tool_progress) {
                const tp = delta.tool_progress;
                const existing = toolCalls.find((item) => item.id === tp.tool_call_id);
                if (existing) {
                  existing.status = tp.status;
                  if (tp.status === 'completed' && tp.result !== undefined) {
                    existing.result = tp.result;
                  }
                }
                applyLive(false);
              }
            } catch {
              // ignore
            }
          }
        }
        applyLive(true);
        const fresh = await loadSessionFromServer(sessionId);
        if (fresh) {
          setSessions((prev) => prev.map((s) => (s.id === sessionId ? fresh : s)));
        }
      } catch {
        // ignore abort on unmount
      } finally {
        if (reconnectingSessionRef.current === sessionId) {
          reconnectingSessionRef.current = null;
        }
        setLoading(false);
        setAbortController(null);
      }
    })();

    return () => {
      controller.abort();
      if (reconnectingSessionRef.current === sessionId) {
        reconnectingSessionRef.current = null;
      }
    };
  }, [currentSession?.id, currentSession?.messages.length, token]);

  // Workspace resize handlers
  const handleWorkspaceResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    workspaceResizeRef.current = { startX: e.clientX, startWidth: workspaceWidthRef.current };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!workspaceResizeRef.current) return;
      const { startX, startWidth } = workspaceResizeRef.current;
      const diff = startX - e.clientX;
      setWorkspaceWidth(Math.max(240, Math.min(800, startWidth + diff)));
    };
    const handleMouseUp = () => {
      if (!workspaceResizeRef.current) return;
      workspaceResizeRef.current = null;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      localStorage.setItem('workspaceWidth', String(workspaceWidthRef.current));
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    const container = messageContainerRef.current;
    if (!container) return;
    container.scrollTo({ top: container.scrollHeight, behavior });
  }, []);

  useEffect(() => {
    if (isUserNearBottom) {
      scrollToBottom('auto');
    }
  }, [currentSession?.messages, isUserNearBottom, scrollToBottom]);

  const handleScrollMessages = useCallback(() => {
    const el = messageContainerRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    setIsUserNearBottom(distance < 120);
  }, []);

  // Session creation
  const handleCreateNewSession = useCallback(async () => {
    const created = await createNewSession();
    if (created) {
      navigate(`/chat/session/${created.id}`, { replace: true });
      setMobileDrawerOpen(false);
    }
  }, [createNewSession, navigate]);

  const handleDeleteSession = useCallback(
    async (sessionId: string) => {
      const ok = await deleteSession(sessionId);
      if (ok && currentSessionId === sessionId) {
        navigate('/chat', { replace: true });
      }
    },
    [deleteSession, currentSessionId, navigate]
  );

  const handleUpdateParams = useCallback(
    (next: ChatSessionParams) => {
      setSessionParams(next);
      if (!currentSession) return;
      try {
        localStorage.setItem(
          `chat_params_${currentSession.id}`,
          JSON.stringify({
            temperature: next.temperature,
            topP: next.topP,
            maxTokens: next.maxTokens,
            enableBuiltinTools: next.enableBuiltinTools,
          })
        );
      } catch {
        // ignore
      }
      updateSession(currentSession.id, {
        systemPrompt: next.systemPrompt,
        stream: next.stream,
        thinking: next.thinking,
        reasoningEffort: next.reasoningEffort,
      } as any);
    },
    [currentSession, updateSession]
  );

  // File handling
  const handleChooseFiles = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const selected = event.target.files;
      if (!selected || selected.length === 0) return;

      const fileArray = Array.from(selected);
      for (const file of fileArray) {
        const isImg = isImageFile(file);
        const isTxt = isCodeFile(file.name) || file.type.startsWith('text/') || file.name.endsWith('.md');
        const isZip = file.name.toLowerCase().endsWith('.zip');

        if (!isImg && !isTxt && !isZip) {
          setError(`不支持的文件格式: ${file.name}`);
          continue;
        }

        const maxSize = isImg ? MAX_FILE_SIZE_IMAGE : MAX_FILE_SIZE_TEXT;
        if (file.size > maxSize) {
          setError(isImg ? '图片最大 10MB' : '文件最大 200MB');
          continue;
        }

        if (isZip && currentSessionId && token) {
          const reader = new FileReader();
          reader.onload = async () => {
            const base64 = String(reader.result || '').split(',')[1];
            if (!base64) return;
            try {
              const res = await fetch(`/api/session/${currentSessionId}/files/upload-zip`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ zipBase64: base64 }),
              });
              const data = await res.json();
              if (data.fileTree) {
                setSessions((prev) =>
                  prev.map((s) => (s.id === currentSessionId ? { ...s, fileTree: data.fileTree } : s))
                );
                setSnackbar({ open: true, message: `已解压项目: ${file.name}` });
              }
            } catch (e: any) {
              setError(`ZIP 解压失败: ${e.message}`);
            }
          };
          reader.readAsDataURL(file);
          continue;
        }

        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        const entry: UploadedFile = {
          id,
          name: file.name,
          type: file.type || 'text/plain',
          size: file.size,
          loading: true,
          progress: 30,
        };
        setFiles((prev) => [...prev, entry]);

        if (isImg) {
          const reader = new FileReader();
          reader.onload = () => {
            setFiles((prev) =>
              prev.map((f) =>
                f.id === id ? { ...f, dataUrl: String(reader.result || ''), loading: false, progress: 100 } : f
              )
            );
          };
          reader.readAsDataURL(file);
        } else {
          const reader = new FileReader();
          reader.onload = () => {
            setFiles((prev) =>
              prev.map((f) =>
                f.id === id ? { ...f, textContent: String(reader.result || ''), loading: false, progress: 100 } : f
              )
            );
          };
          reader.readAsText(file);
        }
      }
      event.target.value = '';
    },
    [currentSessionId, token, setSessions]
  );

  const handlePaste = useCallback(async (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (!blob) continue;
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        const reader = new FileReader();
        reader.onload = () => {
          setFiles((prev) => [
            ...prev,
            {
              id,
              name: `pasted-image-${Date.now()}.png`,
              type: blob.type,
              size: blob.size,
              dataUrl: String(reader.result || ''),
              loading: false,
              progress: 100,
            },
          ]);
        };
        reader.readAsDataURL(blob);
      }
    }
  }, []);

  // Message actions
  const handleCopyMessage = useCallback(async (content: string) => {
    await copyToClipboard(content).catch(() => {});
    setSnackbar({ open: true, message: t('common.copied', '已复制') });
  }, [t]);

  const handleDeleteMessage = useCallback(
    async (index: number) => {
      if (!currentSession || isReadOnly) return;
      const next = currentSession.messages.filter((_, i) => i !== index);
      await updateSession(currentSession.id, { messages: next });
    },
    [currentSession, isReadOnly, updateSession]
  );

  const handleCompress = useCallback(async () => {
    if (!currentSession || !token) return;
    setCompressing(true);
    try {
      if (currentSession.messages.length < 4) return;
      const keepCount = 4;
      const toCompress = currentSession.messages.slice(0, -keepCount);
      const toKeep = currentSession.messages.slice(-keepCount);
      const compressedContent = toCompress
        .filter((m) => m.role !== 'system')
        .map((m) => `${m.role === 'user' ? '用户' : 'AI'}: ${m.content.substring(0, 500)}`)
        .join('\n---\n');

      const summaryMessage: ChatMessage = {
        role: 'system',
        content: `以下是该对话前 ${toCompress.length} 条消息的摘要，供 AI 参考上下文（无需回应，仅作上下文提示）：\n\n${compressedContent}`,
        timestamp: Date.now(),
      };
      await updateSession(currentSession.id, { messages: [summaryMessage, ...toKeep] });
      setSnackbar({ open: true, message: t('chat.compressed', '上下文已压缩') });
    } catch (err) {
      console.error('Failed to compress:', err);
    } finally {
      setCompressing(false);
    }
  }, [currentSession, token, updateSession, t]);

  const reconnectingSessionRef = useRef<string | null>(null);

  const handlePauseStream = useCallback(() => {
    if (currentSessionId && token) {
      fetch(`/api/chat/sessions/${currentSessionId}/stop`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    if (abortController) {
      userCancelledRef.current = true;
      abortController.abort();
      setAbortController(null);
      setLoading(false);
    }
  }, [abortController, currentSessionId, token]);

  const handleAddToQueue = useCallback(() => {
    if (!input.trim() && files.length === 0) return;
    setMessageQueue((prev) => [...prev, { input, files }]);
    setInput('');
    setFiles([]);
  }, [input, files]);

  const handleForkSession = useCallback(
    async (upToIndex?: number) => {
      if (!currentSession) return;
      if (!token) {
        navigate(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      if (forking) return;
      setForking(true);
      setSnackbar({ open: true, message: '正在 Fork 会话（包含工作区文件），这可能需要一些时间…' });
      try {
        const res = await fetch(`/api/session/${currentSession.id}/fork`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(upToIndex !== undefined ? { upToIndex } : {}),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error?.message || 'Fork 会话失败');
        }
        setSessions((prev) => [data, ...prev.filter((s) => s.id !== data.id)]);
        setCurrentSessionId(data.id);
        setSnackbar({ open: true, message: 'Fork 成功，已切换到你的新会话' });
        navigate(`/chat/session/${data.id}`, { replace: true });
      } catch (err: any) {
        setError(err.message || 'Fork 会话失败');
      } finally {
        setForking(false);
      }
    },
    [currentSession, token, forking, navigate, setSessions, setCurrentSessionId]
  );

  // Send message (supports overrideBaseMessages for immediate regenerate / edit-rollback)
  const sendMessage = useCallback(
    async (overrideInput?: string, overrideFiles?: UploadedFile[], overrideBaseMessages?: ChatMessage[]) => {
      const textToSend = overrideInput !== undefined ? overrideInput : input;
      const filesToSend = overrideFiles !== undefined ? overrideFiles : files;
      if ((!textToSend.trim() && filesToSend.length === 0) || !token) return;

      let targetSession = currentSession;
      if (!targetSession) {
        const created = await createNewSession();
        if (!created) return;
        targetSession = created as ChatSession;
        navigate(`/chat/session/${created.id}`, { replace: true });
      }

      const activeModelId = targetSession.model || models[0]?.id;
      if (!activeModelId) {
        setError('请先选择一个可用模型');
        return;
      }

      const baseMessages = overrideBaseMessages !== undefined ? overrideBaseMessages : (targetSession.messages || []);
      const userMessage: ChatMessage = {
        role: 'user',
        content: textToSend.trim(),
        timestamp: Date.now(),
        files: filesToSend.length > 0 ? [...filesToSend] : undefined,
      };

      const sessionId = targetSession.id;
      const allMessages = [...baseMessages, userMessage];

      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== sessionId) return s;
          const updated: any = {
            ...s,
            model: activeModelId,
            messages: [
              ...allMessages,
              { role: 'assistant' as const, content: '', timestamp: Date.now(), _isStreaming: true },
            ],
            updatedAt: Date.now(),
          };
          if (s.messages.length === 0 && textToSend.trim()) {
            updated.title = textToSend.trim().slice(0, 32) + (textToSend.trim().length > 32 ? '...' : '');
          }
          return updated;
        })
      );

      if (overrideInput === undefined) setInput('');
      if (overrideFiles === undefined) setFiles([]);
      setError('');
      setLoading(true);
      setIsUserNearBottom(true);
      streamContentRef.current = '';
      reasoningContentRef.current = '';

      const controller = new AbortController();
      setAbortController(controller);
      const timeoutSec = targetSession.timeout || DEFAULT_TIMEOUT;
      const timeoutId = window.setTimeout(() => controller.abort(), timeoutSec * 1000);
      const requestStartAt = Date.now();

      try {
        const historyMessages = baseMessages
          .filter((m) => !m._isStreaming && (m.content?.trim() || (m.toolCalls && m.toolCalls.length > 0)))
          .map((m) => {
            if (m.role === 'assistant' && m.toolCalls && m.toolCalls.length > 0) {
              const toolSummary = m.toolCalls
                .map((tc) => `[Tool ${tc.name}]: ${tc.result ? tc.result.slice(0, 300) : 'executed'}`)
                .join('\n');
              return {
                role: m.role,
                content: m.content ? `${m.content}\n\n${toolSummary}` : toolSummary,
              };
            }
            return {
              role: m.role,
              content: m.content,
            };
          });

        let currentUserContent: any = userMessage.content;
        if (filesToSend.length > 0) {
          const contentArray: any[] = [{ type: 'text', text: userMessage.content }];
          for (const f of filesToSend) {
            if (f.dataUrl) {
              contentArray.push({ type: 'image_url', image_url: { url: f.dataUrl } });
            } else if (f.textContent) {
              contentArray.push({
                type: 'text',
                text: `[文件: ${f.name}]\n\`\`\`\n${f.textContent}\n\`\`\``,
              });
            }
          }
          currentUserContent = contentArray;
        }

        const messagesToSend = [
          { role: 'system', content: sessionParams.systemPrompt || DEFAULT_SYSTEM_PROMPT },
          ...historyMessages,
          { role: 'user' as const, content: currentUserContent },
        ];

        const sessionModel = models.find((m) => m.id === activeModelId);
        if (sessionModel?.context_length) {
          let totalTokens = estimateMessagesTokens(messagesToSend);
          while (totalTokens > sessionModel.context_length * 0.9 && messagesToSend.length > 2) {
            messagesToSend.splice(1, 1);
            totalTokens = estimateMessagesTokens(messagesToSend);
          }
        }

        const body: Record<string, any> = {
          model: activeModelId,
          apiType: targetSession.apiType || 'openai-chat',
          messages: messagesToSend,
          stream: sessionParams.stream,
          sessionId,
          temperature: sessionParams.temperature,
          top_p: sessionParams.topP,
          ...(sessionParams.maxTokens > 0 ? { max_tokens: sessionParams.maxTokens } : {}),
          thinking: sessionParams.thinking,
          enableBuiltinTools: sessionParams.enableBuiltinTools,
        };
        if (sessionParams.thinking) {
          body.reasoningEffort = sessionParams.reasoningEffort;
        }

        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.error?.message || `请求失败 (HTTP ${response.status})`);
        }

        if (sessionParams.stream && response.body) {
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          const toolCalls: ToolCall[] = [];

          const promptBaseTokens = estimateMessagesTokens(messagesToSend);
          const updateContent = () => {
            const elapsedSec = Math.max((Date.now() - requestStartAt) / 1000, 0.1);
            const outputToks = estimateTokens(streamContentRef.current + reasoningContentRef.current);
            const liveTokPerSec = outputToks > 0 ? Number((outputToks / elapsedSec).toFixed(1)) : undefined;
            const liveCtxToks = promptBaseTokens + outputToks;

            setSessions((prev) =>
              prev.map((s) => {
                if (s.id !== sessionId) return s;
                const messages = [...s.messages];
                const lastIndex = messages.length - 1;
                if (messages[lastIndex]) {
                  const msg: any = { ...messages[lastIndex] };
                  msg.content = streamContentRef.current;
                  if (toolCalls.length > 0) msg.toolCalls = [...toolCalls];
                  if (reasoningContentRef.current) msg.reasoning_content = reasoningContentRef.current;
                  if (liveTokPerSec !== undefined) msg.tokensPerSecond = liveTokPerSec;
                  msg.contextTokens = liveCtxToks;
                  messages[lastIndex] = msg;
                }
                return { ...s, messages };
              })
            );
          };

          const throttledUpdate = () => {
            if (streamUpdateTimeoutRef.current === null) {
              streamUpdateTimeoutRef.current = window.setTimeout(() => {
                updateContent();
                streamUpdateTimeoutRef.current = null;
              }, 30);
            }
          };

          let buffer = '';
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
              if (!line.startsWith('data: ')) continue;
              const data = line.slice(6);
              if (data === '[DONE]') continue;

              try {
                const parsed = JSON.parse(data);
                const delta = parsed.choices?.[0]?.delta;
                if (!delta) continue;

                if (delta.reasoning_content) {
                  reasoningContentRef.current += delta.reasoning_content;
                  throttledUpdate();
                }
                if (delta.content) {
                  streamContentRef.current += delta.content;
                  throttledUpdate();
                }
                if (delta.tool_calls) {
                  for (const tc of delta.tool_calls) {
                    const idx = tc.index ?? toolCalls.length;
                    let existing = toolCalls.find((item) => item._idx === idx);
                    if (!existing && tc.function?.name) {
                      existing = toolCalls.find((item) => item.name === tc.function.name && !item.status);
                    }
                    if (existing) {
                      if (tc.function?.arguments) existing.arguments += tc.function.arguments;
                      if (tc.function?.name) existing.name = tc.function.name;
                      if (tc.id) existing.id = tc.id;
                    } else {
                      toolCalls.push({
                        id: tc.id || `tc_${idx}`,
                        name: tc.function?.name || '',
                        arguments: tc.function?.arguments || '',
                        _idx: idx,
                      });
                    }
                  }
                  throttledUpdate();
                }
                if ((delta as any).tool_progress) {
                  const tp = (delta as any).tool_progress;
                  const existing = toolCalls.find((item) => item.id === tp.tool_call_id);
                  if (existing) {
                    existing.status = tp.status;
                    if (tp.status === 'completed' && tp.result !== undefined) {
                      existing.result = tp.result;
                    }
                  } else {
                    toolCalls.push({
                      id: tp.tool_call_id,
                      name: tp.name || '',
                      arguments: '',
                      status: tp.status,
                      result: tp.status === 'completed' ? tp.result : undefined,
                      _idx: toolCalls.length,
                    });
                  }
                  throttledUpdate();
                }
              } catch {
                // ignore malformed chunk
              }
            }
          }

          if (streamUpdateTimeoutRef.current !== null) {
            clearTimeout(streamUpdateTimeoutRef.current);
            streamUpdateTimeoutRef.current = null;
          }

          const elapsedSec = Math.max((Date.now() - requestStartAt) / 1000, 0.1);
          const outputToks = estimateTokens(streamContentRef.current + reasoningContentRef.current);
          const tokPerSec = Number((outputToks / elapsedSec).toFixed(1));
          const ctxToks = estimateMessagesTokens(messagesToSend) + outputToks;

          const finalMessages = await new Promise<any[]>((resolve) => {
            setSessions((prev) => {
              const target = prev.find((s) => s.id === sessionId);
              if (!target) {
                resolve([]);
                return prev;
              }
              const messages = [...target.messages];
              const lastIndex = messages.length - 1;
              if (messages[lastIndex]) {
                messages[lastIndex] = {
                  ...messages[lastIndex],
                  content: streamContentRef.current,
                  toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
                  model: activeModelId,
                  apiType: targetSession.apiType || 'openai-chat',
                  tokensPerSecond: tokPerSec,
                  contextTokens: ctxToks,
                  reasoning_content: reasoningContentRef.current || undefined,
                  _isStreaming: undefined,
                };
              }
              resolve(messages);
              return prev.map((s) => (s.id === sessionId ? { ...s, messages } : s));
            });
          });

          if (finalMessages.length > 0) {
            updateSession(sessionId, { messages: finalMessages }).catch(() => {});
          }
          loadSessionFromServer(sessionId).then((data) => {
            if (data?.fileTree && data.fileTree.length > 0) {
              setSessions((prev) =>
                prev.map((s) => (s.id === sessionId ? { ...s, fileTree: data.fileTree } : s))
              );
            }
          });
        } else {
          const data = await response.json();
          const assistantMessage = data.choices?.[0]?.message || {};
          const elapsedSec = Math.max((Date.now() - requestStartAt) / 1000, 0.1);
          const outText = assistantMessage.content || '';
          const outputToks = data.usage?.completion_tokens ?? estimateTokens(outText);
          const tokPerSec = Number((outputToks / elapsedSec).toFixed(1));
          const ctxToks = data.usage?.total_tokens ?? (estimateMessagesTokens(messagesToSend) + outputToks);

          const nonStreamMessages = await new Promise<any[]>((resolve) => {
            setSessions((prev) => {
              const target = prev.find((s) => s.id === sessionId);
              if (!target) {
                resolve([]);
                return prev;
              }
              const messages = [...target.messages];
              const lastIndex = messages.length - 1;
              if (messages[lastIndex]) {
                messages[lastIndex] = {
                  ...messages[lastIndex],
                  content: outText,
                  toolCalls: assistantMessage.tool_calls?.map((tc: any) => ({
                    id: tc.id,
                    name: tc.function?.name || '',
                    arguments: tc.function?.arguments || '',
                  })),
                  model: activeModelId,
                  apiType: targetSession.apiType || 'openai-chat',
                  tokensPerSecond: tokPerSec,
                  contextTokens: ctxToks,
                  usage: data.usage,
                  reasoning_content: assistantMessage.reasoning_content,
                  _isStreaming: undefined,
                };
              }
              resolve(messages);
              return prev.map((s) =>
                s.id === sessionId ? { ...s, messages, updatedAt: Date.now() } : s
              );
            });
          });
          if (nonStreamMessages.length > 0) {
            updateSession(sessionId, { messages: nonStreamMessages }).catch(() => {});
          }
        }
      } catch (err: any) {
        clearTimeout(timeoutId);
        const errorMessage =
          err.name === 'AbortError'
            ? userCancelledRef.current
              ? t('chat.cancelled', '用户取消了响应')
              : `请求超时（${timeoutSec}秒）`
            : err.message || 'Failed to send message';

        const errorMessages = await new Promise<any[]>((resolve) => {
          setSessions((prev) => {
            const target = prev.find((s) => s.id === sessionId);
            if (!target) {
              resolve([]);
              return prev;
            }
            const messages = [...target.messages];
            if (messages.length > 0 && messages[messages.length - 1].role === 'assistant') {
              messages[messages.length - 1] = {
                ...messages[messages.length - 1],
                content: `❌ **错误**: ${errorMessage}`,
                _isStreaming: undefined,
              };
            }
            resolve(messages);
            return prev.map((s) => (s.id === sessionId ? { ...s, messages } : s));
          });
        });

        if (errorMessages.length > 0) {
          updateSession(sessionId, { messages: errorMessages }).catch(() => {});
        }
      } finally {
        setLoading(false);
        setAbortController(null);
        userCancelledRef.current = false;
      }
    },
    [
      input,
      files,
      token,
      currentSession,
      models,
      sessionParams,
      createNewSession,
      navigate,
      setSessions,
      updateSession,
      loadSessionFromServer,
      t,
    ]
  );

  // Dequeue queued message when idle
  useEffect(() => {
    if (!loading && messageQueue.length > 0 && currentSessionId) {
      const next = messageQueue[0];
      setMessageQueue((prev) => prev.slice(1));
      sendMessage(next.input, next.files);
    }
  }, [loading, messageQueue, currentSessionId, sendMessage]);

  const handleSaveEditedMessage = useCallback(async () => {
    if (!currentSession || !editMessageState) return;
    const editedText = editMessageState.content.trim();
    if (!editedText) return;
    const truncatedBefore = currentSession.messages.slice(0, editMessageState.index);
    const originalMsg = currentSession.messages[editMessageState.index];
    setEditMessageState(null);
    await sendMessage(editedText, (originalMsg?.files as UploadedFile[]) || [], truncatedBefore);
  }, [currentSession, editMessageState, sendMessage]);

  const handleResendMessage = useCallback(
    async (message: ChatMessage, index: number) => {
      if (!currentSession || isReadOnly || loading) return;
      const truncatedBefore = currentSession.messages.slice(0, index);
      await sendMessage(message.content, (message.files as UploadedFile[]) || [], truncatedBefore);
    },
    [currentSession, isReadOnly, loading, sendMessage]
  );

  const handleRegenerateAssistant = useCallback(
    async (assistantIndex: number) => {
      if (!currentSession || isReadOnly || loading) return;
      let userIdx = -1;
      for (let i = assistantIndex - 1; i >= 0; i--) {
        if (currentSession.messages[i]?.role === 'user') {
          userIdx = i;
          break;
        }
      }
      if (userIdx === -1) return;
      const userMsg = currentSession.messages[userIdx];
      const truncatedBefore = currentSession.messages.slice(0, userIdx);
      await sendMessage(userMsg.content, (userMsg.files as UploadedFile[]) || [], truncatedBefore);
    },
    [currentSession, isReadOnly, loading, sendMessage]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (loading) {
          handleAddToQueue();
        } else {
          sendMessage();
        }
      }
    },
    [loading, handleAddToQueue, sendMessage]
  );

  const currentModelObj = useMemo(
    () => models.find((m) => m.id === currentSession?.model) || models[0],
    [models, currentSession?.model]
  );

  const hasFileTree = Boolean(
    currentSession && (currentSession as any).fileTree && (currentSession as any).fileTree.length > 0
  );

  return (
    <>
      <GlobalStyles
        styles={{
          ...(theme.palette.mode === 'light'
            ? {
                '.hljs': { color: '#24292e', background: 'transparent' },
              }
            : {
                '.hljs': { background: 'transparent' },
              }),
        }}
      />

      <Box
        sx={{
          display: 'flex',
          flex: 1,
          minHeight: 0,
          width: '100%',
          overflow: 'hidden',
          bgcolor: theme.palette.background.default,
        }}
      >
        {/* Material You MD3 Left Navigation Drawer on Desktop */}
        {!isMobile && (
          <Box
            sx={{
              width: 280,
              flexShrink: 0,
              borderRight: `1px solid ${theme.palette.outlineVariant}`,
              bgcolor: theme.palette.surfaceContainerLow,
              height: '100%',
            }}
          >
            <ChatSidebar
              sessions={sessions as ChatSession[]}
              currentSessionId={currentSessionId}
              onSelectSession={(id) => {
                setCurrentSessionId(id);
                navigate(`/chat/session/${id}`, { replace: true });
              }}
              onCreateSession={handleCreateNewSession}
              onDeleteSession={handleDeleteSession}
              onOpenMenu={(id, anchor) => {
                setSelectedSessionId(id);
                setMenuAnchor(anchor);
              }}
              onOpenSettings={() => setSettingsOpen(true)}
              settingsDisabled={!currentSession || isReadOnly}
            />
          </Box>
        )}

        {/* Main Chat Area */}
        <Box
          sx={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
            minHeight: 0,
            position: 'relative',
          }}
        >
          {/* MD3 Top App Bar */}
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1.5,
              px: { xs: 2, sm: 3 },
              minHeight: 60,
              borderBottom: `1px solid ${theme.palette.outlineVariant}`,
              bgcolor: theme.palette.surfaceContainerLow,
              flexShrink: 0,
            }}
          >
            <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
              <Typography variant="subtitle1" noWrap sx={{ fontWeight: 600, color: 'text.primary', fontSize: '0.975rem' }}>
                {currentSession?.title || t('chat.newSession', '新对话')}
              </Typography>
              {currentSession?.isPublic && (
                <Chip
                  size="small"
                  icon={<Globe2 size={12} />}
                  label={isReadOnly ? '只读公开' : '公开'}
                  sx={{
                    borderRadius: 999,
                    bgcolor: theme.palette.secondaryContainer,
                    color: theme.palette.onSecondaryContainer,
                    border: 'none',
                    fontWeight: 600,
                    fontSize: '0.72rem',
                  }}
                />
              )}
            </Stack>

            <Stack direction="row" spacing={0.75} alignItems="center">
              {isMobile && (
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<Plus size={15} />}
                  onClick={handleCreateNewSession}
                  sx={{
                    borderRadius: 999,
                    boxShadow: 'none',
                    bgcolor: theme.palette.primaryContainer,
                    color: theme.palette.onPrimaryContainer,
                    '&:hover': { bgcolor: theme.palette.primaryContainer, boxShadow: 'none' },
                  }}
                >
                  {t('chat.newSession', '新对话')}
                </Button>
              )}
              <Tooltip title="对话设置">
                <span>
                  <IconButton
                    size="small"
                    onClick={() => setSettingsOpen(true)}
                    disabled={!currentSession || isReadOnly}
                    sx={{
                      borderRadius: 999,
                      '&:hover': { bgcolor: theme.palette.surfaceContainerHigh },
                    }}
                  >
                    <Settings size={18} />
                  </IconButton>
                </span>
              </Tooltip>
              {isMobile && (
                <IconButton
                  size="small"
                  onClick={() => setMobileDrawerOpen(true)}
                  sx={{ borderRadius: 999, '&:hover': { bgcolor: theme.palette.surfaceContainerHigh } }}
                >
                  <MessageSquare size={18} />
                </IconButton>
              )}
            </Stack>
          </Box>

          {/* Messages Scroll Container */}
          <Box
            ref={messageContainerRef}
            onScroll={handleScrollMessages}
            sx={{
              flex: 1,
              minHeight: 0,
              overflowY: 'auto',
              py: 2.5,
            }}
          >
            {sessionFetching ? (
              <Box
                sx={{
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 1.5,
                }}
              >
                <Typography variant="body2" color="text.secondary">
                  正在加载会话...
                </Typography>
              </Box>
            ) : sessionNotFound ? (
              <Box
                sx={{
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  px: 3,
                  textAlign: 'center',
                  gap: 1.5,
                }}
              >
                <Lock size={32} style={{ opacity: 0.4 }} />
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  会话不存在或未公开
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  该分享链接无效，或会话已被设为私密。
                </Typography>
                <Button variant="contained" size="small" onClick={() => navigate('/models')}>
                  返回模型广场
                </Button>
              </Box>
            ) : !currentSession || currentSession.messages.length === 0 ? (
              <Box
                sx={{
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  px: 3,
                  textAlign: 'center',
                }}
              >
                <Box
                  sx={{
                    width: 60,
                    height: 60,
                    borderRadius: 4,
                    bgcolor: theme.palette.primaryContainer,
                    color: theme.palette.onPrimaryContainer,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    mb: 2,
                  }}
                >
                  <Sparkles size={28} />
                </Box>
                <Typography variant="h5" sx={{ fontWeight: 700, mb: 1 }}>
                  {user ? `你好，${user.username}` : 'Phantom Mock Chat'}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 460, mb: 3 }}>
                  选择模型并输入消息开始对话，支持深度思考、工具调用、代码工作区与文件上传。
                </Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap" justifyContent="center" useFlexGap>
                  {[
                    '帮我写一个 React 响应式卡片组件',
                    '解释一下这段代码的优化空间',
                    '用 Python 写一个异步爬虫示例',
                  ].map((prompt) => (
                    <Chip
                      key={prompt}
                      label={prompt}
                      onClick={() => setInput(prompt)}
                      sx={{
                        cursor: 'pointer',
                        borderRadius: 3,
                        height: 36,
                        px: 0.5,
                        bgcolor: theme.palette.surfaceContainerLow,
                        border: `1px solid ${theme.palette.outlineVariant}`,
                        '&:hover': {
                          bgcolor: theme.palette.secondaryContainer,
                          color: theme.palette.onSecondaryContainer,
                          borderColor: 'transparent',
                        },
                      }}
                    />
                  ))}
                </Stack>
              </Box>
            ) : (
              <Box sx={{ maxWidth: 780, mx: 'auto', width: '100%' }}>
                {currentSession.messages.map((message, index) => {
                  const msgModelId = message.model || currentModelObj?.id;
                  const msgModelObj = models.find((m) => m.id === msgModelId);
                  return (
                    <MessageBubble
                      key={`${message.timestamp}-${index}`}
                      message={message}
                      fallbackModel={currentModelObj?.id}
                      fallbackIcon={msgModelObj?.icon}
                      isLoading={loading}
                      isLastMessage={index === currentSession.messages.length - 1}
                      isReadOnly={isReadOnly}
                      isPublicSession={Boolean(currentSession.isPublic)}
                      onCopy={() => handleCopyMessage(message.content)}
                      onDelete={() => handleDeleteMessage(index)}
                      onEdit={() => setEditMessageState({ index, content: message.content })}
                      onResend={() => handleResendMessage(message, index)}
                      onRegenerate={() => handleRegenerateAssistant(index)}
                      onFork={() => handleForkSession(index)}
                      onImagePreview={(url) => setImagePreviewUrl(url)}
                      onInfo={() => setMessageInfo(message)}
                    />
                  );
                })}
              </Box>
            )}
          </Box>

          {/* MD3 Tonal Mini-FAB Jump to bottom */}
          {!isUserNearBottom && currentSession && currentSession.messages.length > 0 && (
            <Box sx={{ position: 'absolute', right: 24, bottom: 168, zIndex: 5 }}>
              <IconButton
                onClick={() => scrollToBottom('smooth')}
                sx={{
                  width: 40,
                  height: 40,
                  borderRadius: 3,
                  bgcolor: theme.palette.secondaryContainer,
                  color: theme.palette.onSecondaryContainer,
                  boxShadow: 2,
                  '&:hover': { bgcolor: theme.palette.secondaryContainer, filter: 'brightness(0.95)' },
                }}
              >
                <ArrowDown size={18} />
              </IconButton>
            </Box>
          )}

          {/* Context Warning */}
          {currentSession && (
            <Box sx={{ maxWidth: 920, width: '100%', mx: 'auto' }}>
              <ContextWarningBar
                messages={currentSession.messages}
                contextLength={currentModelObj?.context_length}
                onCompress={handleCompress}
                compressing={compressing}
              />
            </Box>
          )}

          {error && (
            <Box sx={{ maxWidth: 920, width: '100%', mx: 'auto', px: { xs: 1.5, sm: 3 }, mb: 1 }}>
              <Alert severity="error" onClose={() => setError('')} sx={{ borderRadius: 3 }}>
                {error}
              </Alert>
            </Box>
          )}

          {/* Composer or Read-Only Banner with Fork Button */}
          {isReadOnly ? (
            <Box sx={{ px: 3, pb: 2.5, maxWidth: 780, width: '100%', mx: 'auto' }}>
              <Alert
                severity="info"
                icon={<Lock size={18} />}
                sx={{ borderRadius: 3, alignItems: 'center' }}
                action={
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={<GitFork size={14} />}
                    disabled={forking}
                    onClick={() => handleForkSession()}
                  >
                    {forking ? '正在 Fork...' : 'Fork 会话'}
                  </Button>
                }
              >
                这是公开分享的只读会话，可点击右侧 Fork 一份到你的账号继续对话。
              </Alert>
            </Box>
          ) : (
            <ChatComposer
              input={input}
              onInputChange={setInput}
              files={files}
              onChooseFiles={handleChooseFiles}
              onRemoveFile={(id) => setFiles((prev) => prev.filter((f) => f.id !== id))}
              onSend={() => sendMessage()}
              onAddToQueue={handleAddToQueue}
              onPause={handlePauseStream}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              loading={loading}
              isReadOnly={isReadOnly}
              queueLength={messageQueue.length}
              currentModelName={currentModelObj?.id || ''}
              currentModelIcon={currentModelObj?.icon}
              currentModelApiType={currentModelObj?.api_type}
              onOpenModelMenu={(anchor) => setModelAnchor(anchor)}
              currentApiType={currentSession?.apiType || 'openai-chat'}
              onOpenApiTypeMenu={(anchor) => setApiTypeAnchor(anchor)}
              stream={sessionParams.stream}
              onToggleStream={() => handleUpdateParams({ ...sessionParams, stream: !sessionParams.stream })}
              thinking={sessionParams.thinking}
              onToggleThinking={() => handleUpdateParams({ ...sessionParams, thinking: !sessionParams.thinking })}
              reasoningEffort={sessionParams.reasoningEffort}
              onOpenReasoningMenu={(anchor) => setReasoningAnchor(anchor)}
              enableBuiltinTools={sessionParams.enableBuiltinTools}
              onToggleBuiltinTools={() =>
                handleUpdateParams({
                  ...sessionParams,
                  enableBuiltinTools: !sessionParams.enableBuiltinTools,
                })
              }
            />
          )}
        </Box>

        {/* Workspace Panel (when session has files) */}
        {hasFileTree && currentSession && (
          <Box sx={{ display: { xs: 'none', lg: 'flex' }, flexShrink: 0, height: '100%' }}>
            <Box
              onMouseDown={handleWorkspaceResizeStart}
              sx={{
                width: 4,
                cursor: 'col-resize',
                bgcolor: theme.palette.outlineVariant,
                '&:hover': { bgcolor: theme.palette.primary.main },
                transition: 'background-color 0.15s',
              }}
            />
            <Box sx={{ width: workspaceWidth, height: '100%', overflow: 'hidden' }}>
              <WorkspacePanel
                fileTree={(currentSession as any).fileTree || []}
                sessionId={currentSession.id}
                onFileTreeChange={(newTree) => {
                  setSessions((prev) =>
                    prev.map((s) => (s.id === currentSession.id ? { ...s, fileTree: newTree } : s))
                  );
                }}
              />
            </Box>
          </Box>
        )}

      </Box>

      {/* Mobile Session Drawer */}
      <Drawer
        anchor="right"
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        PaperProps={{ sx: { width: '85%', maxWidth: 320 } }}
      >
        <ChatSidebar
          sessions={sessions as ChatSession[]}
          currentSessionId={currentSessionId}
          onSelectSession={(id) => {
            setCurrentSessionId(id);
            navigate(`/chat/session/${id}`, { replace: true });
            setMobileDrawerOpen(false);
          }}
          onCreateSession={handleCreateNewSession}
          onDeleteSession={handleDeleteSession}
          onOpenMenu={(id, anchor) => {
            setSelectedSessionId(id);
            setMenuAnchor(anchor);
          }}
        />
      </Drawer>

      {/* Model Selector Menu with ModelIcon + Name */}
      <Menu
        anchorEl={modelAnchor}
        open={Boolean(modelAnchor)}
        onClose={() => setModelAnchor(null)}
        PaperProps={{ sx: { maxHeight: 380, minWidth: 260 } }}
      >
        {models.map((m) => (
          <MenuItem
            key={m.id}
            selected={m.id === currentSession?.model}
            onClick={() => {
              if (currentSession) {
                updateSession(currentSession.id, { model: m.id });
              }
              setModelAnchor(null);
            }}
            sx={{ gap: 1.25, py: 0.85 }}
          >
            <ModelIcon modelId={m.id} icon={m.icon} apiType={m.api_type} size={22} />
            <Stack sx={{ minWidth: 0, flex: 1 }}>
              <Typography variant="body2" noWrap sx={{ fontWeight: 600, fontSize: '0.82rem' }}>
                {m.id}
              </Typography>
              {m.description && (
                <Typography variant="caption" color="text.secondary" noWrap>
                  {m.description}
                </Typography>
              )}
            </Stack>
          </MenuItem>
        ))}
      </Menu>

      {/* Endpoint Format Selector Menu */}
      <Menu
        anchorEl={apiTypeAnchor}
        open={Boolean(apiTypeAnchor)}
        onClose={() => setApiTypeAnchor(null)}
        PaperProps={{ sx: { minWidth: 220 } }}
      >
        {API_TYPES.map((ep) => (
          <MenuItem
            key={ep.value}
            selected={ep.value === (currentSession?.apiType || 'openai-chat')}
            onClick={() => {
              if (currentSession) {
                updateSession(currentSession.id, { apiType: ep.value });
              }
              setApiTypeAnchor(null);
            }}
          >
            <Typography variant="body2" sx={{ fontWeight: 500, fontSize: '0.82rem' }}>
              {ep.label}
            </Typography>
          </MenuItem>
        ))}
      </Menu>

      {/* Reasoning Effort Selector Menu */}
      <Menu
        anchorEl={reasoningAnchor}
        open={Boolean(reasoningAnchor)}
        onClose={() => setReasoningAnchor(null)}
        PaperProps={{ sx: { minWidth: 180 } }}
      >
        {[
          { value: 'low', label: 'Low（快速）' },
          { value: 'medium', label: 'Medium（均衡）' },
          { value: 'high', label: 'High（深度）' },
          { value: 'max', label: 'Max（极限）' },
        ].map((opt) => (
          <MenuItem
            key={opt.value}
            selected={opt.value === sessionParams.reasoningEffort}
            onClick={() => {
              handleUpdateParams({
                ...sessionParams,
                reasoningEffort: opt.value as ChatSessionParams['reasoningEffort'],
              });
              setReasoningAnchor(null);
            }}
          >
            <Typography variant="body2" sx={{ fontWeight: 500, fontSize: '0.82rem' }}>
              {opt.label}
            </Typography>
          </MenuItem>
        ))}
      </Menu>

      {/* Session Context Menu */}
      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={() => setMenuAnchor(null)}
      >
        <MenuItem
          onClick={() => {
            const target = sessions.find((s) => s.id === selectedSessionId);
            setRenameTitle(target?.title || '');
            setRenameDialogOpen(true);
            setMenuAnchor(null);
          }}
        >
          <Edit3 size={15} style={{ marginRight: 8 }} />
          重命名
        </MenuItem>
        <MenuItem
          onClick={async () => {
            if (selectedSessionId) {
              const target = sessions.find((s) => s.id === selectedSessionId);
              await updateSession(selectedSessionId, { isPublic: !target?.isPublic });
            }
            setMenuAnchor(null);
          }}
        >
          <Globe2 size={15} style={{ marginRight: 8 }} />
          切换公开状态
        </MenuItem>
        <Divider />
        <MenuItem
          sx={{ color: 'error.main' }}
          onClick={() => {
            if (selectedSessionId) handleDeleteSession(selectedSessionId);
            setMenuAnchor(null);
          }}
        >
          <Trash2 size={15} style={{ marginRight: 8 }} />
          删除会话
        </MenuItem>
      </Menu>

      {/* Session Settings Dialog */}
      <ChatSettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        params={sessionParams}
        onChange={handleUpdateParams}
      />

      {/* Rename Session Dialog */}
      <Dialog open={renameDialogOpen} onClose={() => setRenameDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>重命名会话</DialogTitle>
        <DialogContent>
          <TextField
            fullWidth
            autoFocus
            value={renameTitle}
            onChange={(e) => setRenameTitle(e.target.value)}
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setRenameDialogOpen(false)}>取消</Button>
          <Button
            variant="contained"
            onClick={async () => {
              if (selectedSessionId && renameTitle.trim()) {
                await updateSession(selectedSessionId, { title: renameTitle.trim() });
              }
              setRenameDialogOpen(false);
            }}
          >
            保存
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit Message Dialog */}
      <Dialog
        open={Boolean(editMessageState)}
        onClose={() => setEditMessageState(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 600 }}>编辑消息</DialogTitle>
        <DialogContent>
          <TextField
            fullWidth
            multiline
            minRows={4}
            maxRows={12}
            value={editMessageState?.content || ''}
            onChange={(e) =>
              setEditMessageState((prev) => (prev ? { ...prev, content: e.target.value } : null))
            }
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setEditMessageState(null)}>取消</Button>
          <Button variant="contained" onClick={handleSaveEditedMessage}>
            保存
          </Button>
        </DialogActions>
      </Dialog>

      {/* Message Info Dialog */}
      <Dialog open={Boolean(messageInfo)} onClose={() => setMessageInfo(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 600 }}>消息详情</DialogTitle>
        <DialogContent>
          {messageInfo && (
            <Stack spacing={1} sx={{ mt: 1 }}>
              <Typography variant="body2">模型: {messageInfo.model || '-'}</Typography>
              <Typography variant="body2">
                时间: {new Date(messageInfo.timestamp).toLocaleString()}
              </Typography>
              {messageInfo.usage && (
                <>
                  <Typography variant="body2">Prompt Tokens: {messageInfo.usage.prompt_tokens}</Typography>
                  <Typography variant="body2">
                    Completion Tokens: {messageInfo.usage.completion_tokens}
                  </Typography>
                  <Typography variant="body2">Total Tokens: {messageInfo.usage.total_tokens}</Typography>
                </>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMessageInfo(null)}>关闭</Button>
        </DialogActions>
      </Dialog>

      {/* Image Preview Dialog */}
      <Dialog open={Boolean(imagePreviewUrl)} onClose={() => setImagePreviewUrl(null)} maxWidth="md">
        {imagePreviewUrl && (
          <Box
            component="img"
            src={imagePreviewUrl}
            alt="Preview"
            sx={{ maxWidth: '100%', maxHeight: '85vh', display: 'block' }}
          />
        )}
      </Dialog>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={2000}
        onClose={() => setSnackbar({ open: false, message: '' })}
        message={snackbar.message}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </>
  );
}
