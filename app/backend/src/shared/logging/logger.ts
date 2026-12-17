type LogLevel = 'debug' | 'info' | 'warn' | 'error';
type LogFields = Record<string, unknown>;
export interface Logger {
  debug: (fields: LogFields, message: string) => void;
  info: (fields: LogFields, message: string) => void;
  warn: (fields: LogFields, message: string) => void;
  error: (fields: LogFields, message: string) => void;
}
const priorities = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };
const sensitiveKey =
  /password|secret|token|authorization|cookie|otp|mobile|phone|email|address|body|query|headers/i;

function redact(value: unknown, key = ''): unknown {
  if (sensitiveKey.test(key)) return '[REDACTED]';
  if (value instanceof Error) return { name: value.name };
  if (Array.isArray(value)) return value.map((item) => redact(item));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([name, field]) => [name, redact(field, name)]),
    );
  }
  return value;
}

/** Messages must be static event descriptions; put variable values in structured fields. */
export function createLogger(
  level: keyof typeof priorities,
  write: (line: string) => void = (line) => process.stdout.write(line + '\n'),
): Logger {
  const log = (severity: LogLevel, fields: LogFields, message: string) => {
    if (priorities[severity] < priorities[level]) return;
    write(
      JSON.stringify({
        ...(redact(fields) as LogFields),
        time: new Date().toISOString(),
        level: severity,
        message,
      }),
    );
  };
  return {
    debug: (fields, message) => log('debug', fields, message),
    info: (fields, message) => log('info', fields, message),
    warn: (fields, message) => log('warn', fields, message),
    error: (fields, message) => log('error', fields, message),
  };
}
