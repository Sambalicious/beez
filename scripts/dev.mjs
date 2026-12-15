#!/usr/bin/env node
// Beez dev runner: builds the desktop shell, starts the API and web dev servers,
// waits for both to answer, then launches Electron against the Vite dev server.
// Every child runs in its own process group so shutdown can kill exactly the
// processes this script started, by PID, with no orphaned grandchildren.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import net from 'node:net';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const desktopRoot = path.join(projectRoot, 'apps', 'desktop');
const API_PORT = 3141;
const WEB_PORT = 5173;
const API_HEALTH_URL = `http://127.0.0.1:${API_PORT}/v1/health`;
const WEB_URL = `http://127.0.0.1:${WEB_PORT}`;
const READY_TIMEOUT_MS = 90_000;
const SHUTDOWN_GRACE_MS = 4000;
const POLL_INTERVAL_MS = 250;
const PNPM = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';

/** @type {Map<string, { name: string, child: import('node:child_process').ChildProcess, pid: number | undefined, exited: boolean }>} */
const children = new Map();
let shuttingDown = false;
let shutdownDone = false;

function log(message) {
  process.stdout.write(`[dev] ${message}\n`);
}

function logError(message) {
  process.stderr.write(`[dev] ${message}\n`);
}

function checkPort(port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.unref();
    probe.once('error', (error) => resolve({ port, free: false, code: error.code ?? 'ERROR' }));
    probe.once('listening', () => {
      probe.close(() => resolve({ port, free: true }));
    });
    probe.listen(port, '127.0.0.1');
  });
}

function prefixStream(stream, name, target) {
  if (!stream) return;
  const reader = readline.createInterface({ input: stream, crlfDelay: Infinity });
  reader.on('line', (line) => {
    target.write(`[${name}] ${line}\n`);
  });
}

function spawnChild(name, command, args, options) {
  const { cwd = projectRoot, env = process.env, onExit } = options;
  const child = spawn(command, args, {
    cwd,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
  });
  const record = { name, child, pid: child.pid, exited: false };
  children.set(name, record);

  prefixStream(child.stdout, name, process.stdout);
  prefixStream(child.stderr, name, process.stderr);

  let settled = false;
  const settle = (code, signal, error) => {
    if (settled) return;
    settled = true;
    record.exited = true;
    onExit?.(code, signal, error);
  };

  child.once('error', (error) => {
    logError(`${name} could not start: ${error.message}`);
    settle(null, null, error);
  });
  child.once('exit', (code, signal) => {
    settle(code, signal, null);
  });

  return record;
}

function signalGroup(record, signal) {
  const pid = record.pid;
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      record.child.kill(signal);
    } else {
      process.kill(-pid, signal);
    }
  } catch (error) {
    if (error && error.code === 'ESRCH') return;
    try {
      record.child.kill(signal);
    } catch {
      // Already gone.
    }
  }
}

async function stopAll() {
  if (shutdownDone) return;
  shutdownDone = true;
  const records = [...children.values()].filter((record) => record.pid);
  if (records.length === 0) return;

  for (const record of records) signalGroup(record, 'SIGTERM');

  const deadline = Date.now() + SHUTDOWN_GRACE_MS;
  while (Date.now() < deadline && records.some((record) => !record.exited)) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  for (const record of records) signalGroup(record, 'SIGKILL');
  await new Promise((resolve) => setTimeout(resolve, 100));
}

async function shutdown(exitCode) {
  if (shuttingDown) return;
  shuttingDown = true;
  await stopAll();
  process.exit(exitCode);
}

async function handleUnexpectedExit(name, code, signal) {
  if (shuttingDown) return;
  if (name === 'desktop' && code === 0 && signal === null) {
    log('Desktop window closed. Stopping Beez dev.');
    await shutdown(0);
    return;
  }
  logError(`${name} exited unexpectedly (${signal ? `signal ${signal}` : `code ${code}`}). Stopping Beez dev.`);
  await shutdown(typeof code === 'number' && code !== 0 ? code : 1);
}

function runOnce(name, command, args, options = {}) {
  return new Promise((resolve) => {
    spawnChild(name, command, args, {
      cwd: options.cwd ?? projectRoot,
      env: options.env ?? process.env,
      onExit: (code, signal, error) => {
        if (error || signal) resolve(1);
        else resolve(code ?? 1);
      },
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForUrl(label, url, isReady) {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  let lastProblem = 'no response yet';
  while (Date.now() < deadline) {
    if (shuttingDown) throw new Error('shutdown requested');
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2000), redirect: 'manual' });
      if (await isReady(response)) return;
      lastProblem = `HTTP ${response.status}`;
    } catch (error) {
      lastProblem = error instanceof Error ? error.message : String(error);
    }
    await sleep(POLL_INTERVAL_MS);
  }
  throw new Error(`timed out after ${Math.round(READY_TIMEOUT_MS / 1000)}s waiting for ${label} at ${url} (${lastProblem})`);
}

async function apiReady(response) {
  if (!response.ok) return false;
  try {
    const body = await response.json();
    return Boolean(body && body.ok === true);
  } catch {
    return false;
  }
}

function webReady(response) {
  return response.ok;
}

// Matches Electron's app.getPath('userData') for an app named "Beez", so dev and the
// packaged app share one data directory unless BEEZ_DATA_DIR overrides it.
function defaultUserDataDir() {
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'Beez');
  }
  if (process.platform === 'win32') {
    return path.join(process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming'), 'Beez');
  }
  return path.join(process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), '.config'), 'Beez');
}

