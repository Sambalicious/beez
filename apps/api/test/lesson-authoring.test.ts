import { describe, expect, it } from 'vitest';
import type { GenerateLessonPlanAi, LessonSectionDraft } from '../src/ai/prompts';
import {
  lessonAllowedNumbers,
  lessonPlanIssues,
  lessonSectionIssues,
  normalizeLessonPlan,
} from '../src/engine/lesson-authoring';
import { renderLessonSectionBody } from '../src/parsers/lessons';

const validPlan: GenerateLessonPlanAi = {
  slug: 'http-caching-product-pages',
  title: 'HTTP Caching for Product Pages',
  subtitle: 'Explain how a shared cache turns repeated product requests into fast cache hits.',
  kicker: 'HTTP caching',
  callout: 'Serving 90% of requests from a shared cache cuts 10,000 origin requests per second to 1,000.',
  scenario:
    'A shop product page receives 10,000 requests per second and each origin query takes 50 ms. A shared cache serves 90% of those requests from memory, leaving 1,000 requests per second for the database.',
  sections: [
    {
      role: 'problem',
      heading: 'The origin bottleneck',
      focus: 'Show how 10,000 database queries per second strain the product page and why a bigger database alone does not remove repeated work.',
    },
    {
      role: 'mechanism',
      heading: 'How a shared cache works',
      focus: 'Trace a request through cache lookup, a cache hit, and a cache miss that stores the response for the next request.',
    },
    {
      role: 'workedExample',
      heading: 'A request trace with numbers',
      focus: 'Trace 10,000 requests at a 90% hit rate: 9,000 hits and 1,000 database queries per second.',
    },
    {
      role: 'tradeoffs',
      heading: 'Stale data and memory cost',
      focus: 'Explain stale product prices and bounded memory, with one concrete mitigation for each failure mode.',
    },
    {
      role: 'check',
      heading: 'Check yourself',
      focus: 'Recap the hit rate and database load, then ask one recall, one applied, and one trade-off question.',
    },
  ],
  workedExample: {
    kind: 'numbers',
    outline: 'At 10,000 requests per second and a 90% hit rate, 9,000 requests are cache hits and 1,000 reach the database.',
  },
  relatedLinks: [],
  primarySource: {
    title: 'MDN HTTP caching',
    url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Caching',
    note: 'Official reference for HTTP caching.',
  },
  followUpPrompt: 'How would you set a TTL for a product price that changes every hour?',
};

describe('lesson plan validation', () => {
  it('accepts a concrete five-section plan', () => {
    expect(lessonPlanIssues(validPlan)).toEqual([]);
  });

  it('rejects the wrong number or order of section roles', () => {
    const wrongOrder = { ...validPlan, sections: [...validPlan.sections].reverse() };
    expect(lessonPlanIssues(wrongOrder).join(' ')).toMatch(/exactly 5 sections|in that order/);
    const short = { ...validPlan, sections: validPlan.sections.slice(0, 3) };
    expect(lessonPlanIssues(short).join(' ')).toMatch(/exactly 5 sections/);
  });

  it('rejects a vague scenario, thin focus, thin worked example, and hype wording', () => {
    const weak: GenerateLessonPlanAi = {
      ...validPlan,
      title: 'Mastering HTTP Caching',
      subtitle: 'Discover how caching can help a shop.',
      callout: 'Caching is a critical technique that can significantly reduce load.',
      scenario: 'A website is slow under load.',
      sections: validPlan.sections.map((section) => ({ ...section, focus: 'Explain caching.' })),
      workedExample: { kind: 'numbers', outline: 'Trace a request.' },
    };
    const issues = lessonPlanIssues(weak).join(' ');
    expect(issues).toMatch(/scenario: describe one concrete running scenario/);
    expect(issues).toMatch(/focus must say exactly what to explain/);
    expect(issues).toMatch(/workedExample\.outline/);
    expect(issues).toMatch(/remove hype words/);
    expect(issues).toMatch(/subtitle: say what the reader can explain/);
  });

  it('normalizes a plan back to the five roles in order', () => {
    const partial = {
      ...validPlan,
      sections: [validPlan.sections[0]!, validPlan.sections[2]!],
    };
    const normalized = normalizeLessonPlan(partial);
    expect(normalized.sections.map((section) => section.role)).toEqual([
      'problem',
      'mechanism',
      'workedExample',
      'tradeoffs',
      'check',
    ]);
    expect(normalized.sections[0]?.heading).toBe('The origin bottleneck');
    expect(normalized.sections.find((section) => section.role === 'tradeoffs')?.heading).toBe(
      'Trade-offs and failure modes',
    );
  });

  it('collects allowed numbers from the plan and normalizes thousands separators', () => {
    const allowed = lessonAllowedNumbers(validPlan);
    expect(allowed.has('10000')).toBe(true);
    expect(allowed.has('1000')).toBe(true);
    expect(allowed.has('90')).toBe(true);
    expect(allowed.has('9000')).toBe(true);
    expect(allowed.has('50')).toBe(true);
  });
});

const developedProblem: LessonSectionDraft = {
  heading: 'The origin bottleneck',
  paragraphs: [
    'At 10,000 requests per second, the product page sends every request to the same database query. Even when the query takes only 50 ms of database work, the same row is fetched again and again while the queue of waiting requests grows and users watch a spinner.',
    'Adding a larger database does not remove the repeated work: it only gives the same query more room to run. A cache can hold the result that one request already paid for, so the next 1,000 requests reuse it instead of asking the origin again.',
  ],
};

