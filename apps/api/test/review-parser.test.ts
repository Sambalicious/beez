import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  extractRetrievalPrompt,
  parseReview,
  serializeReview,
  splitRowCells,
  type ParsedReview,
  type ReviewRow,
} from '../src/parsers/review';
import { resetRow } from '../src/domain/review-schedule';
import { FIXTURE_WORKSPACE_DIR } from './helpers';

const fixtureReview = readFileSync(join(FIXTURE_WORKSPACE_DIR, 'REVIEW.md'), 'utf8');

describe('REVIEW.md tolerant parser (S01_011, S01_015)', () => {
  it('parses messy real-style tables with extra separator columns, blank lines, and done rows', () => {
    const parsed = parseReview(fixtureReview);
    expect(parsed.parseWarnings).toEqual([]);
    expect(parsed.active.map((row) => row.itemNumber)).toEqual([2, 3, 4, 5, 6]);
    expect(parsed.retired.map((row) => row.itemNumber)).toEqual([1, 7, 8, 9]);
    const item2 = parsed.active.find((row) => row.itemNumber === 2);
    expect(item2?.stage).toBe('1d');
    expect(item2?.nextReview).toBe('2026-08-17');
    expect(item2?.misses).toBe(2);
    expect(item2?.sourceRef).toBe('LR-0006');
    expect(parsed.active.find((row) => row.itemNumber === 4)?.stage).toBe('7d');
    expect(parsed.active.find((row) => row.itemNumber === 4)?.sourceRef).toBe('session-2026-07-18');
  });

  it('deduplicates item numbers across Active and Retired, preferring richer retired metadata', () => {
    const parsed = parseReview(fixtureReview);
    const retired1 = parsed.retired.find((row) => row.itemNumber === 1);
    expect(retired1?.stage).toBe('retired');
    expect(retired1?.retiredOn).toBe('2026-07-15');
    expect(retired1?.correction).toContain('not preinstalled');
    expect(retired1 && extractRetrievalPrompt(retired1.correction)).toBe(
      'What is the defining difference between Type 1 and Type 2?',
    );
    expect(retired1?.misses).toBe(0);
    expect(retired1?.sourceRef).toBe('LR-0005');
    const retired8 = parsed.retired.find((row) => row.itemNumber === 8);
    expect(retired8?.retiredOn).toBe('2026-07-20');
    expect(retired8?.misses).toBe(1);
    expect(retired8 && extractRetrievalPrompt(retired8.correction)).toBe('SSH port 22?');
    const inlineDone = parsed.retired.find((row) => row.itemNumber === 7);
    expect(inlineDone?.retiredOn).toBeNull();
    expect(inlineDone?.misses).toBe(2);
  });

  it('preserves the preamble verbatim', () => {
    const parsed = parseReview(fixtureReview);
    expect(parsed.preamble).toContain('# Spaced Review Tracker');
    expect(parsed.preamble).toContain('## How to run it');
    expect(parsed.preamble.endsWith('## Active items')).toBe(false);
    expect(serializeReview(parsed).startsWith(parsed.preamble)).toBe(true);
  });

  it('extracts retrieval prompts from Ask: "..." and (Ask: "...") without leaking correction text', () => {
    const parsed = parseReview(fixtureReview);
    const item2 = parsed.active.find((row) => row.itemNumber === 2);
    expect(item2 && extractRetrievalPrompt(item2.correction)).toBe('How do pipes work?');
    const item8 = parsed.retired.find((row) => row.itemNumber === 8);
    expect(item8?.correction).toBe('Open port 22 at launch. (Ask: "SSH port 22?")');
    expect(item8 && extractRetrievalPrompt(item8.correction)).toBe('SSH port 22?');
    expect(extractRetrievalPrompt('SSH port 22 should open at launch. (Ask: "SSH port 22?")')).toBe(
      'SSH port 22?',
    );
    expect(extractRetrievalPrompt('A fact about Bash. Ask: "What is a shell?"')).toBe('What is a shell?');
    expect(extractRetrievalPrompt('No prompt marker here.')).toBe('No prompt marker here.');
  });

  it('splits table rows respecting backtick code spans and leading/trailing pipes', () => {
    const cells = splitRowCells(
      '| 24 | Pipe `a | b` transforms a stream. Ask: "What does `|` do?" | LR-0018 | 1d | 2026-08-17 | 4 |',
    );
    expect(cells).toHaveLength(6);
    expect(cells[1]).toBe('Pipe `a | b` transforms a stream. Ask: "What does `|` do?"');
    expect(cells[3]).toBe('1d');
    expect(cells[5]).toBe('4');
  });

  it('warns on malformed rows but still parses valid rows (S01_021)', () => {
    const content = [
      '# Spaced Review Tracker',
      '',
      '## Active items',
      '',
      '| # | Correction | Source LR | Stage | Next review | Misses |',
      '| --- | --- | --- | --- | --- | --- |',
      '| 2 | Valid row. Ask: "Valid?" | LR-0001 | 1d | 2026-12-16 | 1 |',
      '26 | broken row missing leading pipe',
      '| 27 | only two cells |',
      '| 28 | Another valid row. Ask: "Another?" | LR-0002 | 3d | 2026-12-18 | 0 |',
    ].join('\n');
    const parsed = parseReview(content);
    expect(parsed.active.map((row) => row.itemNumber)).toEqual([2, 28]);
    expect(parsed.parseWarnings.length).toBe(2);
    expect(parsed.parseWarnings[0]?.line).toBe(8);
    expect(parsed.parseWarnings[0]?.file).toBe('REVIEW.md');
    expect(parsed.parseWarnings[0]?.message).toContain('line 8'.replace('line', 'Line'));
  });
});