function loadDotEnv(filePath, targetEnv) {
  if (!existsSync(filePath)) return false;
  let content;
  try {
    content = readFileSync(filePath, 'utf8');
  } catch {
    return false;
  }
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = match[1];
    const rawValue = match[2] ?? '';
    if (!key || targetEnv[key] !== undefined) continue;
    let value = rawValue.trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    } else {
      const comment = value.indexOf(' #');
      if (comment >= 0) value = value.slice(0, comment).trim();
    }
    targetEnv[key] = value;
  }
  return true;
}

function resolveElectronBinary() {
  const requireFromDesktop = createRequire(path.join(desktopRoot, 'package.json'));
  const binary = requireFromDesktop('electron');
  if (typeof binary !== 'string' || !existsSync(binary)) {
    throw new Error('Electron binary is missing. Run "pnpm install" and, if needed, reinstall Electron.');
  }
  return binary;
}

async function main() {
  const portChecks = await Promise.all([checkPort(API_PORT), checkPort(WEB_PORT)]);
  const busy = portChecks.filter((check) => !check.free);
  if (busy.length > 0) {
    for (const entry of busy) {
      logError(`Port ${entry.port} on 127.0.0.1 is already in use (${entry.code}).`);
    }
    logError(`Beez dev needs ports ${API_PORT} (API) and ${WEB_PORT} (web) free. Stop the process using them and retry; Beez will not reuse an unknown server.`);
    process.exit(1);
  }

  const baseEnv = { ...process.env };
  delete baseEnv.ELECTRON_RUN_AS_NODE;
  if (loadDotEnv(path.join(projectRoot, '.env'), baseEnv)) {
    log('Loaded environment values from .env (existing shell variables win).');
  }
  baseEnv.BEEZ_API_PORT = String(API_PORT);
  baseEnv.BEEZ_WEB_URL = WEB_URL;
  if (!baseEnv.BEEZ_DATA_DIR) {
    baseEnv.BEEZ_DATA_DIR = defaultUserDataDir();
    log(`Using data directory ${baseEnv.BEEZ_DATA_DIR} (override with BEEZ_DATA_DIR).`);
  } else {
    log(`Using data directory ${baseEnv.BEEZ_DATA_DIR} from BEEZ_DATA_DIR.`);
  }
  // Never leak the dev-only Electron switch into any child, whatever the shell exported.
  delete baseEnv.ELECTRON_RUN_AS_NODE;

  log('Building the desktop shell...');
  const buildCode = await runOnce('desktop', PNPM, ['--filter', '@beez/desktop', 'build'], {
    cwd: projectRoot,
    env: baseEnv,
  });
  if (buildCode !== 0) {
    logError(`Desktop build failed (code ${buildCode}).`);
    process.exit(buildCode || 1);
  }

  spawnChild('api', PNPM, ['--filter', '@beez/api', 'dev'], {
    cwd: projectRoot,
    env: baseEnv,
    onExit: (code, signal, error) => {
      void handleUnexpectedExit('api', error ? null : code, signal);
    },
  });
  spawnChild('web', PNPM, ['--filter', '@beez/web', 'dev'], {
    cwd: projectRoot,
    env: baseEnv,
    onExit: (code, signal, error) => {
      void handleUnexpectedExit('web', error ? null : code, signal);
    },
  });

  log(`Waiting for API health at ${API_HEALTH_URL} and web at ${WEB_URL} ...`);
  try {
    await Promise.all([
      waitForUrl('API', API_HEALTH_URL, apiReady),
      waitForUrl('web', WEB_URL, webReady),
    ]);
  } catch (error) {
    if (!shuttingDown) {
      logError(error instanceof Error ? error.message : String(error));
      await shutdown(1);
    }
    return;
  }
  if (shuttingDown) return;

  let electronBinary;
  try {
    electronBinary = resolveElectronBinary();
  } catch (error) {
    logError(error instanceof Error ? error.message : String(error));
    await shutdown(1);
    return;
  }

  log(`API and web are ready. Launching Electron on ${WEB_URL} ...`);
  spawnChild('desktop', electronBinary, ['.'], {
    cwd: desktopRoot,
    env: { ...baseEnv, BEEZ_WEB_URL: WEB_URL },
    onExit: (code, signal, error) => {
      void handleUnexpectedExit('desktop', error ? null : code, signal);
    },
  });
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    if (shuttingDown) {
      for (const record of children.values()) signalGroup(record, 'SIGKILL');
      process.exit(1);
    }
    log(`Received ${signal}. Stopping Beez dev...`);
    void shutdown(0);
  });
}

process.on('uncaughtException', (error) => {
  logError(`Unexpected error: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
  void shutdown(1);
});
process.on('unhandledRejection', (reason) => {
  logError(`Unhandled rejection: ${reason instanceof Error ? reason.stack ?? reason.message : String(reason)}`);
  void shutdown(1);
});

process.on('exit', () => {
  for (const record of children.values()) {
    if (!record.pid) continue;
    try {
      if (process.platform !== 'win32') process.kill(-record.pid, 'SIGKILL');
    } catch {
      // Group already gone.
    }
  }
});

main().catch((error) => {
  logError(`Unexpected error: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
  void shutdown(1);
});
