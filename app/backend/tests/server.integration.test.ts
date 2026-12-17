import { once } from 'node:events';
import { get } from 'node:http';
import express from 'express';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { parseEnvironment } from '../src/config/environment.ts';
import { createLogger } from '../src/shared/logging/logger.ts';
import { startServer } from '../src/server-lifecycle.ts';

describe('server lifecycle', () => {
  it('allows an active request to finish during shutdown', async () => {
    const config = parseEnvironment({
      WEB_ORIGIN: 'http://localhost:3000',
      COOKIE_SECRET: 'test-only-cookie-secret-at-least-32-characters',
      DATABASE_URL: 'postgresql://localhost:5432/pet_shop_test',
    });
    const app = express();
    let finishResponse = () => {};
    let notifyStarted = () => {};
    const started = new Promise<void>((resolve) => {
      notifyStarted = resolve;
    });
    app.get('/slow', (_request, response) => {
      finishResponse = () => response.end('done');
      notifyStarted();
    });
    const { server, shutdown } = startServer(
      app,
      { ...config, API_PORT: 0 },
      createLogger('silent'),
    );
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string')
      throw new Error('Expected TCP address.');
    const completed = new Promise<string>((resolve, reject) => {
      const outgoing = get(
        'http://localhost:' + address.port + '/slow',
        (response) => {
          let body = '';
          response.setEncoding('utf8');
          response.on('data', (chunk: string) => {
            body += chunk;
          });
          response.on('end', () => resolve(body));
        },
      );
      outgoing.on('error', reject);
    });
    try {
      await started;
      const closed = once(server, 'close');
      shutdown();
      finishResponse();
      expect(await completed).toBe('done');
      await closed;
    } finally {
      finishResponse();
      shutdown();
    }
  });
  it('starts and drains the HTTP server, removing signal listeners', async () => {
    const config = parseEnvironment({
      WEB_ORIGIN: 'http://localhost:3000',
      COOKIE_SECRET: 'test-only-cookie-secret-at-least-32-characters',
      DATABASE_URL: 'postgresql://localhost:5432/pet_shop_test',
      LOG_LEVEL: 'silent',
    });
    const logger = createLogger('silent');
    const before = process.listenerCount('SIGTERM');
    const { server, shutdown } = startServer(
      createApp(config, logger),
      { ...config, API_PORT: 0 },
      logger,
    );
    try {
      await once(server, 'listening');
      expect(server.listening).toBe(true);
      expect(process.listenerCount('SIGTERM')).toBe(before + 1);
    } finally {
      const closed = once(server, 'close');
      shutdown();
      shutdown();
      await closed;
    }
    expect(server.listening).toBe(false);
    expect(process.listenerCount('SIGTERM')).toBe(before);
  });
});
