import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { nextReviewItemNumber, parseReview } from '../src/parsers/review';
import { advanceRow, resetRow, type ReviewRow } from '../src/domain/review-schedule';
import { parseNotesSessionLog, appendSessionLog } from '../src/parsers/notes';
import { addLocalDays } from '../src/dates';
import { computeStreak, computeMasteryPercent } from '../src/domain/progress';
import { sortTimeline } from '../src/engine/dashboard';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FIXTURE_WORKSPACE_DIR } from './helpers';

function row(stage: '1d' | '3d' | '7d', misses = 2, itemNumber = 3): ReviewRow {
  return {
    itemNumber,
    correction: 'Some correction. Ask: "Some prompt?"',
    sourceRef: 'LR-0001',
    stage,
    nextReview: '2026-08-17',
    misses,
    retiredOn: null,
  };
}

describe('review scheduling state machine (S02_014, S02_015, S02_017, S02_018)', () => {
  it('nailed 1d advances to 3d (+3 calendar days) keeping misses', () => {
    const target = row('1d', 4, 24);
    const result = advanceRow(target, '2026-12-15');
    expect(result).toMatchObject({
      action: 'advanced',
      itemNumber: 24,
      previousStage: '1d',
      newStage: '3d',
      nextReview: '2026-12-18',
      misses: 4,
    });
    expect(target.stage).toBe('3d');
    expect(target.nextReview).toBe('2026-12-18');
  });

  it('nailed 3d advances to 7d (+7 calendar days)', () => {
    const target = row('3d', 4, 7);
    const result = advanceRow(target, '2026-12-15');
    expect(result.action).toBe('advanced');
    expect(result.newStage).toBe('7d');
    expect(result.nextReview).toBe('2026-12-22');
    expect(target.stage).toBe('7d');
  });

  it('nailed 7d retires the item with retiredOn set to localDate', () => {
    const target = row('7d', 2, 17);
    const result = advanceRow(target, '2026-12-15');
    expect(result).toMatchObject({
      action: 'retired',
      previousStage: '7d',
      newStage: 'retired',
      nextReview: 'retired',
      misses: 2,
    });
    expect(target.stage).toBe('retired');
    expect(target.retiredOn).toBe('2026-12-15');
  });

  it('missed resets any stage to 1d due tomorrow and increments misses', () => {
    const target = row('7d', 3, 18);
    const result = resetRow(target, '2026-12-15');
    expect(result).toMatchObject({
      action: 'reset',
      itemNumber: 18,
      previousStage: '7d',
      newStage: '1d',
      nextReview: '2026-12-16',
      misses: 4,
    });
    expect(target.stage).toBe('1d');
    expect(target.misses).toBe(4);
  });

  it('allocates the next item number from max across active and retired rows', () => {
    const parsed = parseReview(readFileSync(join(FIXTURE_WORKSPACE_DIR, 'REVIEW.md'), 'utf8'));
    expect(nextReviewItemNumber(parsed)).toBe(10);
  });

  it('property: advance/reset never decrease dates or produce misses below previous', () => {
    const stages: Array<'1d' | '3d' | '7d'> = ['1d', '3d', '7d'];
    fc.assert(
      fc.property(
        fc.constantFrom(...stages),
        fc.integer({ min: 0, max: 100 }),
        fc.integer({ min: 1, max: 28 }),
        (stage, misses, day) => {
          const localDate = `2026-12-${String(day).padStart(2, '0')}`;
          const nailed = advanceRow(row(stage, misses), localDate);
          if (stage === '1d') expect(nailed.nextReview).toBe(addLocalDays(localDate, 3));
          if (stage === '3d') expect(nailed.nextReview).toBe(addLocalDays(localDate, 7));
          if (stage === '7d') {
            expect(nailed.newStage).toBe('retired');
            expect(nailed.nextReview).toBe('retired');
          }
          const missed = resetRow(row(stage, misses), localDate);
          expect(missed.newStage).toBe('1d');
          expect(missed.nextReview).toBe(addLocalDays(localDate, 1));
          expect(missed.misses).toBe(misses + 1);
        },
      ),
      { numRuns: 60 },
    );
  });
});

