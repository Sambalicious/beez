import { describe, expect, it } from 'vitest';
import { createServer } from 'node:http';
import { chmodSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { redactUrlCredentials } from '../src/ai/config';
import { createApp } from '../src/server';
import { createTestContext, requestJson } from './helpers';

describe('API transport security (SEC-001)', () => {
  it('rejects a cross-origin text/plain POST and creates no workspace', async () => {
    const ctx = await createTestContext();
    try {
      const res = await ctx.app.request('/v1/workspaces', {
        method: 'POST',
        headers: { origin: 'https://evil.example', 'content-type': 'text/plain' },
        body: JSON.stringify({ name: 'csrf-created', why: 'Cross-site request.' }),
      });
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({
        error: {
          code: 'PATH_FORBIDDEN',
          message: 'Request origin is not allowed.',
          details: null,
        },
      });
      const list = await requestJson(ctx.app, '/v1/workspaces');
      expect(list.body.workspaces).toEqual([]);
    } finally {
      await ctx.cleanup();
    }
  });

  it('rejects non-local Host headers and allows localhost hosts', async () => {
    const ctx = await createTestContext();
    try {
      const rejected = await ctx.app.request('/v1/workspaces', {
        headers: { host: 'attacker.example:3141' },
      });
      expect(rejected.status).toBe(403);
      expect(await rejected.json()).toEqual({
        error: {
          code: 'PATH_FORBIDDEN',
          message: 'Request host is not allowed.',
          details: null,
        },
      });

      for (const host of ['127.0.0.1:3141', 'localhost:5173', 'LOCALHOST']) {
        const accepted = await ctx.app.request('/v1/workspaces', { headers: { host } });
        expect(accepted.status, host).toBe(200);
      }
    } finally {
      await ctx.cleanup();
    }
  });

  it('rejects null and non-local origins and accepts local origins', async () => {
    const ctx = await createTestContext();
    try {
      const nullOrigin = await ctx.app.request('/v1/workspaces', {
        method: 'POST',
        headers: { origin: 'null', 'content-type': 'application/json' },
        body: '{}',
      });
      expect(nullOrigin.status).toBe(403);
      expect(((await nullOrigin.json()) as any).error.code).toBe('PATH_FORBIDDEN');

      const badOrigin = await ctx.app.request('/v1/workspaces', {
        headers: { origin: 'https://evil.example' },
      });
      expect(badOrigin.status).toBe(403);

      for (const origin of [
        'http://127.0.0.1:5173',
        'http://localhost:5173',
        'http://[::1]:5173',
      ]) {
        const accepted = await ctx.app.request('/v1/workspaces', { headers: { origin } });
        expect(accepted.status, origin).toBe(200);
      }

      const created = await ctx.app.request('/v1/workspaces', {
        method: 'POST',
        headers: { origin: 'http://127.0.0.1:5173', 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Local Origin', why: 'Same-origin dev request.' }),
      });
      expect(created.status).toBe(201);
    } finally {
      await ctx.cleanup();
    }
  });

  it('requires application/json for non-empty bodies and accepts charset parameters', async () => {
    const ctx = await createTestContext();
    try {
      const plain = await ctx.app.request('/v1/workspaces', {
        method: 'POST',
        headers: { 'content-type': 'text/plain' },
        body: JSON.stringify({ name: 'Plain', why: 'Should be rejected.' }),
      });
      expect(plain.status).toBe(400);
      expect(await plain.json()).toEqual({
        error: {
          code: 'INVALID_JSON',
          message: 'Request body must be valid JSON.',
          details: null,
        },
      });

      const charset = await ctx.app.request('/v1/workspaces', {
        method: 'POST',
        headers: { 'content-type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ name: 'Charset OK', why: 'Valid JSON with charset.' }),
      });
      expect(charset.status).toBe(201);
    } finally {
      await ctx.cleanup();
    }
  });

  it('keeps empty-body POSTs working without Content-Type', async () => {
    const ctx = await createTestContext({ withStub: true });
    try {
      const aiTest = await ctx.app.request('/v1/ai/test', { method: 'POST' });
      expect(aiTest.status).toBe(200);

      const created = await requestJson(ctx.app, '/v1/workspaces', {
        method: 'POST',
        body: { name: 'Quiz Host', why: 'Check empty complete bodies.' },
      });
      expect(created.status).toBe(201);
      const workspaceId = created.body.workspace.id;
      const complete = await ctx.app.request(
        `/v1/workspaces/${workspaceId}/quizzes/qz_missing123/complete`,
        { method: 'POST' },
      );
      expect(complete.status).toBe(404);
      expect(((await complete.json()) as any).error.code).toBe('QUIZ_NOT_FOUND');
    } finally {
      await ctx.cleanup();
    }
  });

  it('rejects request bodies over 4 MB with 413 PAYLOAD_TOO_LARGE and cancels the stream', async () => {
    const ctx = await createTestContext();
    try {
      let cancelled = false;
      let sent = 0;
      const chunk = new TextEncoder().encode('a'.repeat(64 * 1024));
      const stream = new ReadableStream<Uint8Array>({
        pull(controller) {
          if (sent > 4 * 1024 * 1024) {
            controller.close();
            return;
          }
          sent += chunk.byteLength;
          controller.enqueue(chunk);
        },
        cancel() {
          cancelled = true;
        },
      });
      const init: RequestInit & { duplex: 'half' } = {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: stream,
        duplex: 'half',
      };
      const res = await ctx.app.request('/v1/workspaces', init);
      expect(res.status).toBe(413);
      const body = (await res.json()) as any;
      expect(body.error.code).toBe('PAYLOAD_TOO_LARGE');
      expect(body.error.details).toBeNull();
      expect(cancelled).toBe(true);
    } finally {
      await ctx.cleanup();
    }
  });
});

describe('AI base URL credential redaction (SEC-004)', () => {
  it('preserves URLs without userinfo and strips userinfo from credential-bearing URLs', () => {
    expect(redactUrlCredentials('https://api.openai.com/v1')).toBe('https://api.openai.com/v1');
    expect(redactUrlCredentials('http://127.0.0.1:11434')).toBe('http://127.0.0.1:11434');
    expect(redactUrlCredentials('https://alice:topsecret@example.invalid/v1')).toBe(
      'https://example.invalid/v1',
    );
  });

  it('strips baseUrl userinfo from AI status and test responses and error details', async () => {
    const ctx = await createTestContext({
      env: {
        OPENAI_API_KEY: 'sk-test',
        OPENAI_BASE_URL: 'http://alice:topsecret@127.0.0.1:1/v1',
        BEEZ_AI_PROVIDER: 'openai-compatible',
      },
    });
    try {
      const status = await requestJson(ctx.app, '/v1/ai/status');
      expect(status.status).toBe(200);
      expect(JSON.stringify(status.body)).not.toContain('alice');
      expect(JSON.stringify(status.body)).not.toContain('topsecret');
      expect(status.body.baseUrl).toBe('http://127.0.0.1:1/v1');
      expect(status.body.providers[2].baseUrl).toBe('http://127.0.0.1:1/v1');

      const testRes = await requestJson(ctx.app, '/v1/ai/test', {
        method: 'POST',
        body: { provider: 'openai-compatible' },
      });
      expect(testRes.status).toBe(503);
      expect(testRes.body.error.code).toBe('AI_UNAVAILABLE');
      expect(JSON.stringify(testRes.body)).not.toContain('alice');
      expect(JSON.stringify(testRes.body)).not.toContain('topsecret');
      expect(testRes.body.error.details.baseUrl).toBe('http://127.0.0.1:1/v1');
    } finally {
      await ctx.cleanup();
    }
  });
});

describe('streaming AI response caps (SEC-005)', () => {
  it('rejects an oversized chunked AI response and cancels before the body ends', async () => {
    const chunk = 'a'.repeat(1024);
    const server = createServer((req, res) => {
      req.on('error', () => {});
      res.on('error', () => {});
      if (req.method === 'POST' && req.url === '/api/chat') {
        req.resume();
        res.writeHead(200, { 'content-type': 'application/json' });
        res.write('{"message":{"content":"');
        for (let index = 0; index < 300; index += 1) res.write(chunk);
        // Intentionally leave the response open: the client must cap and cancel the stream.
        return;
      }
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end('{}');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const ctx = await createTestContext({
      env: {
        OLLAMA_BASE_URL: `http://127.0.0.1:${port}`,
        BEEZ_AI_PROVIDER: 'ollama',
      },
    });
    let timer: NodeJS.Timeout | undefined;
    try {
      const res = await Promise.race([
        requestJson(ctx.app, '/v1/workspaces/refine-mission', {
          method: 'POST',
          body: { name: 'DevOps', why: 'Learn DevOps' },
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('request hung while reading oversized AI response')),
            3000,
          );
        }),
      ]);
      expect(res.status).toBe(502);
      expect(res.body.error.code).toBe('AI_RESPONSE_INVALID');
    } finally {
      if (timer) clearTimeout(timer);
      await ctx.cleanup();
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }, 10000);
});

describe('data directory permissions (SEC-007)', () => {
  it('creates dataDir with 0700 and beez.sqlite with 0600 on POSIX', async () => {
    if (process.platform === 'win32') return;
    const ctx = await createTestContext();
    try {
      expect(statSync(ctx.dataDir).mode & 0o777).toBe(0o700);
      expect(statSync(join(ctx.dataDir, 'beez.sqlite')).mode & 0o777).toBe(0o600);
    } finally {
      await ctx.cleanup();
    }
  });

  it('tightens an existing permissive data directory and database file on open', async () => {
    if (process.platform === 'win32') return;
    const dataDir = mkdtempSync(join(tmpdir(), 'beez-perms-'));
    chmodSync(dataDir, 0o755);
    try {
      createApp({
        dataDir,
        env: { NODE_ENV: 'test', OLLAMA_BASE_URL: 'http://127.0.0.1:1' },
      });
      expect(statSync(dataDir).mode & 0o777).toBe(0o700);
      expect(statSync(join(dataDir, 'beez.sqlite')).mode & 0o777).toBe(0o600);
    } finally {
      rmSync(dataDir, { recursive: true, force: true });
    }
  });
});
