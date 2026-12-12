import { EventEmitter } from 'events';

export type LogLevel = 'info' | 'warn' | 'error';

export interface LogEntry {
  id: string;
  timestamp: number;
  level: LogLevel;
  message: string;
}

export interface ErrorEventEntry {
  id: string;
  timestamp: number;
  source: string;
  message: string;
  stack?: string;
  method?: string;
  path?: string;
  model?: string;
  userId?: string;
  requestId?: string;
  upstreamStatus?: number;
  upstreamBody?: string;
  requestPayload?: string;
  hasRequestPayload?: boolean;
}

const MAX_LOGS = 1000;
const MAX_ERRORS = 300;

const logBuffer: LogEntry[] = [];
const errorBuffer: ErrorEventEntry[] = [];
const logEmitter = new EventEmitter();
logEmitter.setMaxListeners(100);

let seq = 0;
let consoleHooked = false;

const LOG_LEVEL_WEIGHT: Record<LogLevel | 'debug', number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

function getMinLogWeight(): number {
  const env = (process.env.LOG_LEVEL || 'info').toLowerCase();
  if (env in LOG_LEVEL_WEIGHT) {
    return LOG_LEVEL_WEIGHT[env as keyof typeof LOG_LEVEL_WEIGHT];
  }
  return LOG_LEVEL_WEIGHT.info;
}

const NOISY_INFO_PATTERNS = [
  /^\[Storage\]\s+(Reloading all caches|All caches reloaded|Loaded \d+)/i,
  /^\[Cache\]\s+/i,
];

function isNoisyRoutineLog(msg: string): boolean {
  return NOISY_INFO_PATTERNS.some((re) => re.test(msg));
}

/** Redact sensitive tokens/keys from log strings */
export function redactSecrets(input: string): string {
  if (!input) return input;
  return input
    .replace(/(Bearer\s+)[A-Za-z0-9._\-+/=]{8,}/gi, '$1***')
    .replace(/([?&](?:key|api_key|token)=)[^&\s"']+/gi, '$1***')
    .replace(/(sk-[A-Za-z0-9_-]{8,})/g, 'sk-***')
    .replace(/(re_[A-Za-z0-9_-]{8,})/g, 're_***')
    .replace(/("x-goog-api-key"\s*:\s*")[^"]+"/gi, '$1***"')
    .replace(/("x-api-key"\s*:\s*")[^"]+"/gi, '$1***"')
    .replace(/("authorization"\s*:\s*")[^"]+"/gi, '$1***"');
}

function formatArgs(args: any[]): string {
  return redactSecrets(
    args
      .map((a) => {
        if (a instanceof Error) {
          return a.stack || a.message;
        }
        if (typeof a === 'string') return a;
        try {
          return JSON.stringify(a);
        } catch {
          return String(a);
        }
      })
      .join(' ')
  );
}

export function appendLog(level: LogLevel, message: string): LogEntry {
  const entry: LogEntry = {
    id: `log_${Date.now()}_${++seq}`,
    timestamp: Date.now(),
    level,
    message: redactSecrets(message),
  };
  logBuffer.push(entry);
  if (logBuffer.length > MAX_LOGS) {
    logBuffer.splice(0, logBuffer.length - MAX_LOGS);
  }
  logEmitter.emit('log', entry);
  return entry;
}

export function recordErrorEvent(input: Omit<ErrorEventEntry, 'id' | 'timestamp'>): ErrorEventEntry {
  const entry: ErrorEventEntry = {
    id: `err_${Date.now()}_${++seq}`,
    timestamp: Date.now(),
    source: input.source || 'backend',
    message: redactSecrets(input.message || 'Unknown error'),
    stack: input.stack ? redactSecrets(input.stack) : undefined,
    method: input.method,
    path: input.path,
    model: input.model,
    userId: input.userId,
    requestId: input.requestId,
    upstreamStatus: input.upstreamStatus,
    upstreamBody: input.upstreamBody ? redactSecrets(input.upstreamBody).slice(0, 4000) : undefined,
    requestPayload: input.requestPayload ? redactSecrets(input.requestPayload).slice(0, 512 * 1024) : undefined,
    hasRequestPayload: Boolean(input.requestPayload),
  };
  errorBuffer.unshift(entry);
  if (errorBuffer.length > MAX_ERRORS) {
    errorBuffer.length = MAX_ERRORS;
  }
  const { requestPayload: _omit, ...publicEntry } = entry;
  logEmitter.emit('error_event', publicEntry);
  return publicEntry;
}

export function getRecentLogs(limit = 200, level?: string): LogEntry[] {
  const filtered =
    level && level !== 'all' ? logBuffer.filter((l) => l.level === level) : logBuffer;
  return filtered.slice(-Math.min(Math.max(limit, 1), MAX_LOGS));
}

export function clearLogs(): void {
  logBuffer.length = 0;
}

export function getErrorEvents(limit = 100): ErrorEventEntry[] {
  return errorBuffer
    .slice(0, Math.min(Math.max(limit, 1), MAX_ERRORS))
    .map(({ requestPayload, ...rest }) => ({
      ...rest,
      hasRequestPayload: Boolean(requestPayload),
    }));
}

export function getErrorPayloadById(id: string): string | undefined {
  return errorBuffer.find((e) => e.id === id)?.requestPayload;
}

export function clearErrorEvents(): void {
  errorBuffer.length = 0;
}

export function subscribeLogs(
  onLog: (entry: LogEntry) => void,
  onErrorEvent?: (entry: ErrorEventEntry) => void
): () => void {
  logEmitter.on('log', onLog);
  if (onErrorEvent) {
    logEmitter.on('error_event', onErrorEvent);
  }
  return () => {
    logEmitter.off('log', onLog);
    if (onErrorEvent) {
      logEmitter.off('error_event', onErrorEvent);
    }
  };
}

export function installConsoleCapture(): void {
  if (consoleHooked) return;
  consoleHooked = true;

  const origLog = console.log.bind(console);
  const origWarn = console.warn.bind(console);
  const origError = console.error.bind(console);

  console.log = (...args: any[]) => {
    const msg = formatArgs(args);
    const minWeight = getMinLogWeight();
    if (minWeight > LOG_LEVEL_WEIGHT.info) return;
    if (minWeight > LOG_LEVEL_WEIGHT.debug && isNoisyRoutineLog(msg)) return;
    origLog(...args);
    appendLog('info', msg);
  };

  console.warn = (...args: any[]) => {
    if (getMinLogWeight() > LOG_LEVEL_WEIGHT.warn) return;
    origWarn(...args);
    appendLog('warn', formatArgs(args));
  };

  console.error = (...args: any[]) => {
    origError(...args);
    const msg = formatArgs(args);
    appendLog('error', msg);
    const errObj = args.find((a) => a instanceof Error) as Error | undefined;
    if (errObj) {
      recordErrorEvent({
        source: 'console.error',
        message: errObj.message || msg,
        stack: errObj.stack,
      });
    }
  };
}
