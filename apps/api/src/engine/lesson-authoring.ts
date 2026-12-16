import { z } from 'zod';
import {
  lessonCheckSectionSchema,
  lessonCodeExampleSectionSchema,
  lessonExplanationSectionSchema,
  lessonSectionRoles,
  generateLessonPlanSchema,
  type GenerateLessonPlanAi,
  type LessonSectionDraft,
  type LessonSectionRole,
} from '../ai/prompts';

const DEFAULT_SECTION_HEADINGS: Record<LessonSectionRole, string> = {
  problem: 'The problem',
  mechanism: 'How it works',
  workedExample: 'Worked example',
  tradeoffs: 'Trade-offs and failure modes',
  check: 'Check yourself',
};

const DEFAULT_SECTION_FOCUS: Record<LessonSectionRole, string> = {
  problem: 'Open inside the running scenario and show what goes wrong, why it happens, and why the obvious fix is not enough.',
  mechanism: 'Explain how the idea works step by step in the running scenario and define each term when the scenario needs it.',
  workedExample: 'Trace the running scenario with concrete values or a short code snippet, showing the input, intermediate steps, and result.',
  tradeoffs: 'Show when the idea breaks or costs too much, with at least two failure modes and a concrete mitigation for each.',
  check: 'Recap the core idea in 3 to 4 sentences, then ask 3 questions that move from recall to applying the idea to a trade-off.',
};

const HYPE_PATTERN =
  /\b(?:mastering|crucial|essential|critical|significant(?:ly)?|discover|optimize|delve|seamless|robust|in the realm of|it is important to note)\b/i;

const SLOP_RULE =
  'Avoid hype and filler words: mastering, critical, crucial, essential, key, important, powerful, comprehensive, robust, seamless, significant, discover, understand, optimize, leverage, delve, "in the realm of", "it is important to note", "various", "several". Prefer concrete nouns, verbs, and numbers.';

const STYLE_EXAMPLE = `Match this level of explanation (do not reuse the topic):
BAD: "Cache invalidation: ensuring that the cache is updated when the underlying data changes is crucial. Failure to do so can lead to stale data."
GOOD: "Suppose a shopper changes their delivery address, but the profile endpoint keeps serving the cached copy for another ten minutes. The user sees the old address at checkout and loses trust in the page. That is a cache invalidation bug: the cache holds a value that used to be true. One fix is to delete the cache key whenever the profile is updated; another is to give the entry a short TTL so the error corrects itself."`;

function stripSchemaDialect(schema: Record<string, unknown>): Record<string, unknown> {
  const { $schema: _dialect, ...rest } = schema;
  return rest;
}

export function lessonPlanJsonSchema(): Record<string, unknown> {
  return stripSchemaDialect(z.toJSONSchema(generateLessonPlanSchema, { target: 'draft-7' }) as Record<string, unknown>);
}

export function lessonSectionSchemaFor(
  role: LessonSectionRole,
  workedKind: 'numbers' | 'code',
): { schema: z.ZodType<LessonSectionDraft>; jsonSchema: Record<string, unknown> } {
  const schema =
    role === 'check'
      ? lessonCheckSectionSchema
      : role === 'workedExample' && workedKind === 'code'
        ? lessonCodeExampleSectionSchema
        : lessonExplanationSectionSchema;
  return {
    schema,
    jsonSchema: stripSchemaDialect(z.toJSONSchema(schema, { target: 'draft-7' }) as Record<string, unknown>),
  };
}

