export interface SessionLogEntry {
  date: string;
  headingRaw: string;
  body: string;
}

const SESSION_HEADING = /^##\s+Session log\b.*$/;
const ENTRY_HEADING = /^###\s+(\d{4}-\d{2}-\d{2})\b(.*)$/;

export function parseNotesSessionLog(content: string): SessionLogEntry[] {
  const lines = content.split('\n');
  let inSessionLog = false;
  const entries: SessionLogEntry[] = [];
  let current: { date: string; headingRaw: string; lines: string[] } | null = null;

  const flush = () => {
    if (!current) return;
    entries.push({
      date: current.date,
      headingRaw: current.headingRaw,
      body: current.lines.join('\n').trim(),
    });
    current = null;
  };

  for (const line of lines) {
    if (!inSessionLog) {
      if (SESSION_HEADING.test(line)) inSessionLog = true;
      continue;
    }
    if (/^##\s+/.test(line) && !/^###/.test(line)) {
      if (SESSION_HEADING.test(line)) continue;
      flush();
      inSessionLog = false;
      continue;
    }
    const match = line.match(ENTRY_HEADING);
    if (match) {
      flush();
      current = {
        date: match[1] ?? '',
        headingRaw: line,
        lines: [],
      };
      continue;
    }
    if (current) current.lines.push(line);
  }
  flush();
  return entries;
}

export function newestSessionDate(entries: SessionLogEntry[]): string | null {
  let newest: string | null = null;
  for (const entry of entries) {
    if (!newest || entry.date > newest) newest = entry.date;
  }
  return newest;
}

export interface SessionLogAppend {
  date: string;
  bullets: string[];
}

export function appendSessionLog(content: string, append: SessionLogAppend): string {
  const newBullets = append.bullets.map((bullet) =>
    bullet.startsWith('- ') ? bullet : `- ${bullet.replace(/^-+/, '').trim()}`,
  );
  const lines = content.split('\n');
  let headingIndex = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (SESSION_HEADING.test(lines[i] ?? '')) {
      headingIndex = i;
      break;
    }
  }

  if (headingIndex === -1) {
    const base = content.replace(/\s+$/, '');
    const prefix = base.length > 0 ? `${base}\n\n` : '';
    return `${prefix}## Session log\n\n### ${append.date}\n${newBullets.join('\n')}\n`;
  }

  const endIndex = (() => {
    for (let i = headingIndex + 1; i < lines.length; i += 1) {
      if (/^##\s+/.test(lines[i] ?? '') && !/^###/.test(lines[i] ?? '')) return i;
    }
    return lines.length;
  })();

  let existingHeadingIndex = -1;
  for (let i = headingIndex + 1; i < endIndex; i += 1) {
    const match = (lines[i] ?? '').match(ENTRY_HEADING);
    if (match && match[1] === append.date) {
      existingHeadingIndex = i;
      break;
    }
  }

  if (existingHeadingIndex !== -1) {
    let insertAt = endIndex;
    for (let i = existingHeadingIndex + 1; i < endIndex; i += 1) {
      if (/^###\s+/.test(lines[i] ?? '')) {
        insertAt = i;
        break;
      }
    }
    while (insertAt > existingHeadingIndex + 1 && (lines[insertAt - 1] ?? '').trim() === '') {
      insertAt -= 1;
    }
    const before = lines.slice(0, insertAt);
    const after = lines.slice(insertAt);
    return [...before, ...newBullets, ...(after.length > 0 ? [''] : []), ...after].join('\n');
  }

  const block = [`### ${append.date}`, ...newBullets, ''];
  const before = lines.slice(0, headingIndex + 1);
  while (before.length > headingIndex + 1 && (before[before.length - 1] ?? '').trim() === '') {
    before.pop();
  }
  const after = lines.slice(headingIndex + 1);
  while (after.length > 0 && (after[0] ?? '').trim() === '') after.shift();
  const assembled = [...before, '', ...block, ...after];
  return assembled.join('\n').replace(/\n*$/, '\n');
}