describe('lesson section validation', () => {
  const allowed = lessonAllowedNumbers(validPlan);

  it('accepts developed explanatory prose that reuses plan numbers', () => {
    expect(lessonSectionIssues('problem', 'numbers', developedProblem, allowed)).toEqual([]);
  });

  it('flags invented numbers and numbers that are absent from the plan', () => {
    const invented: LessonSectionDraft = {
      ...developedProblem,
      paragraphs: [
        `${developedProblem.paragraphs[0]} A second cache server costs 300 dollars per hour.`,
        developedProblem.paragraphs[1]!,
      ],
    };
    const issues = lessonSectionIssues('problem', 'numbers', invented, allowed).join(' ');
    expect(issues).toMatch(/not in the plan: 300/);
  });

  it('flags thin paragraphs and sections that lack the minimum depth', () => {
    const thin: LessonSectionDraft = { heading: 'Too thin', paragraphs: ['Caching is fast.', 'It avoids the database.'] };
    const issues = lessonSectionIssues('mechanism', 'numbers', thin, allowed).join(' ');
    expect(issues).toMatch(/too short/);
    expect(issues).toMatch(/only \d+ characters of explanation/);
  });

  it('requires the planned code example and a numeric trace when promised', () => {
    expect(lessonSectionIssues('workedExample', 'code', developedProblem, allowed).join(' ')).toMatch(
      /include a short code snippet in the code field/,
    );
    const noNumbers: LessonSectionDraft = {
      heading: 'Trace',
      paragraphs: [
        'A request arrives at the product page and asks the cache for the current content. The cache answers from memory, so the page returns quickly and the origin is never contacted for that request at all.',
        'When the cache has no copy, the request goes to the origin and the response is stored for the next caller. The next caller then sees the faster path through the cache instead of the slower origin.',
      ],
    };
    expect(lessonSectionIssues('workedExample', 'numbers', noNumbers, allowed).join(' ')).toMatch(
      /trace the worked example with concrete numbers/,
    );
  });

  it('accepts a check section with one recap and three single-question prompts', () => {
    const check: LessonSectionDraft = {
      heading: 'Check yourself',
      paragraphs: [
        'A shared cache answers most of the 10,000 requests from memory, so only 1,000 reach the origin. The hit rate decides how much database work remains, while a time-to-live decides how long stale data can survive.',
      ],
      questions: [
        'What does a cache hit return without asking the origin?',
        'If a new page receives 20,000 requests per second with an 80% hit rate, how many reach the origin?',
        'Why does a longer time-to-live create a trade-off between speed and freshness?',
      ],
    };
    expect(lessonSectionIssues('check', 'numbers', check, allowed)).toEqual([]);
  });

  it('rejects questions with an answer, two question marks, or no question mark', () => {
    const check: LessonSectionDraft = {
      heading: 'Check yourself',
      paragraphs: [
        'A shared cache answers most of the 10,000 requests from memory, so only 1,000 reach the origin. The hit rate decides how much database work remains.',
      ],
      questions: [
        'What is the hit rate? 90%?',
        'Explain why caching helps.',
        'Why does a longer time-to-live create a trade-off without a question mark',
      ],
    };
    const issues = lessonSectionIssues('check', 'numbers', check, allowed).join(' ');
    expect(issues).toMatch(/questions\[0\]: write one interrogative sentence with a single "\?" at the end and no answer/);
    expect(issues).toMatch(/questions\[1\]: write one interrogative sentence/);
    expect(issues).toMatch(/questions\[2\]: write one interrogative sentence/);
  });

  it('flags invented numbers in the recap but allows new example values in application questions', () => {
    const check: LessonSectionDraft = {
      heading: 'Check yourself',
      paragraphs: [
        'A shared cache answers most of the 10,000 requests from memory, so only 1,000 reach the origin, saving 75% of the work. The hit rate decides how much database work remains.',
      ],
      questions: [
        'What does a cache hit return without asking the origin?',
        'If a new page receives 20,000 requests per second with an 80% hit rate, how many reach the origin?',
        'Why does a longer time-to-live create a trade-off between speed and freshness?',
      ],
    };
    const issues = lessonSectionIssues('check', 'numbers', check, allowed).join(' ');
    expect(issues).toMatch(/not in the plan: 75/);
  });
});

describe('lesson section body rendering', () => {
  it('escapes prose, converts inline backticks to code, strips code fences, and renders questions as a list', () => {
    const html = renderLessonSectionBody({
      paragraphs: ['Use `on` and <script>alert(1)</script> safely.', 'A second paragraph with **plain** text.'],
      code: { language: 'yaml', source: '```yaml\nname: ci\non: [push]\n```' },
      questions: ['What starts the workflow?', 'Why does <b>needs</b> matter?'],
    });
    expect(html).toContain('<p>Use <code>on</code> and &lt;script&gt;alert(1)&lt;/script&gt; safely.</p>');
    expect(html).toContain('<p>A second paragraph with **plain** text.</p>');
    expect(html).toContain('<pre><code>name: ci\non: [push]</code></pre>');
    expect(html).not.toContain('```');
    expect(html).not.toContain('<script>');
    expect(html).toContain('<ol><li>What starts the workflow?</li><li>Why does &lt;b&gt;needs&lt;/b&gt; matter?</li></ol>');
  });
});