export function buildLessonPlanSystem(focus: string | null): string {
  const topicRule = focus
    ? 'Use the learner-provided topic focus from the user data as the lesson topic.'
    : 'Choose the next best Zone of Proximal Development topic from the mission, learning records, notes, and resources.';
  return [
    'You are designing ONE lesson that explains an idea deeply to a working software engineer preparing for interviews. A lesson is not a list of terms. You are writing a plan for a writer, not the lesson itself.',
    topicRule,
    'Design rules:',
    '1. Pick ONE concrete running scenario with a specific setting, request path, and numbers. For example: a shop product page receiving 10,000 requests per second, each querying Postgres for 50 ms; or a payment worker that retries a charge twice. Write 2 or 3 sentences (at least 20 words). The scenario must make the topic problem obvious and must be reused in every section. Use per-second rates only; never convert them into per-minute or per-hour totals.',
    '2. The lesson always has exactly five sections, in this order. Choose a short, concrete heading for each (never "Introduction to..." or "Understanding..."):',
    '- role "problem": open inside the scenario and show what goes wrong and why the obvious fix is not enough.',
    '- role "mechanism": explain how the idea works step by step, introducing each term when the scenario needs it.',
    '- role "workedExample": trace the scenario with concrete values or a short code snippet, showing input, intermediate steps, and result.',
    '- role "tradeoffs": show when the idea breaks or costs too much, with at least two failure modes and a concrete mitigation for each.',
    '- role "check": recap the core idea, then ask 3 questions: one recall, one applying the idea to a new case, one explaining a trade-off.',
    '3. For each section write "focus": at most 30 words telling the writer exactly what to explain and which specific details, numbers, or code to use. Make it concrete enough that two writers would produce the same explanation.',
    '4. workedExample describes the exact trace to use. "kind" is "code" or "numbers". "code" uses a short snippet in a named language; "numbers" traces one request or unit using the scenario values and at most one simple percentage split. Never ask for totals, averages, latency sums, or unit conversions. "outline" is at most 40 words and must include every number the sections need (for example: 10,000 requests per second, 90% hit rate, 9,000 cache hits, 1,000 database queries). Sections may only reuse numbers that appear somewhere in this plan.',
    '5. title is specific and concrete: name the idea and the scenario or payoff. Never start with Mastering, Understanding, Introduction, Learn, or A Guide to.',
    '6. kicker is a 2 to 4 word topic label (for example "Backend caching").',
    '7. subtitle is one concrete sentence saying what the reader will be able to explain or do. Never start it with Learn, Understand, Discover, Explore, or Master.',
    '8. callout is one concrete cause-and-effect sentence with a number from the scenario. For example: "Serving 90% of requests from memory cuts 10,000 database queries per second to 1,000." It is not a teaser or a question, and never says "X is critical/essential/important" or "X can significantly help".',
    '9. followUpPrompt asks the learner to apply the idea in a new situation. relatedLinks is [].',
    '10. Prefer a directly relevant source from RESOURCES.md and include its URL. If no resource fits the topic, use the official documentation root URL for the main tool or concept in the lesson (for example https://redis.io for Redis). Never invent a deep link or use an unrelated resource. url is required.',
    '11. Keep the plan compact: scenario at most 3 sentences, each focus at most 30 words, workedExample outline at most 40 words.',
    SLOP_RULE,
    'Return JSON shape: {"slug":string,"title":string,"subtitle":string,"kicker":string,"callout":string,"scenario":string,"sections":[{"role":"problem"|"mechanism"|"workedExample"|"tradeoffs"|"check","heading":string,"focus":string}],"workedExample":{"kind":"numbers"|"code","outline":string},"relatedLinks":[{"label":string,"href":string}],"primarySource":{"title":string,"url":string,"note":string},"followUpPrompt":string}.',
  ].join('\n');
}

export function lessonPlanIssues(plan: GenerateLessonPlanAi): string[] {
  const issues: string[] = [];
  if (plan.sections.length !== 5) {
    issues.push(`sections: the plan must have exactly 5 sections, not ${plan.sections.length}`);
  } else if (!lessonSectionRoles.every((role, index) => plan.sections[index]?.role === role)) {
    issues.push('sections: use the roles problem, mechanism, workedExample, tradeoffs, check in that order');
  }
  if (plan.scenario.trim().length < 80) {
    issues.push('scenario: describe one concrete running scenario in 2 to 3 sentences (at least 20 words) with specific details and numbers');
  } else if (!/\d/.test(plan.scenario)) {
    issues.push('scenario: include at least one concrete number or value');
  }
  plan.sections.forEach((section, index) => {
    if (section.focus.trim().length < 60) {
      issues.push(
        `sections[${index}] (${section.heading}): focus must say exactly what to explain and which details, numbers, or code to use`,
      );
    }
  });
  if (plan.workedExample.outline.trim().length < 50) {
    issues.push('workedExample.outline: describe the exact trace, values, or code idea to use');
  }
  if (HYPE_PATTERN.test(plan.title) || HYPE_PATTERN.test(plan.callout)) {
    issues.push('title/callout: remove hype words and state one concrete cause-and-effect insight with a number from the scenario');
  }
  if (/^(?:learn|understand|discover|explore|master)\b/i.test(plan.subtitle.trim())) {
    issues.push('subtitle: say what the reader can explain or do without starting with Learn, Understand, Discover, Explore, or Master');
  }
  return issues;
}

