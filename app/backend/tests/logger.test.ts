import { describe, expect, it } from 'vitest';
import { createLogger } from '../src/shared/logging/logger.ts';
describe('structured logging', () => {
  it('redacts sensitive fields recursively and removes error internals', () => {
    const lines: string[] = [];
    const logger = createLogger('debug', (line) => lines.push(line));
    logger.info(
      {
        password: 'secret-value',
        nested: { refreshToken: 'secret-value', email: 'secret-value' },
        users: [{ otp: 'secret-value' }],
        error: new Error('secret-value'),
        requestId: 'safe-id',
      },
      'Test event',
    );
    expect(lines[0]).not.toContain('secret-value');
    expect(JSON.parse(lines[0]!)).toMatchObject({
      level: 'info',
      requestId: 'safe-id',
      nested: { refreshToken: '[REDACTED]' },
    });
  });
  it('respects log levels', () => {
    const lines: string[] = [];
    const logger = createLogger('warn', (line) => lines.push(line));
    logger.info({}, 'Hidden');
    logger.warn({}, 'Visible');
    expect(lines).toHaveLength(1);
    createLogger('silent', (line) => lines.push(line)).error({}, 'Hidden');
    expect(lines).toHaveLength(1);
  });
});