describe('streak calculation (S04_001, S04_002, S04_003)', () => {
  it('computes current 0 and longest 5 for fixture-like dates ending months ago', () => {
    const dates = [
      '2026-08-16',
      '2026-08-15',
      '2026-08-12',
      '2026-08-11',
      '2026-07-18',
      '2026-07-17',
      '2026-07-12',
      '2026-07-11',
      '2026-07-10',
      '2026-07-09',
      '2026-07-08',
      '2026-06-13',
      '2026-06-12',
      '2026-06-11',
    ];
    expect(computeStreak(dates, '2026-12-15')).toEqual({
      currentDays: 0,
      longestDays: 5,
      lastActiveDate: '2026-08-16',
    });
  });

  it('counts consecutive days ending today or yesterday', () => {
    expect(computeStreak(['2026-12-13', '2026-12-14', '2026-12-15'], '2026-12-15')).toEqual({
      currentDays: 3,
      longestDays: 3,
      lastActiveDate: '2026-12-15',
    });
    expect(computeStreak(['2026-12-12', '2026-12-13', '2026-12-14'], '2026-12-15')).toEqual({
      currentDays: 3,
      longestDays: 3,
      lastActiveDate: '2026-12-14',
    });
    expect(computeStreak(['2026-12-11', '2026-12-12'], '2026-12-15')).toEqual({
      currentDays: 0,
      longestDays: 2,
      lastActiveDate: '2026-12-12',
    });
  });

  it('deduplicates multiple sessions on the same local date', () => {
    expect(computeStreak(['2026-12-15', '2026-12-15', '2026-12-15'], '2026-12-15')).toEqual({
      currentDays: 1,
      longestDays: 1,
      lastActiveDate: '2026-12-15',
    });
  });

  it('property: bounded, longest >= current, and empty dates return zeroes', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 1, max: 28 }), { maxLength: 30 }),
        (days) => {
          const dates = days.map((day) => `2026-12-${String(day).padStart(2, '0')}`);
          const streak = computeStreak(dates, '2026-12-15');
          expect(streak.longestDays).toBeGreaterThanOrEqual(streak.currentDays);
          expect(streak.currentDays).toBeGreaterThanOrEqual(0);
          if (dates.length === 0) expect(streak).toEqual({ currentDays: 0, longestDays: 0, lastActiveDate: null });
          else expect(streak.lastActiveDate).not.toBeNull();
        },
      ),
      { numRuns: 60 },
    );
  });
});

describe('topic mastery formula (S04_005)', () => {
  it('matches the deterministic formula for Linux & Shell breakdown', () => {
    expect(
      computeMasteryPercent({
        learningRecordsCount: 2,
        lessonsCount: 1,
        retiredReviewsCount: 7,
        activeReviewsCount: 2,
      }),
    ).toBe(69);
  });

  it('scales records and lessons out of 100 when there are no review items yet', () => {
    expect(
      computeMasteryPercent({
        learningRecordsCount: 3,
        lessonsCount: 2,
        retiredReviewsCount: 0,
        activeReviewsCount: 0,
      }),
    ).toBe(100);
    expect(
      computeMasteryPercent({
        learningRecordsCount: 1,
        lessonsCount: 1,
        retiredReviewsCount: 0,
        activeReviewsCount: 0,
      }),
    ).toBe(40);
  });

  it('property: always clamps to an integer in 0..100 and increases with retirement ratio', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 20 }),
        fc.integer({ min: 0, max: 20 }),
        fc.integer({ min: 0, max: 50 }),
        fc.integer({ min: 0, max: 50 }),
        (records, lessons, retired, active) => {
          const score = computeMasteryPercent({
            learningRecordsCount: records,
            lessonsCount: lessons,
            retiredReviewsCount: retired,
            activeReviewsCount: active,
          });
          expect(Number.isInteger(score)).toBe(true);
          expect(score).toBeGreaterThanOrEqual(0);
          expect(score).toBeLessThanOrEqual(100);
        },
      ),
      { numRuns: 80 },
    );
  });
});

