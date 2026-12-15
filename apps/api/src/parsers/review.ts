import type { ParseWarning } from '@beez/contracts';
import { addLocalDays } from '../dates';

export type ActiveReviewStage = '1d' | '3d' | '7d';
export type ReviewStage = ActiveReviewStage | 'retired';

export interface ReviewRow {
  itemNumber: number;
  correction: string;
  sourceRef: string | null;
  stage: ReviewStage;
  nextReview: string;
  misses: number;
  retiredOn: string | null;
}

export interface ParsedReview {
  preamble: string;
  active: ReviewRow[];
  retired: ReviewRow[];
  parseWarnings: ParseWarning[];
}

const ACTIVE_HEADING = /^##\s+Active items\b/i;
const RETIRED_HEADING = /^##\s+Retired items\b/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isSeparatorLine(line: string): boolean {
  const cells = splitRowCells(line);
  if (cells.length === 0) return false;
  return cells.every((cell) => /^:?-+:?$/.test(cell.trim()));
}

export function splitRowCells(line: string): string[] {
  let text = line.trim();
  if (text.startsWith('|')) text = text.slice(1);
  if (text.endsWith('|') && !text.endsWith('\\|')) text = text.slice(0, -1);
  const cells: string[] = [];
  let current = '';
  let inBackticks = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '`') {
      inBackticks = !inBackticks;
      current += char;
      continue;
    }
    if (char === '\\' && text[i + 1] === '|' && !inBackticks) {
      current += '|';
      i += 1;
      continue;
    }
    if (char === '|' && !inBackticks) {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  cells.push(current.trim());
  return cells;
}

