#!/usr/bin/env node
// Prepares the deterministic E2E data directory and date-stamped workspace fixtures.
// Runs before `playwright test` via the package "test" script. Idempotent.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const supportDir = path.dirname(fileURLToPath(import.meta.url));
const e2eRoot = path.resolve(supportDir, '..');
const tmpRoot = path.join(e2eRoot, '.tmp');
const templateRoot = path.join(e2eRoot, 'fixtures', 'teaching-workspace');
const workspacesRoot = path.join(tmpRoot, 'workspaces');

function pad(n) {
  return String(n).padStart(2, '0');
}

function formatLocal(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addDays(base, days) {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
}

function forceRemove(target) {
  if (!fs.existsSync(target) && !isSymlink(target)) return;
  try {
    fs.chmodSync(target, 0o755);
  } catch {}
  let stat;
  try {
    stat = fs.lstatSync(target);
  } catch {
    return;
  }
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    fs.rmSync(target, { force: true });
    return;
  }
  for (const entry of fs.readdirSync(target)) {
    forceRemove(path.join(target, entry));
  }
  fs.rmSync(target, { recursive: true, force: true });
}

function isSymlink(target) {
  try {
    return fs.lstatSync(target).isSymbolicLink();
  } catch {
    return false;
  }
}

function walkFiles(dir, base = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, base));
    else if (entry.isFile()) out.push(path.relative(base, full));
  }
  return out;
}

function stampTemplate(dest, tokens) {
  for (const rel of walkFiles(templateRoot)) {
    const src = path.join(templateRoot, rel);
    const target = path.join(dest, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    let text = fs.readFileSync(src, 'utf8');
    for (const [key, value] of Object.entries(tokens)) {
      text = text.split(`{{${key}}}`).join(value);
    }
    fs.writeFileSync(target, text);
  }
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const rel of walkFiles(src)) {
    const target = path.join(dest, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(src, rel), target);
  }
}

const now = new Date();
const dates = {
  today: formatLocal(now),
  yesterday: formatLocal(addDays(now, -1)),
  twoDaysAgo: formatLocal(addDays(now, -2)),
  tomorrow: formatLocal(addDays(now, 1)),
  plus3: formatLocal(addDays(now, 3)),
  plus7: formatLocal(addDays(now, 7)),
  tenDaysAgo: formatLocal(addDays(now, -10)),
};

// 1. Clean every generated artifact.
for (const entry of ['data', 'workspaces', 'electron-data', 'ai-offline', 'force', 'stub-requests.log', 'dates.json']) {
  forceRemove(path.join(tmpRoot, entry));
}
fs.mkdirSync(path.join(tmpRoot, 'data'), { recursive: true });
fs.mkdirSync(workspacesRoot, { recursive: true });
fs.writeFileSync(path.join(tmpRoot, 'dates.json'), `${JSON.stringify(dates, null, 2)}\n`);

// 2. Date-stamped copies of the teaching workspace template.
const variants = {
  'previous-day': {
    TODAY: dates.today,
    YESTERDAY: dates.yesterday,
    TWO_DAYS_AGO: dates.twoDaysAgo,
    TOMORROW: dates.tomorrow,
    TEN_DAYS_AGO: dates.tenDaysAgo,
    SESSION_DATE: dates.yesterday,
    DUE_1D: dates.yesterday,
    DUE_3D: dates.twoDaysAgo,
    DUE_7D: dates.tomorrow,
  },
  'same-day': {
    TODAY: dates.today,
    YESTERDAY: dates.yesterday,
    TWO_DAYS_AGO: dates.twoDaysAgo,
    TOMORROW: dates.tomorrow,
    TEN_DAYS_AGO: dates.tenDaysAgo,
    SESSION_DATE: dates.today,
    DUE_1D: dates.yesterday,
    DUE_3D: dates.twoDaysAgo,
    DUE_7D: dates.tomorrow,
  },
  'same-day-clear': {
    TODAY: dates.today,
    YESTERDAY: dates.yesterday,
    TWO_DAYS_AGO: dates.twoDaysAgo,
    TOMORROW: dates.tomorrow,
    TEN_DAYS_AGO: dates.tenDaysAgo,
    SESSION_DATE: dates.today,
    DUE_1D: dates.tomorrow,
    DUE_3D: dates.plus3,
    DUE_7D: dates.tomorrow,
  },
  // All three active items are due: stages 1d, 3d and 7d (for advance/retire checks).
  // Session log newest entry is today so Stage 1 is skipped and Stage 2 can start immediately.
  'retire-ready': {
    TODAY: dates.today,
    YESTERDAY: dates.yesterday,
    TWO_DAYS_AGO: dates.twoDaysAgo,
    TOMORROW: dates.tomorrow,
    TEN_DAYS_AGO: dates.tenDaysAgo,
    SESSION_DATE: dates.today,
    DUE_1D: dates.yesterday,
    DUE_3D: dates.twoDaysAgo,
    DUE_7D: dates.today,
  },
};

for (const [name, tokens] of Object.entries(variants)) {
  stampTemplate(path.join(workspacesRoot, name), tokens);
}

// 3. Folders that exercise import edge cases.
const notTeach = path.join(workspacesRoot, 'not-teach');
fs.mkdirSync(notTeach, { recursive: true });
fs.writeFileSync(path.join(notTeach, 'random.txt'), 'just some notes\n');
fs.writeFileSync(path.join(notTeach, 'image.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));

const minimal = path.join(workspacesRoot, 'minimal');
fs.mkdirSync(minimal, { recursive: true });
fs.writeFileSync(
  path.join(minimal, 'MISSION.md'),
  '# Mission: Minimal Teach Workspace\n\n## Why\nExercise a folder that contains only MISSION.md.\n\n## Success looks like\n- Import succeeds and initializes missing files.\n\n## Constraints\n- None.\n\n## Out of scope (for now)\n- Everything else.\n',
);

const rootGlossary = path.join(workspacesRoot, 'root-glossary');
copyDir(minimal, rootGlossary);
fs.writeFileSync(
  path.join(rootGlossary, 'GLOSSARY.md'),
  '# Glossary\n\n- **Pipeline**: an automated sequence of build, test, and deploy steps.\n',
);

const withSymlink = path.join(workspacesRoot, 'with-symlink');
copyDir(minimal, withSymlink);
fs.mkdirSync(path.join(withSymlink, 'lessons'), { recursive: true });
fs.writeFileSync(
  path.join(withSymlink, 'lessons', '0001-safe-lesson.html'),
  '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Safe Lesson</title></head><body><h1>Safe Lesson</h1><p>Copied from a folder that also contains a symlink.</p></body></html>\n',
);
fs.symlinkSync('/etc/hosts', path.join(withSymlink, 'lessons', 'escape.html'));

const unreadable = path.join(workspacesRoot, 'unreadable');
fs.mkdirSync(unreadable, { recursive: true });
fs.writeFileSync(
  path.join(unreadable, 'MISSION.md'),
  '# Mission: Unreadable Folder\n\n## Why\nExercise the OS permission error state.\n',
);
fs.chmodSync(unreadable, 0o000);

// 4. Fresh Electron profile directory.
fs.mkdirSync(path.join(tmpRoot, 'electron-data'), { recursive: true });

console.log(`[prepare] data dir: ${path.join(tmpRoot, 'data')}`);
console.log(`[prepare] dates: today=${dates.today} yesterday=${dates.yesterday} tomorrow=${dates.tomorrow}`);
console.log(`[prepare] workspaces: ${Object.keys(variants).join(', ')}, not-teach, minimal, root-glossary, with-symlink, unreadable`);
