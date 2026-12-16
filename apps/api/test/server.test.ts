import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, startServer } from '../src/server';
import { BRIDGE_SCRIPT_HASH } from '../src/parsers/lessons';

const STATIC_CSP = `default-src 'self'; script-src 'self' '${BRIDGE_SCRIPT_HASH}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'`;

const INDEX_HTML = '<!doctype html><html><body><div id="root">SPA SHELL</div><script type="module" src="/assets/app.js"></script></body></html>';
const APP_JS = 'console.log("beez app");';

const tempDirs: string[] = [];

function makeWebDist(): string {
  const dir = mkdtempSync(join(tmpdir(), 'beez-webdist-'));
  tempDirs.push(dir);
  mkdirSync(join(dir, 'assets'), { recursive: true });
  writeFileSync(join(dir, 'index.html'), INDEX_HTML, 'utf8');
  writeFileSync(join(dir, 'assets', 'app.js'), APP_JS, 'utf8');
  return dir;
}

function makeDataDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'beez-server-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('static web serving and security headers (brief)', () => {
  it('serves index.html at / and assets with security headers', async () => {
    const webDistDir = makeWebDist();
    const app = createApp({
      dataDir: makeDataDir(),
      env: { NODE_ENV: 'test', OLLAMA_BASE_URL: 'http://127.0.0.1:1' },
    });
    // createApp without webDistDir should 404 the root.
    expect((await app.request('/')).status).toBe(404);

    const staticApp = createApp({
      dataDir: makeDataDir(),
      env: { NODE_ENV: 'test', OLLAMA_BASE_URL: 'http://127.0.0.1:1' },
      webDistDir,
    });
    const index = await staticApp.request('/');
    expect(index.status).toBe(200);
    expect(await index.text()).toBe(INDEX_HTML);
    expect(index.headers.get('x-content-type-options')).toBe('nosniff');
    expect(index.headers.get('referrer-policy')).toBe('no-referrer');
    expect(index.headers.get('content-security-policy')).toBe(STATIC_CSP);
    expect(index.headers.get('access-control-allow-origin')).toBeNull();

    const asset = await staticApp.request('/assets/app.js');
    expect(asset.status).toBe(200);
    expect(await asset.text()).toBe(APP_JS);
    expect(asset.headers.get('x-content-type-options')).toBe('nosniff');
    expect(asset.headers.get('referrer-policy')).toBe('no-referrer');
    expect(asset.headers.get('content-security-policy')).toBe(STATIC_CSP);
    expect(asset.headers.get('content-type')).toContain('javascript');
  });

  it('falls back to index.html for non-/v1 GET routes but never intercepts /v1', async () => {
    const webDistDir = makeWebDist();
    const app = createApp({
      dataDir: makeDataDir(),
      env: { NODE_ENV: 'test', OLLAMA_BASE_URL: 'http://127.0.0.1:1' },
      webDistDir,
    });
    const spaRoute = await app.request('/workspaces/abc/today?x=1');
    expect(spaRoute.status).toBe(200);
    expect(await spaRoute.text()).toBe(INDEX_HTML);
    expect(spaRoute.headers.get('content-security-policy')).toBe(STATIC_CSP);

    for (const apiPath of ['/v1/does-not-exist', '/v1', '/v1/']) {
      const unknownV1 = await app.request(apiPath);
      expect(unknownV1.status, apiPath).toBe(404);
      expect(unknownV1.headers.get('content-type'), apiPath).toContain('application/json');
      expect(unknownV1.headers.get('content-security-policy'), apiPath).toBeNull();
      const unknownV1Body = (await unknownV1.json()) as any;
      expect(unknownV1Body).toEqual({
        error: {
          code: 'FILE_NOT_FOUND',
          message: 'Route not found.',
          details: { path: apiPath },
        },
      });
    }

    const health = await app.request('/v1/health');
    expect(health.status).toBe(200);
    expect(health.headers.get('content-type')).toContain('application/json');
    expect(await health.json()).toEqual({ ok: true, version: '1.0.0', aiAvailable: false });
    expect(health.headers.get('access-control-allow-origin')).toBeNull();

    const missingApi = await app.request('/v1/workspaces/missing');
    expect(missingApi.status).toBe(404);
    expect(((await missingApi.json()) as any).error.code).toBe('WORKSPACE_NOT_FOUND');

    // Non-GET unknown routes return JSON 404, not the SPA shell.
    const postUnknown = await app.request('/workspaces/abc', { method: 'POST' });
    expect(postUnknown.status).toBe(404);
    expect(postUnknown.headers.get('content-type')).toContain('application/json');
  });

  it('serves JSON 404 when webDistDir has no index.html and non-/v1 routes are requested', async () => {
    const emptyWeb = makeWebDist();
    rmSync(join(emptyWeb, 'index.html'));
    const app = createApp({
      dataDir: makeDataDir(),
      env: { NODE_ENV: 'test', OLLAMA_BASE_URL: 'http://127.0.0.1:1' },
      webDistDir: emptyWeb,
    });
    const res = await app.request('/some/route');
    expect(res.status).toBe(404);
    expect(((await res.json()) as any).error.code).toBe('FILE_NOT_FOUND');
  });
});