export function extractRetrievalPrompt(correction: string): string {
  const quoted = correction.match(/Ask:\s*["\u201c]([^"\u201d]+)["\u201d]/i);
  if (quoted?.[1]?.trim()) return quoted[1].trim();
  const loose = correction.match(/Ask:\s*([^\n]+)/i);
  if (loose?.[1]?.trim()) {
    return loose[1].trim().replace(/^["\u201c]|["\u201d]$/g, '').trim();
  }
  return correction.replace(/\s+/g, ' ').trim();
}

function parseStage(raw: string): ReviewStage | null {
  const value = raw.replace(/`/g, '').trim().toLowerCase();
  if (value === '1d' || value === '3d' || value === '7d') return value;
  return null;
}

function cleanCell(value: string): string {
  return value.trim();
}

function isHeaderRow(cells: string[]): boolean {
  const first = (cells[0] ?? '').replace(/\s+/g, '').toLowerCase();
  return first === '#' || first === 'no' || first === 'item';
}

function parseActiveRow(
  cells: string[],
  lineNumber: number,
  warnings: ParseWarning[],
): { row: ReviewRow; retired: boolean } | null {
  if (cells.length < 6) {
    warnings.push({
      file: 'REVIEW.md',
      line: lineNumber,
      message: `Line ${lineNumber} in REVIEW.md could not be parsed as a table row.`,
    });
    return null;
  }
  const itemNumber = Number.parseInt(cleanCell(cells[0] ?? ''), 10);
  if (!Number.isFinite(itemNumber) || itemNumber <= 0) {
    warnings.push({
      file: 'REVIEW.md',
      line: lineNumber,
      message: `Line ${lineNumber} in REVIEW.md could not be parsed as a table row.`,
    });
    return null;
  }
  const correction = cleanCell(cells[1] ?? '');
  const rawSource = cleanCell(cells[2] ?? '');
  const sourceRef = rawSource && rawSource !== '-' && rawSource !== '\u2014' ? rawSource : null;
  const rawStage = cleanCell(cells[3] ?? '');
  const rawNext = cleanCell(cells[4] ?? '').replace(/`/g, '');
  const missesRaw = Number.parseInt(cleanCell(cells[5] ?? ''), 10);
  const misses = Number.isFinite(missesRaw) && missesRaw >= 0 ? missesRaw : 0;
  const retiredByFlag = /done|\u2705|retired/i.test(rawStage) || rawNext.toLowerCase() === 'retired';
  const stage = parseStage(rawStage);
  if (retiredByFlag) {
    return {
      retired: true,
      row: {
        itemNumber,
        correction,
        sourceRef,
        stage: 'retired',
        nextReview: 'retired',
        misses,
        retiredOn: DATE_RE.test(rawNext) ? rawNext : null,
      },
    };
  }
  if (!stage) {
    warnings.push({
      file: 'REVIEW.md',
      line: lineNumber,
      message: `Line ${lineNumber} in REVIEW.md could not be parsed as a table row.`,
    });
    return null;
  }
  return {
    retired: false,
    row: {
      itemNumber,
      correction,
      sourceRef,
      stage,
      nextReview: rawNext,
      misses,
      retiredOn: null,
    },
  };
}

function parseRetiredRow(cells: string[], lineNumber: number, warnings: ParseWarning[]): ReviewRow | null {
  if (cells.length < 3) {
    warnings.push({
      file: 'REVIEW.md',
      line: lineNumber,
      message: `Line ${lineNumber} in REVIEW.md could not be parsed as a table row.`,
    });
    return null;
  }
  const itemNumber = Number.parseInt(cleanCell(cells[0] ?? ''), 10);
  if (!Number.isFinite(itemNumber) || itemNumber <= 0) {
    warnings.push({
      file: 'REVIEW.md',
      line: lineNumber,
      message: `Line ${lineNumber} in REVIEW.md could not be parsed as a table row.`,
    });
    return null;
  }
  const retiredOnRaw = cleanCell(cells[2] ?? '');
  return {
    itemNumber,
    correction: cleanCell(cells[1] ?? ''),
    sourceRef: null,
    stage: 'retired',
    nextReview: 'retired',
    misses: 0,
    retiredOn: DATE_RE.test(retiredOnRaw) ? retiredOnRaw : null,
  };
}

export function parseReview(content: string): ParsedReview {
  const lines = content.split('\n');
  const warnings: ParseWarning[] = [];
  let preambleEnd = lines.length;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    if (ACTIVE_HEADING.test(line) || RETIRED_HEADING.test(line)) {
      preambleEnd = i;
      break;
    }
  }
  const preamble =
    preambleEnd === lines.length
      ? content
      : `${lines.slice(0, preambleEnd).join('\n')}${preambleEnd > 0 ? '\n' : ''}`;

  let section: 'none' | 'active' | 'retired' | 'other' = 'none';
  const activeMap = new Map<number, ReviewRow>();
  const activeDoneMap = new Map<number, ReviewRow>();
  const retiredMap = new Map<number, ReviewRow>();

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    if (ACTIVE_HEADING.test(line)) {
      section = 'active';
      continue;
    }
    if (RETIRED_HEADING.test(line)) {
      section = 'retired';
      continue;
    }
    if (/^##\s+/.test(line)) {
      if (section !== 'none') section = 'other';
      continue;
    }
    if (section !== 'active' && section !== 'retired') continue;
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (!trimmed.includes('|')) {
      if (section === 'active' || section === 'retired') {
        warnings.push({
          file: 'REVIEW.md',
          line: i + 1,
          message: `Line ${i + 1} in REVIEW.md could not be parsed as a table row.`,
        });
      }
      continue;
    }
    if (isSeparatorLine(trimmed)) continue;
    const cells = splitRowCells(trimmed);
    if (isHeaderRow(cells)) continue;
    if (section === 'active') {
      const parsed = parseActiveRow(cells, i + 1, warnings);
      if (!parsed) continue;
      if (parsed.retired) {
        const existing = activeDoneMap.get(parsed.row.itemNumber);
        activeDoneMap.set(parsed.row.itemNumber, existing ? { ...existing, ...parsed.row } : parsed.row);
      } else {
        activeMap.set(parsed.row.itemNumber, parsed.row);
      }
    } else {
      const parsed = parseRetiredRow(cells, i + 1, warnings);
      if (parsed) retiredMap.set(parsed.itemNumber, parsed);
    }
  }

  const retiredIds = new Set<number>([...retiredMap.keys(), ...activeDoneMap.keys()]);
  const retired: ReviewRow[] = [];
  for (const id of retiredIds) {
    const explicit = retiredMap.get(id);
    const doneRow = activeDoneMap.get(id);
    if (explicit) {
      let correction = explicit.correction || doneRow?.correction || '';
      if (doneRow && correction && !/Ask:\s*["\u201c]/i.test(correction)) {
        const ask = doneRow.correction.match(/Ask:\s*["\u201c][^"\u201d]+["\u201d]/i)?.[0];
        if (ask) correction = `${correction} (${ask})`;
      }
      retired.push({
        ...explicit,
        correction,
        sourceRef: doneRow?.sourceRef ?? null,
        misses: doneRow?.misses ?? 0,
        retiredOn: explicit.retiredOn ?? doneRow?.retiredOn ?? null,
      });
    } else if (doneRow) {
      retired.push({ ...doneRow });
    }
  }
  // Items listed as retired should not remain in the active table.
  for (const id of retiredIds) activeMap.delete(id);

  const active = [...activeMap.values()].sort((a, b) => a.itemNumber - b.itemNumber);
  retired.sort((a, b) => a.itemNumber - b.itemNumber);
  return { preamble, active, retired, parseWarnings: warnings };
}

function cleanCellForWrite(value: string): string {
  return value.replace(/\r?\n/g, ' ').trim();
}

export function serializeReview(doc: ParsedReview): string {
  const parts: string[] = [];
  if (doc.preamble.length > 0) {
    parts.push(doc.preamble);
    if (doc.preamble.endsWith('\n\n')) {
      // already separated
    } else if (doc.preamble.endsWith('\n')) {
      parts.push('\n');
    } else {
      parts.push('\n\n');
    }
  }
  parts.push('## Active items\n\n');
  parts.push('| #   | Correction (what to ask) | Source LR | Stage | Next review | Misses |\n');
  parts.push('| --- | --- | --- | --- | --- | --- |\n');
  const active = [...doc.active].sort((a, b) => a.itemNumber - b.itemNumber);
  for (const row of active) {
    parts.push(
      `| ${row.itemNumber} | ${cleanCellForWrite(row.correction)} | ${cleanCellForWrite(row.sourceRef ?? '')} | ${row.stage} | ${row.nextReview} | ${row.misses} |\n`,
    );
  }
  parts.push('\n## Retired items (nailed)\n\n');
  parts.push('| #   | Correction | Retired on |\n');
  parts.push('| --- | --- | --- |\n');
  const retired = [...doc.retired].sort((a, b) => a.itemNumber - b.itemNumber);
  for (const row of retired) {
    parts.push(
      `| ${row.itemNumber} | ${cleanCellForWrite(row.correction)} | ${row.retiredOn ?? ''} |\n`,
    );
  }
  return parts.join('');
}

export function nextReviewItemNumber(doc: ParsedReview): number {
  let max = 0;
  for (const row of doc.active) max = Math.max(max, row.itemNumber);
  for (const row of doc.retired) max = Math.max(max, row.itemNumber);
  return max + 1;
}

export interface ReviewTransitionResult {
  action: 'advanced' | 'retired' | 'reset' | 'created';
  itemNumber: number;
  previousStage: ActiveReviewStage | null;
  newStage: ReviewStage;
  nextReview: string;
  misses: number;
}

export function resetRow(row: ReviewRow, localDate: string): ReviewTransitionResult {
  const previousStage: ActiveReviewStage =
    row.stage === 'retired' ? '1d' : row.stage;
  row.stage = '1d';
  row.nextReview = addLocalDays(localDate, 1);
  row.misses += 1;
  return {
    action: 'reset',
    itemNumber: row.itemNumber,
    previousStage,
    newStage: row.stage,
    nextReview: row.nextReview,
    misses: row.misses,
  };
}

export function advanceRow(row: ReviewRow, localDate: string): ReviewTransitionResult {
  const previousStage: ActiveReviewStage = row.stage === 'retired' ? '1d' : row.stage;
  if (previousStage === '1d') {
    row.stage = '3d';
    row.nextReview = addLocalDays(localDate, 3);
    return {
      action: 'advanced',
      itemNumber: row.itemNumber,
      previousStage,
      newStage: row.stage,
      nextReview: row.nextReview,
      misses: row.misses,
    };
  }
  if (previousStage === '3d') {
    row.stage = '7d';
    row.nextReview = addLocalDays(localDate, 7);
    return {
      action: 'advanced',
      itemNumber: row.itemNumber,
      previousStage,
      newStage: row.stage,
      nextReview: row.nextReview,
      misses: row.misses,
    };
  }
  row.stage = 'retired';
  row.nextReview = 'retired';
  row.retiredOn = localDate;
  return {
    action: 'retired',
    itemNumber: row.itemNumber,
    previousStage,
    newStage: 'retired',
    nextReview: 'retired',
    misses: row.misses,
  };
}