const safeCell = fc.oneof(
  fc.stringMatching(/^[A-Za-z0-9]$/),
  fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9 ,().?:_-]{0,58}[A-Za-z0-9]$/),
);

function rowArbitrary(mode: 'active' | 'retired'): fc.Arbitrary<ReviewRow> {
  const dateArb = fc.integer({ min: 1, max: 28 }).map((day) => `2026-07-${String(day).padStart(2, '0')}`);
  if (mode === 'active') {
    return fc.record({
      itemNumber: fc.integer({ min: 1, max: 500 }),
      correction: safeCell,
      sourceRef: fc.option(fc.stringMatching(/^(LR-[0-9]{4}|session-2026-[0-9]{2}-[0-9]{2})$/), {
        nil: undefined,
      }),
      stage: fc.constantFrom('1d', '3d', '7d') as fc.Arbitrary<'1d' | '3d' | '7d'>,
      nextReview: dateArb,
      misses: fc.integer({ min: 0, max: 20 }),
    }).map((row) => ({
      itemNumber: row.itemNumber,
      correction: row.correction,
      sourceRef: row.sourceRef ?? null,
      stage: row.stage,
      nextReview: row.nextReview,
      misses: row.misses,
      retiredOn: null,
    }));
  }
  return fc
    .record({
      itemNumber: fc.integer({ min: 1, max: 500 }),
      correction: safeCell,
      retiredOn: fc.option(dateArb, { nil: undefined }),
    })
    .map((row) => ({
      itemNumber: row.itemNumber,
      correction: row.correction,
      sourceRef: null,
      stage: 'retired' as const,
      nextReview: 'retired',
      misses: 0,
      retiredOn: row.retiredOn ?? null,
    }));
}

function uniqueById(rows: ReviewRow[]): ReviewRow[] {
  const map = new Map<number, ReviewRow>();
  for (const row of rows) map.set(row.itemNumber, row);
  return [...map.values()].sort((a, b) => a.itemNumber - b.itemNumber);
}

describe('REVIEW.md writer round-trip property (S02_020)', () => {
  it('parse(serialize(parse(x))) preserves all row data and canonical output is idempotent', () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[A-Za-z0-9 #\-().\n]{0,120}$/),
        fc.array(rowArbitrary('active'), { maxLength: 15 }),
        fc.array(rowArbitrary('retired'), { maxLength: 15 }),
        (rawPreamble, rawActive, rawRetired) => {
          const active = uniqueById(rawActive).filter((row) => row.nextReview !== 'retired');
          const retired = uniqueById(rawRetired).filter(
            (row) => !active.some((candidate) => candidate.itemNumber === row.itemNumber),
          );
          const preamble = `# Preamble\n${rawPreamble}\n\n`;
          const doc: ParsedReview = { preamble, active, retired, parseWarnings: [] };
          const serialized = serializeReview(doc);
          const reparsed = parseReview(serialized);
          expect(reparsed.parseWarnings).toEqual([]);
          expect(reparsed.preamble).toBe(preamble.endsWith('\n\n') ? preamble : `${preamble}\n`);
          expect(reparsed.active).toEqual(active);
          expect(reparsed.retired).toEqual(retired);
          expect(serializeReview(reparsed)).toBe(serialized);
        },
      ),
      { numRuns: 60 },
    );
  });

  it('preserves untouched rows and preamble when one active row changes (S02_020)', () => {
    const parsed = parseReview(fixtureReview);
    const before = serializeReview(parsed);
    const target = parsed.active.find((row) => row.itemNumber === 2);
    expect(target).toBeDefined();
    const result = resetRow(target as ReviewRow, '2026-12-15');
    expect(result.action).toBe('reset');
    const after = serializeReview(parsed);
    expect(after.startsWith(parsed.preamble)).toBe(true);
    expect(after).toContain('## How to run it');
    for (const row of parsed.active) {
      if (row.itemNumber === 2) continue;
      expect(after).toContain(row.correction);
    }
    for (const row of parsed.retired) {
      expect(after).toContain(row.correction);
    }
    expect(before).not.toBe(after);
  });
});