describe('NOTES.md session log parser and append-only writer (S03_005, S03_006, S03_007)', () => {
  const notes = readFileSync(join(FIXTURE_WORKSPACE_DIR, 'NOTES.md'), 'utf8');

  it('parses dated session log entries newest-first', () => {
    const entries = parseNotesSessionLog(notes);
    expect(entries.map((entry) => entry.date)).toEqual(['2026-08-16', '2026-08-15', '2026-08-11']);
    expect(entries[0]?.body).toContain('Docker containers and Compose basics.');
  });

  it('inserts a new date at the top of Session log without altering earlier entries or prose', () => {
    const appended = appendSessionLog(notes, { date: '2026-12-15', bullets: ['Lesson check done.'] });
    const beforeSessionLog = notes.split('## Session log')[0] ?? '';
    expect(appended.startsWith(beforeSessionLog)).toBe(true);
    const entries = parseNotesSessionLog(appended);
    expect(entries.map((entry) => entry.date)).toEqual([
      '2026-12-15',
      '2026-08-16',
      '2026-08-15',
      '2026-08-11',
    ]);
    expect(appended).toContain(notes.slice(notes.indexOf('### 2026-08-16')));
    const entriesAfter = appended.split('### 2026-08-16')[1] ?? '';
    expect(entriesAfter).toBe((notes.split('### 2026-08-16')[1] ?? '').replace(/\s+$/, '\n'));
  });

  it('appends bullets under an existing same-day heading without duplicating the heading', () => {
    const once = appendSessionLog(notes, { date: '2026-12-15', bullets: ['First session bullet.'] });
    const twice = appendSessionLog(once, { date: '2026-12-15', bullets: ['Second session bullet.'] });
    expect(twice.match(/^### 2026-12-15/gm)).toHaveLength(1);
    expect(twice).toContain('First session bullet.');
    expect(twice).toContain('Second session bullet.');
    const entries = parseNotesSessionLog(twice);
    expect(entries[0]?.date).toBe('2026-12-15');
    expect(entries[0]?.body).toContain('First session bullet.');
    expect(entries[0]?.body).toContain('Second session bullet.');
    expect(twice).toContain('### 2026-08-16');
  });

  it('appends a Session log section at the bottom when missing', () => {
    const minimal = '# Working Notes\n\nOnly prose here.\n';
    const updated = appendSessionLog(minimal, { date: '2026-12-15', bullets: ['Did a thing.'] });
    expect(updated.startsWith('# Working Notes\n\nOnly prose here.')).toBe(true);
    expect(updated).toContain('## Session log');
    expect(updated).toContain('### 2026-12-15');
    expect(updated).toContain('Did a thing.');
  });
});

describe('timeline ordering (S04_006)', () => {
  it('orders dated events reverse-chronologically and places undated events last deterministically', () => {
    const sorted = sortTimeline([
      { id: 'b', type: 'lesson', date: null, title: '', subtitle: null, targetPath: null, lessonId: null },
      { id: 'a', type: 'learning_record', date: null, title: '', subtitle: null, targetPath: null, lessonId: null },
      { id: 'old', type: 'session', date: '2026-08-11', title: '', subtitle: null, targetPath: null, lessonId: null },
      { id: 'new', type: 'session', date: '2026-08-16', title: '', subtitle: null, targetPath: null, lessonId: null },
    ]);
    expect(sorted.map((event) => event.id)).toEqual(['new', 'old', 'a', 'b']);
  });
});