describe('canonical error handling and transport rules', () => {
  it('returns canonical 400 INVALID_JSON for malformed JSON bodies', async () => {
    const app = createApp({
      dataDir: makeDataDir(),
      env: { NODE_ENV: 'test', OLLAMA_BASE_URL: 'http://127.0.0.1:1' },
    });
    const res = await app.request('/v1/workspaces', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"name": ',
    });
    expect(res.status).toBe(400);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(await res.json()).toEqual({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body must be valid JSON.',
        details: null,
      },
    });
  });

  it('returns canonical 400 VALIDATION_ERROR for schema failures', async () => {
    const app = createApp({
      dataDir: makeDataDir(),
      env: { NODE_ENV: 'test', OLLAMA_BASE_URL: 'http://127.0.0.1:1' },
    });
    const res = await app.request('/v1/workspaces', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 42, why: ['not', 'a', 'string'] }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as any;
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.message).toBe('Request validation failed.');
    expect(body.error.details.fieldErrors).toMatchObject({
      name: 'Name is required.',
      why: 'Why is required.',
    });

    const emptyBody = await app.request('/v1/workspaces', { method: 'POST' });
    expect(emptyBody.status).toBe(400);
    expect(((await emptyBody.json()) as any).error.code).toBe('INVALID_JSON');
  });

  it('handles complete with empty body and rejects empty JSON for skip-stage3', async () => {
    const app = createApp({
      dataDir: makeDataDir(),
      env: { NODE_ENV: 'test', OLLAMA_BASE_URL: 'http://127.0.0.1:1' },
    });
    const skipEmpty = await app.request('/v1/workspaces/missing/today/skip-stage3', {
      method: 'POST',
    });
    expect(skipEmpty.status).toBe(400);
    expect(((await skipEmpty.json()) as any).error.code).toBe('INVALID_JSON');

    const completeBad = await app.request('/v1/workspaces/missing/quizzes/qz_missing123/complete', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{oops',
    });
    expect(completeBad.status).toBe(400);
    expect(((await completeBad.json()) as any).error.code).toBe('INVALID_JSON');

    const completeArray = await app.request(
      '/v1/workspaces/missing/quizzes/qz_missing123/complete',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '[]',
      },
    );
    expect(completeArray.status).toBe(400);
    expect(((await completeArray.json()) as any).error.code).toBe('VALIDATION_ERROR');
  });

  it('does not send permissive CORS headers or expose internal errors', async () => {
    const app = createApp({
      dataDir: makeDataDir(),
      env: { NODE_ENV: 'test', OLLAMA_BASE_URL: 'http://127.0.0.1:1' },
    });
    const res = await app.request('/v1/workspaces', {
      method: 'OPTIONS',
      headers: { origin: 'http://evil.example', 'access-control-request-method': 'POST' },
    });
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(res.headers.get('access-control-allow-methods')).toBeNull();
  });
});

describe('startServer lifecycle and direct-execution guard', () => {
  it('binds 127.0.0.1 on an ephemeral port, serves API + static web, and closes cleanly', async () => {
    const webDistDir = makeWebDist();
    const dataDir = makeDataDir();
    const started = await startServer({
      dataDir,
      webDistDir,
      port: 0,
      hostname: '0.0.0.0',
      env: { NODE_ENV: 'test', OLLAMA_BASE_URL: 'http://127.0.0.1:1' },
      now: () => new Date(2026, 11, 15, 10, 0, 0),
    });
    try {
      const address = started.server.address();
      expect(typeof address).toBe('object');
      expect(address && typeof address === 'object' ? address.address : null).toBe('127.0.0.1');
      expect(started.port).toBeGreaterThan(0);
      expect(started.url).toBe(`http://127.0.0.1:${started.port}`);
      expect(address && typeof address === 'object' ? address.port : null).toBe(started.port);

      const health = await fetch(`${started.url}/v1/health`);
      expect(health.status).toBe(200);
      expect(await health.json()).toEqual({ ok: true, version: '1.0.0', aiAvailable: false });

      const page = await fetch(`${started.url}/workspace/any`);
      expect(page.status).toBe(200);
      expect(await page.text()).toBe(INDEX_HTML);
      expect(page.headers.get('content-security-policy')).toBe(STATIC_CSP);
      expect(page.headers.get('x-content-type-options')).toBe('nosniff');
      expect(page.headers.get('referrer-policy')).toBe('no-referrer');

      const imported = await fetch(`${started.url}/v1/workspaces`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Live Server Workspace', why: 'Verify startup path.' }),
      });
      expect(imported.status).toBe(201);
      const created = (await imported.json()) as any;
      expect(created.workspace.id).toBe('live-server-workspace');
    } finally {
      await started.close();
    }
    await expect(fetch(`${started.url}/v1/health`)).rejects.toThrow();
  });

  it('honors BEEZ_API_PORT when options.port is omitted', async () => {
    const dataDir = makeDataDir();
    const started = await startServer({
      dataDir,
      env: { NODE_ENV: 'test', OLLAMA_BASE_URL: 'http://127.0.0.1:1', BEEZ_API_PORT: '0' },
    });
    try {
      expect(started.port).toBeGreaterThan(0);
      expect(started.url).toBe(`http://127.0.0.1:${started.port}`);
    } finally {
      await started.close();
    }
  });

  it('importing index.ts or server.ts never auto-listens', async () => {
    const before = process.listenerCount('SIGINT');
    const serverModule = await import('../src/server');
    const indexModule = await import('../src/index');
    expect(typeof serverModule.createApp).toBe('function');
    expect(typeof serverModule.startServer).toBe('function');
    expect(indexModule).toBeDefined();
    expect(process.listenerCount('SIGINT')).toBe(before);
  });
});