export function normalizeLessonPlan(plan: GenerateLessonPlanAi): GenerateLessonPlanAi {
  const byRole = new Map<LessonSectionRole, GenerateLessonPlanAi['sections'][number]>();
  for (const section of plan.sections) {
    if (!byRole.has(section.role)) byRole.set(section.role, section);
  }
  return {
    ...plan,
    sections: lessonSectionRoles.map(
      (role) =>
        byRole.get(role) ?? {
          role,
          heading: DEFAULT_SECTION_HEADINGS[role],
          focus: DEFAULT_SECTION_FOCUS[role],
        },
    ),
  };
}

export function buildLessonSectionSystem(
  plan: GenerateLessonPlanAi,
  section: GenerateLessonPlanAi['sections'][number],
  index: number,
): string {
  const role = section.role;
  const worked = plan.workedExample;
  const roleInstruction = (() => {
    switch (role) {
      case 'problem':
        return 'Write the "problem" section. Open inside the running scenario and show exactly what goes wrong. Walk through cause and effect step by step, then explain why the obvious fix is not enough. Use only the numbers from the plan; do not invent new calculations. Do not name the solution yet beyond hinting at the idea the lesson will teach. Write exactly 2 paragraphs of 70 to 110 words each.';
      case 'mechanism':
        return 'Write the "mechanism" section. Explain how the idea works step by step in the same running scenario. Introduce each term only as the scenario needs it, and say what the system does, what changes, and why that produces the benefit. Write exactly 2 paragraphs of 70 to 110 words each.';
      case 'workedExample':
        return `Write the "workedExample" section. ${
          worked.kind === 'code'
            ? 'Put a short runnable-style code snippet in the "code" field (not in paragraphs) and explain it in the paragraphs.'
            : 'Trace one request or unit through the idea using the plan values. Use at most one simple percentage split (for example: 90% of 10,000 requests per second means 9,000 cache hits and 1,000 database queries). Do not add, average, or total latencies, do not report totals in milliseconds, and do not convert rates to per-minute or per-hour values. If a calculation is not a simple percentage split, describe the effect in words instead.'
        } Follow this trace: ${worked.outline} Show the input, the intermediate steps, and the result, and compare with what happened before the idea was applied. Write exactly 2 paragraphs of 65 to 100 words each around the trace.`;
      case 'tradeoffs':
        return 'Write the "tradeoffs" section. In the same running scenario, show when the idea breaks or costs too much. Explain at least two failure modes and a concrete mitigation for each. Name the trade-off instead of saying "it depends". Do not quantify costs with invented percentages or multiples; use only the plan numbers or a simple percentage split. Only name a technique if you explain what it does in the same paragraph. Write exactly 2 paragraphs of 70 to 110 words each.';
      case 'check':
        return 'Write the "check" section. Paragraph 1 recaps the core idea in 3 to 4 sentences, using the running scenario; introduce no new concepts. Then write exactly 3 questions in "questions". Each question must be a single interrogative sentence ending with one question mark: do not include the answer, a hint, or a second question. Increase difficulty: one recall question, one that applies the idea to a new situation, and one that asks the learner to explain a trade-off. Do not put the questions in paragraphs.';
    }
  })();

  const shapeFields =
    role === 'check'
      ? '"heading":string,"paragraphs":string[],"questions":string[]'
      : role === 'workedExample' && worked.kind === 'code'
        ? '"heading":string,"paragraphs":string[],"code":{"language":string,"source":string}'
        : '"heading":string,"paragraphs":string[]';

  return [
    'You are writing one section of a five-section lesson. Follow the plan and the section instructions. Do not write the other sections.',
    `Lesson title: ${plan.title}`,
    `Running scenario (use it in every paragraph): ${plan.scenario}`,
    `Central idea: ${plan.callout}`,
    `Section ${index + 1} of 5. Role: ${role}`,
    `Heading: ${section.heading}`,
    `What this section must teach: ${section.focus}`,
    '',
    roleInstruction,
    '',
    'Style rules for every paragraph:',
    '- Plain prose only: no bullet lists, no markdown, no HTML, no headings. Inline code may be wrapped in backticks.',
    '- Every paragraph must explain cause and effect, not just define a term. Name what triggers what, and what the user or system observes.',
    '- Use simple, specific words and realistic numbers. Do not invent statistics. Do not introduce unrelated tools or clouds.',
    '- Use only numbers that already appear somewhere in the plan (scenario, workedExample outline, callout, or section focus). Never invent a new latency, percentage, multiple, or total in a paragraph. The "check" questions may use one new example value when applying the idea.',
    '- State a derived number only when it is one simple percentage split, and say clearly what it counts: a 90% hit rate on 10,000 requests per second means 9,000 requests are served from cache and 1,000 reach the database, not the reverse. Do not add, average, or total latencies, and do not convert rates to per-minute or per-hour values.',
    '- State only numbers that follow from the plan, and keep request rates in per-second units.',
    SLOP_RULE,
    STYLE_EXAMPLE,
    '',
    `Full plan for continuity (do not repeat other sections): ${JSON.stringify({
      title: plan.title,
      scenario: plan.scenario,
      callout: plan.callout,
      workedExample: plan.workedExample,
      sections: plan.sections,
    })}`,
    '',
    `Return JSON shape: {${shapeFields}}.`,
  ].join('\n');
}

