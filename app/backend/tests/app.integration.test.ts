import express from 'express';
import cookieParser from 'cookie-parser';
import { createHmac } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/app.ts';
import { parseEnvironment } from '../src/config/environment.ts';
import { createLogger } from '../src/shared/logging/logger.ts';
import { errorHandler } from '../src/shared/middleware/error.middleware.ts';
import { requestContext } from '../src/shared/middleware/request-context.middleware.ts';
import { validateRequest } from '../src/shared/middleware/validation.middleware.ts';
import { sendSuccess } from '../src/shared/http/response.ts';
import { ApplicationError } from '../src/shared/errors/application.error.ts';

const origin = 'http://localhost:3000';
const config = parseEnvironment({
  NODE_ENV: 'test',
  WEB_ORIGIN: origin,
  COOKIE_SECRET: 'test-only-cookie-secret-at-least-32-characters',
  DATABASE_URL: 'postgresql://localhost:5432/pet_shop_test',
  LOG_LEVEL: 'silent',
});
const logger = createLogger('silent');
const app = createApp(config, logger);

describe('API foundation', () => {
  it('returns a minimal health envelope with security headers and a generated request ID', async () => {
    const response = await request(app)
      .get('/api/v1/health')
      .set('X-Request-ID', 'untrusted-id');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      data: { status: 'ok' },
      meta: null,
    });
    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });
  it('provides a consistent not-found response', async () => {
    const response = await request(app).get(
      '/api/v1/missing?token=private-value',
    );
    expect(response.status).toBe(404);
    expect(response.body.error.requestId).toBe(
      response.headers['x-request-id'],
    );
    expect(JSON.stringify(response.body)).not.toContain('private-value');
  });
  it('allows credentialed CORS for configured origins and rejects others', async () => {
    const allowed = await request(app)
      .get('/api/v1/health')
      .set('Origin', origin);
    expect(allowed.headers['access-control-allow-origin']).toBe(origin);
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');
    const denied = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://untrusted.example');
    expect(denied.status).toBe(403);
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });
  it('handles preflight', async () => {
    const response = await request(app)
      .options('/api/v1/health')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST');
    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-headers']).toContain(
      'Idempotency-Key',
    );
  });
  it.each(['post', 'put', 'patch', 'delete'] as const)(
    'blocks %s mutations without a trusted origin',
    async (method) => {
      const response = await request(app)[method]('/api/v1/missing');
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('ORIGIN_FORBIDDEN');
    },
  );
  it('rejects cross-site browser mutations even with an allowed origin', async () => {
    const response = await request(app)
      .post('/api/v1/missing')
      .set('Origin', origin)
      .set('Sec-Fetch-Site', 'cross-site');
    expect(response.status).toBe(403);
  });
  it('maps invalid JSON and body limits to safe errors', async () => {
    const invalid = await request(app)
      .post('/api/v1/missing')
      .set('Origin', origin)
      .set('Content-Type', 'application/json')
      .send('{"secret":');
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('INVALID_JSON');
    const large = await request(app)
      .post('/api/v1/missing')
      .set('Origin', origin)
      .send({ content: 'x'.repeat(20000) });
    expect(large.status).toBe(413);
    expect(large.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
  it('does not log raw paths, headers, query strings, or request bodies', async () => {
    const lines: string[] = [];
    const loggingApp = createApp(
      config,
      createLogger('info', (line) => lines.push(line)),
    );
    await request(loggingApp)
      .post('/api/v1/private-value?token=private-value')
      .set('Origin', origin)
      .set('Authorization', 'Bearer private-value')
      .send({ password: 'private-value' });
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join('\n')).not.toContain('private-value');
    expect(lines.map((line) => JSON.parse(line))).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          method: 'POST',
          route: 'unmatched',
          status: 404,
        }),
      ]),
    );
  });
});

describe('validation and error boundary', () => {
  const harness = express();
  harness.use(requestContext(logger), express.json());
  harness.post(
    '/validate',
    validateRequest(z.object({ quantity: z.number().int().positive() })),
    (_request, response) =>
      sendSuccess(response, response.locals.validated.body),
  );
  harness.get('/application', () => {
    throw new ApplicationError(409, 'STOCK_CONFLICT', 'Stock changed.');
  });
  harness.get('/unknown', async () => {
    throw new Error('private SQL details');
  });
  harness.use(errorHandler(logger));
  it('returns field validation errors and accepts parsed input', async () => {
    const invalid = await request(harness)
      .post('/validate')
      .send({ quantity: 0 });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.fields.quantity).toHaveLength(1);
    const valid = await request(harness)
      .post('/validate')
      .send({ quantity: 2, ignored: true });
    expect(valid.body.data).toEqual({ quantity: 2 });
  });
  it('maps application failures and hides unexpected failures', async () => {
    expect((await request(harness).get('/application')).status).toBe(409);
    const response = await request(harness).get('/unknown');
    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(response.body)).not.toContain('SQL');
  });
});

describe('signed cookie boundary', () => {
  it('parses valid signed cookies and rejects tampering', async () => {
    const harness = express();
    harness.use(cookieParser(config.COOKIE_SECRET));
    harness.get('/cookie', (incoming, outgoing) => {
      outgoing.json({ value: incoming.signedCookies.session });
    });
    const signature = createHmac('sha256', config.COOKIE_SECRET)
      .update('test-value')
      .digest('base64')
      .replace(/=+$/, '');
    const valid = await request(harness)
      .get('/cookie')
      .set(
        'Cookie',
        'session=' + encodeURIComponent('s:test-value.' + signature),
      );
    expect(valid.body.value).toBe('test-value');
    const invalid = await request(harness)
      .get('/cookie')
      .set('Cookie', 'session=' + encodeURIComponent('s:changed.' + signature));
    expect(invalid.body.value).toBe(false);
  });
});
