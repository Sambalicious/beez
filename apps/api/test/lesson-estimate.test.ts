import { describe, expect, it } from 'vitest';
import { estimateLessonMinutes } from '../src/parsers/lessons';

const words = (count: number) => Array.from({ length: count }, (_, index) => `word${index}`).join(' ');

describe('lesson time estimate', () => {
  it('estimates completion time from visible prose only', () => {
    const html = `<html><head><title>${words(400)}</title><style>.x { content: "${words(400)}"; }</style></head><body><script>${words(400)}</script><p>${words(150)}</p></body></html>`;
    expect(estimateLessonMinutes(html)).toBe(1);
    expect(estimateLessonMinutes(`<p>${words(151)}</p>`)).toBe(2);
    expect(estimateLessonMinutes(`<p>${words(1500)}</p>`)).toBe(10);
  });

  it('returns one minute for empty prose and ignores text in attributes', () => {
    expect(estimateLessonMinutes('')).toBe(1);
    expect(estimateLessonMinutes(`<img alt="${words(500)}">`)).toBe(1);
  });
});