function numericTokens(text: string): string[] {
  const tokens = text.match(/\d+(?:[.,]\d+)*/g) ?? [];
  return tokens.map((token) => token.replace(/,/g, ''));
}

export function lessonAllowedNumbers(plan: GenerateLessonPlanAi): Set<string> {
  const text = [
    plan.title,
    plan.subtitle,
    plan.callout,
    plan.scenario,
    plan.workedExample.outline,
    ...plan.sections.map((section) => `${section.heading} ${section.focus}`),
  ].join(' ');
  return new Set(numericTokens(text));
}

function unknownNumberIssues(text: string, allowedNumbers: ReadonlySet<string> | undefined): string[] {
  if (!allowedNumbers) return [];
  const unknown = [...new Set(numericTokens(text))].filter((token) => !allowedNumbers.has(token));
  if (unknown.length === 0) return [];
  return [
    `numbers: these values are not in the plan: ${unknown.join(', ')}. Reuse only the plan numbers (${[...allowedNumbers].join(', ') || 'none'}) and remove invented latencies, percentages, or totals`,
  ];
}

export function lessonSectionIssues(
  role: LessonSectionRole,
  workedKind: 'numbers' | 'code',
  section: LessonSectionDraft,
  allowedNumbers?: ReadonlySet<string>,
): string[] {
  const issues: string[] = [];
  const paragraphs = section.paragraphs.map((paragraph) => paragraph.trim()).filter((paragraph) => paragraph.length > 0);

  if (role === 'check') {
    const recap = paragraphs.join(' ');
    const questions = (section.questions ?? []).map((question) => question.trim()).filter((question) => question.length > 0);
    if (recap.length < 120) {
      issues.push('paragraphs: write a 3 to 4 sentence recap of the core idea (120+ characters)');
    }
    if (questions.length !== 3) {
      issues.push(`questions: include exactly 3 retrieval questions, not ${questions.length}`);
    }
    questions.forEach((question, index) => {
      const questionMarks = question.match(/\?/g)?.length ?? 0;
      if (question.length < 15 || questionMarks !== 1 || !question.endsWith('?')) {
        issues.push(
          `questions[${index}]: write one interrogative sentence with a single "?" at the end and no answer`,
        );
      }
    });
    issues.push(...unknownNumberIssues(recap, allowedNumbers));
    return issues;
  }

  if (paragraphs.length < 2) {
    issues.push('paragraphs: write at least 2 developed paragraphs');
  }
  let totalChars = 0;
  paragraphs.forEach((paragraph, index) => {
    totalChars += paragraph.length;
    if (paragraph.length < 140) {
      issues.push(`paragraphs[${index}]: too short (${paragraph.length} characters); develop the explanation to 60+ words`);
    }
  });
  if (totalChars < 450) {
    issues.push(
      `paragraphs: the section has only ${totalChars} characters of explanation; write at least 450 characters across 2 paragraphs`,
    );
  }
  if (role === 'workedExample') {
    if (workedKind === 'code') {
      const source = section.code?.source ?? '';
      if (source.trim().length < 40) {
        issues.push('code: include a short code snippet in the code field, not in paragraphs');
      }
    } else if (!/\d/.test(paragraphs.join(' '))) {
      issues.push('paragraphs: trace the worked example with concrete numbers');
    }
  }
  issues.push(...unknownNumberIssues(paragraphs.join(' '), allowedNumbers));
  return issues;
}
