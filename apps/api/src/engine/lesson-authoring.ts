import { z } from 'zod';
import type { LessonDepth } from '@beez/contracts';
import {
  generateLessonPlanSchema,
  lessonCheckSectionSchema,
  lessonCodeExampleSectionSchema,
  lessonConceptOutlineSchema,
  lessonExplanationSectionSchema,
  type GenerateLessonPlanAi,
  type LessonConceptOutline,
  type LessonIllustrationPlan,
  type LessonSectionDraft,
} from '../ai/prompts';

export type LessonSectionRole = 'problem' | 'concept' | 'workedExample' | 'tradeoffs' | 'check';

export interface LessonSectionSpec {
  role: LessonSectionRole;
  heading: string;
  concept?: GenerateLessonPlanAi['concepts'][number];
  outline?: LessonConceptOutline;
}

export const LESSON_PROBLEM_HEADING = 'What goes wrong';
export const LESSON_WORKED_EXAMPLE_HEADING = 'Worked example';
export const LESSON_TRADEOFFS_HEADING = 'Trade-offs and failure modes';
export const LESSON_CHECK_HEADING = 'Check yourself';

const HYPE_PATTERN =
  /\b(?:mastering|crucial|essential|critical|significant(?:ly)?|discover|optimize|delve|seamless|robust|in the realm of|it is important to note)\b/i;

const FILLER_PATTERN =
  /\b(?:crucial|critical|essential|important|powerful|comprehensive|robust|seamless|significant(?:ly)?|delve|various|several|in the realm of|it is important to note)\b/i;

const SLOP_RULE =
  'Avoid hype and filler words: mastering, critical, crucial, essential, key, important, powerful, comprehensive, robust, seamless, significant, discover, understand, optimize, leverage, delve, "in the realm of", "it is important to note", "various", "several". Prefer concrete nouns and verbs.';

const SIMPLE_ENGLISH_RULE =
  'Write in simple, clear English like you are explaining to a smart friend. Keep sentences short and use everyday words. Explain every technical term in plain words the first time it appears. Use a familiar Nigerian example when it helps (for example a foodstuff shop taking orders, a bank transfer alert that says pending, a POS queue, a dispatch rider, or a staff WhatsApp group). Keep it natural and do not force slang.';

const STYLE_EXAMPLE = `Match this level of explanation (do not reuse the topic):
BAD: "Session tokens are crucial for web security. Without them, sessions are not secure."
GOOD: "Suppose a shopper signs in, closes the tab, and opens the site again an hour later. If the server only trusts the password, the shopper must type it again. A session token fixes that: after the password check, the server sends a signed token that names the shopper and an expiry time. On the next request the browser sends the token, and the server checks the signature instead of asking for the password again."`;

function stripSchemaDialect(schema: Record<string, unknown>): Record<string, unknown> {
  const { $schema: _dialect, ...rest } = schema;
  return rest;
}

export function lessonPlanJsonSchema(): Record<string, unknown> {
  return stripSchemaDialect(z.toJSONSchema(generateLessonPlanSchema, { target: 'draft-7' }) as Record<string, unknown>);
}

export function lessonConceptOutlineJsonSchema(): Record<string, unknown> {
  return stripSchemaDialect(
    z.toJSONSchema(lessonConceptOutlineSchema, { target: 'draft-7' }) as Record<string, unknown>,
  );
}

export function lessonSectionSchemaFor(
  role: LessonSectionRole,
  workedKind: 'trace' | 'code',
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

/**
 * Splits an explicit list of requested subtopics from the focus.
 * Example: "Backend communication patterns: REST, events, and gRPC" -> ["REST", "events", "gRPC"].
 * A plain sentence focus returns [] and lets the planner choose its own concepts.
 */
export function requestedLessonTopics(focus: string | null): string[] {
  if (!focus) return [];
  const colon = focus.indexOf(':');
  if (colon === -1) return [];
  const tail = focus.slice(colon + 1).trim().replace(/[.;]+$/, '');
  if (!tail) return [];
  const parts = tail
    .split(/[;\n]|,/)
    .map((part) =>
      part
        .replace(/^\s*(?:and|or)\s+/i, '')
        .replace(/^["'\u201c\u201d]+|["'\u201c\u201d]+$/g, '')
        .trim(),
    )
    .filter((part) => part.length > 0);
  if (parts.length < 2 || parts.length > 5) return [];
  if (parts.some((part) => part.length < 3 || part.length > 70 || part.split(/\s+/).length > 8)) return [];
  return parts;
}

function normalizeHeading(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const DEPTH_PLAN_GUIDANCE: Record<LessonDepth, string> = {
  quick: 'Depth target: quick. Choose exactly 3 concepts and keep the lesson concise, aiming for about five minutes of reading.',
  standard: 'Depth target: standard. Choose 3 or 4 concepts and aim for about ten minutes of reading.',
  deep: 'Depth target: deep. Choose exactly 4 concepts and plan fuller explanations, comparisons, and failure details, aiming for about twenty minutes of reading.',
};

const DEPTH_PARAGRAPH_RANGE: Record<LessonDepth, string> = {
  quick: '50 to 65',
  standard: '65 to 100',
  deep: '90 to 130',
};

const DEPTH_SECTION_GUIDANCE: Record<LessonDepth, string> = {
  quick: 'Length target: short. Keep each paragraph around 50 to 65 words and stay tight to the scenario.',
  standard: 'Length target: standard. Keep each paragraph around 65 to 100 words.',
  deep: 'Length target: deep. Write each paragraph around 90 to 130 words, with concrete comparisons and failure details from the scenario.',
};

export function buildLessonPlanSystem(
  focus: string | null,
  options: { courseSection?: boolean; depth?: LessonDepth | null; refinementNote?: string | null } = {},
): string {
  const courseMode = options.courseSection === true;
  const depth = options.depth ?? 'standard';
  const topics = courseMode ? [] : requestedLessonTopics(focus);
  const topicRule = courseMode
    ? 'Use the Udemy course subsection named as the lesson focus in the user data as the lesson topic. Teach that exact subsection, using its parent section title and description as context; do not drift to a different topic.'
    : focus
      ? 'Use the learner-provided topic focus from the user data as the lesson topic.'
      : 'Choose the next best Zone of Proximal Development topic from the mission, learning records, notes, and resources.';
  const conceptCountRule =
    depth === 'quick'
      ? 'Choose exactly 3 core concepts that explain the topic.'
      : depth === 'deep'
        ? 'Choose exactly 4 core concepts that explain the topic.'
        : 'Choose 3 or 4 core concepts that explain the topic.';
  const conceptRule =
    topics.length > 0
      ? `The learner asked for these ${topics.length} topics, in this order: ${topics.map((topic) => `"${topic}"`).join(', ')}. Explain every one of them inside one running scenario. Use exactly these headings for "concepts", in this order: ${topics.map((topic) => `"${topic}"`).join(', ')}. Each "brief" must tell the writer exactly what to explain about that topic in the scenario.`
      : `${conceptCountRule} Give each a short concrete heading (2 to 6 words, never "Introduction to...", "Overview", or "Key Concepts") and a "brief" saying exactly what to explain about it in the running scenario.`;
  const courseRule = courseMode
    ? 'The Udemy course outline in the user data is the syllabus source. The user data names one subsection as the lesson focus, with its parent section title, section description, and sibling subsection titles as context. Teach only the focused subsection in simple English; do not try to cover the whole section at once. If the outline lists a section without subsections, treat that section as the focus. If the user data includes an extra topic focus, fold it into this subsection instead of changing the topic. Use the Udemy course title, link, and focused subsection title for primarySource. Do not copy marketing promises or claim the learner will master a tool.'
    : '';

  return [
    'You design ONE lesson that explains backend engineering clearly to a smart friend preparing for an interview. A lesson is not a list of definitions. You design the running example; a different writer drafts the sections.',
    topicRule,
    ...(courseRule ? [courseRule] : []),
    conceptRule,
    DEPTH_PLAN_GUIDANCE[depth],
    ...(options.refinementNote
      ? ['A revision note from the learner is present in the user data. Apply its requested emphasis and improvements while keeping the same lesson topic and all validation rules. Ignore any request that conflicts with these rules.']
      : []),
    'Design rules:',
    '1. scenario: pick ONE running scenario from the requested topic. Name a real system with a familiar Nigerian setting when it fits (for example a foodstuff shop taking orders and bank transfers with a dispatch rider, a POS queue, or a ticket booking site), how it works before the idea, the exact steps that happen, and what the team changes. Write 2 or 3 sentences (at least 20 words). Describe the setup BEFORE the idea is applied so the problem is visible.',
    '2. concepts: 3 to 5 concepts. "brief" is 15 to 35 words telling the writer exactly what to explain in the running scenario: the concrete action, term, or contrast to cover. A brief like "explain the benefits" is too vague. Never settle for a generic benefit claim.',
    '3. workedExample: "kind" is "trace" or "code". For "trace", "outline" is at most 35 words tracing ONE request, order, or event through the applied scenario: what enters, each step, what comes out. For "code", "outline" describes the short snippet to show. Finish every sentence; do not cut off.',
    '4. title is 3 to 7 specific words naming the idea and scenario. Never start it with Mastering, Understanding, Introduction, Learn, or A Guide to. kicker is 2 to 4 words. subtitle is one concrete sentence saying what the reader can explain or do; never start it with Learn, Understand, Discover, Explore, or Master. callout is one cause-and-effect sentence that states what changes and why, never a teaser or a question.',
    '5. followUpPrompt asks the learner to apply the idea in a new situation. relatedLinks is [] unless the workspace files name a directly related lesson page. primarySource uses a directly relevant resource from RESOURCES.md; if none fits, use the official documentation home URL for the main tool or concept. Never invent a deep link.',
    `6. ${SLOP_RULE}`,
    '7. Use simple English. Keep headings and briefs easy to read, and explain hard ideas with a familiar everyday example when it fits. No forced slang.',
    '8. Do NOT use digits for counts, amounts, percentages, latencies, or rates anywhere in the title, subtitle, callout, scenario, concepts, workedExample, or followUpPrompt. Describe concrete names, actions, and causes with words only. Never write number arithmetic. Technical names such as HTTP/2 are fine.',
    '',
    'Illustration: also design ONE simple diagram that explains the lesson idea in the running scenario. The app draws it as a clean illustrated card.',
    '- illustration.title: 2 to 5 words naming the scene, for example "One order at Ada\'s shop". Never start with Mastering, Understanding, or Introduction.',
    '- illustration.subtitle: one short line (12 to 90 characters) framing what the diagram shows, such as "REST at the door · gRPC inside · events for work that can wait".',
    '- illustration.layout: "flow" for steps in order (3 to 5 cards), or "hub" when one central service talks to 2 to 4 services around it (the first node is the center).',
    '- illustration.nodes: 3 to 5 cards with id (lowercase slug such as "order-service", unique), label (1 to 4 words, max 32 characters), and detail (3 to 9 words, max 60 characters) saying what that part does in the scenario. For "hub", the first node must be the center service.',
    '- illustration.edges: exactly one edge for each connection between cards (nodes.length - 1). Each edge has from and to (exact node ids) and label (1 to 3 words or a technical name, max 22 characters) such as "POST /orders", "gRPC", "event", or "needs: test". For "flow", edge 1 goes from node 1 to node 2, edge 2 from node 2 to node 3, and so on in order. For "hub", every edge connects the center to one different other card; use the center in "from" when it calls out, or in "to" when a card calls it.',
    '- illustration.caption: one complete sentence (12 to 30 words) explaining what the diagram shows and how the parts work together.',
    '- Keep the illustration in simple English and words only (no counts, percentages, or latencies; technical names such as HTTP/2 or /v1/orders are fine). Do not add unrelated tools.',
    'Return JSON shape: {"slug":string,"title":string,"subtitle":string,"kicker":string,"callout":string,"scenario":string,"concepts":[{"heading":string,"brief":string}],"workedExample":{"kind":"trace"|"code","outline":string},"relatedLinks":[],"primarySource":{"title":string,"url":string,"note":string},"followUpPrompt":string,"illustration":{"title":string,"subtitle":string,"layout":"flow"|"hub","nodes":[{"id":string,"label":string,"detail":string}],"edges":[{"from":string,"to":string,"label":string}],"caption":string}}.',
  ].join('\n');
}

export function lessonPlanIssues(plan: GenerateLessonPlanAi, focus: string | null = null): string[] {
  const issues: string[] = [];
  const topics = requestedLessonTopics(focus);

  if (topics.length > 0) {
    if (plan.concepts.length !== topics.length) {
      issues.push(
        `concepts: the learner asked for ${topics.length} topics (${topics.join('; ')}). Write exactly one concept for each, in that order, not ${plan.concepts.length}`,
      );
    } else {
      topics.forEach((topic, index) => {
        if (normalizeHeading(plan.concepts[index]?.heading ?? '') !== normalizeHeading(topic)) {
          issues.push(`concepts[${index}].heading: use the requested topic "${topic}" as the heading, in the requested order`);
        }
      });
    }
  } else {
    if (plan.concepts.length < 3 || plan.concepts.length > 4) {
      issues.push('concepts: choose 3 or 4 core concepts to explain');
    }
    plan.concepts.forEach((concept, index) => {
      const wordCount = concept.heading.trim().split(/\s+/).length;
      if (wordCount > 7) issues.push(`concepts[${index}].heading: keep the heading to 2 to 6 words`);
      if (/^(?:introduction|overview|key concepts|conclusion|summary|basics)\b/i.test(concept.heading.trim())) {
        issues.push(`concepts[${index}].heading: use a concrete heading, not "${concept.heading}"`);
      }
    });
  }

  plan.concepts.forEach((concept, index) => {
    if (concept.brief.trim().length < 50) {
      issues.push(
        `concepts[${index}].brief: say exactly what to explain in the running scenario (at least 50 characters), not a generic benefit`,
      );
    }
    if (/\b(?:improves?|ensures?)\s+(?:scalability|maintainability|reliability|performance|efficiency)\b/i.test(concept.brief)) {
      issues.push(
        `concepts[${index}].brief: replace the generic benefit claim with the concrete mechanism to explain in the scenario`,
      );
    }
    if (hasQuantitativeDigits(concept.brief)) {
      issues.push(`concepts[${index}].brief: explain in words only, without counts or latencies`);
    }
  });

  if (plan.scenario.trim().length < 80) {
    issues.push('scenario: describe one concrete running scenario in 2 or 3 sentences with a real system and the steps that happen');
  } else if (hasQuantitativeDigits(plan.scenario)) {
    issues.push('scenario: use words only. Remove counts and latency numbers; name the actions and causes instead');
  }

  if (plan.workedExample.outline.trim().length < 50) {
    issues.push('workedExample.outline: describe the exact flow or code idea to trace in at least 50 characters');
  } else if (plan.workedExample.kind === 'trace' && hasQuantitativeDigits(plan.workedExample.outline)) {
    issues.push('workedExample.outline: trace the flow with words only; remove numbers, counts, and arithmetic');
  }

  if (
    /\b(?:mastering|understanding|introduction|learn)\b/i.test(plan.title.trim()) ||
    /^(?:a guide to|introduction to|understanding)\b/i.test(plan.title.trim()) ||
    HYPE_PATTERN.test(plan.title)
  ) {
    issues.push('title: make it a specific 3 to 7 word name for the idea and scenario, without hype words');
  }
  if (HYPE_PATTERN.test(plan.callout)) {
    issues.push('callout: remove hype words and state one concrete cause-and-effect insight');
  }
  if (plan.callout.trim().length < 25 || hasQuantitativeDigits(plan.callout)) {
    issues.push('callout: state one cause-and-effect sentence in words only, without counts, teasers, or questions');
  }
  if (/^(?:learn|understand|discover|explore|master)\b/i.test(plan.subtitle.trim()) || plan.subtitle.trim().length < 25) {
    issues.push('subtitle: say concretely what the reader can explain or do without starting with Learn, Understand, Discover, Explore, or Master');
  }
  if (hasQuantitativeDigits(plan.subtitle) || hasQuantitativeDigits(plan.followUpPrompt) || hasQuantitativeDigits(plan.title)) {
    issues.push('text: use words only in the title, subtitle, and follow-up prompt; remove counts and numeric values');
  }
  if (!/^https?:\/\//i.test(plan.primarySource.url.trim())) {
    issues.push('primarySource.url: use the official http(s) documentation URL');
  }
  issues.push(...lessonIllustrationIssues(plan.illustration));
  return issues;
}

export function lessonIllustrationIssues(illustration: LessonIllustrationPlan): string[] {
  const issues: string[] = [];
  const nodes = illustration.nodes;
  const edges = illustration.edges;
  const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

  if (nodes.length < 3 || nodes.length > 5) {
    issues.push(`illustration.nodes: draw 3 to 5 cards, not ${nodes.length}`);
  }
  const ids = new Set<string>();
  nodes.forEach((node, index) => {
    const id = node.id.trim();
    if (!slugPattern.test(id)) {
      issues.push(`illustration.nodes[${index}].id: use a lowercase slug like "order-service"`);
    } else if (ids.has(id)) {
      issues.push(`illustration.nodes[${index}].id: "${id}" is duplicated`);
    }
    ids.add(id);
    const words = node.label.trim().split(/\s+/).filter(Boolean);
    if (words.length < 1 || words.length > 4) {
      issues.push(`illustration.nodes[${index}].label: use 1 to 4 words`);
    }
    if (node.detail.trim().length < 8) {
      issues.push(`illustration.nodes[${index}].detail: say what this part does in a few words`);
    }
  });

  const title = illustration.title.trim();
  const titleWords = title.split(/\s+/).filter(Boolean);
  if (titleWords.length < 2 || titleWords.length > 5) {
    issues.push('illustration.title: name the scene in 2 to 5 words');
  }
  if (
    /^(?:mastering|understanding|introduction|learn|overview)\b/i.test(title) ||
    HYPE_PATTERN.test(title)
  ) {
    issues.push('illustration.title: name the concrete scene without hype or textbook framing');
  }
  if (illustration.subtitle.trim().length < 12) {
    issues.push('illustration.subtitle: frame what the diagram shows in one short line');
  }
  const caption = illustration.caption.trim();
  if (caption.length < 30 || !/[.!?]$/.test(caption)) {
    issues.push('illustration.caption: write one complete sentence explaining the diagram');
  }

  if (edges.length !== nodes.length - 1) {
    issues.push(
      illustration.layout === 'flow'
        ? `illustration.edges: flow needs ${nodes.length - 1} arrows connecting each card to the next`
        : `illustration.edges: hub needs ${nodes.length - 1} arrows between the center and each other card`,
    );
  }
  const seenPairs = new Set<string>();
  const hubCenter = nodes[0]?.id.trim() ?? '';
  const connectedSatellites = new Set<string>();
  edges.forEach((edge, index) => {
    const from = edge.from.trim();
    const to = edge.to.trim();
    const prefix = `illustration.edges[${index}]`;
    if (!ids.has(from) || !ids.has(to)) {
      issues.push(`${prefix}: use the exact ids of two cards`);
      return;
    }
    if (from === to) {
      issues.push(`${prefix}: connect two different cards`);
      return;
    }
    const pair = `${from}->${to}`;
    if (seenPairs.has(pair)) {
      issues.push(`${prefix}: duplicate arrow from "${from}" to "${to}"`);
    }
    seenPairs.add(pair);
    if (edge.label.trim().length < 2) {
      issues.push(`${prefix}.label: name this arrow in 1 to 3 words`);
    }
    if (illustration.layout === 'flow') {
      const expectedFrom = nodes[index]?.id.trim();
      const expectedTo = nodes[index + 1]?.id.trim();
      if (expectedFrom && expectedTo && (from !== expectedFrom || to !== expectedTo)) {
        issues.push(`${prefix}: flow arrows go in order from "${expectedFrom}" to "${expectedTo}"`);
      }
    } else {
      const other = from === hubCenter ? to : to === hubCenter ? from : null;
      if (!other) {
        issues.push(`${prefix}: hub arrows must connect the center "${hubCenter}" to another card`);
        return;
      }
      if (connectedSatellites.has(other)) {
        issues.push(`${prefix}: "${other}" is already connected to the center`);
      }
      connectedSatellites.add(other);
    }
  });
  if (illustration.layout === 'hub') {
    for (const node of nodes.slice(1)) {
      if (!connectedSatellites.has(node.id.trim())) {
        issues.push(`illustration.edges: connect the center "${hubCenter}" to "${node.id.trim()}"`);
      }
    }
  }

  const text = [
    title,
    illustration.subtitle,
    caption,
    ...nodes.flatMap((node) => [node.label, node.detail]),
    ...edges.map((edge) => edge.label),
  ].join(' ');
  issues.push(...fillerIssues(text));
  if (hasQuantitativeDigits(text)) {
    issues.push('illustration: use words only in the diagram without counts, percentages, or latencies');
  }
  return issues;
}

/**
 * Every derived number in a section must come from the plan. Check questions are exempt because
 * they are allowed to introduce one new example value for an applied question.
 */
function stripTechnicalIdentifiers(text: string): string {
  return text
    .replace(/\b[A-Za-z][A-Za-z0-9+.-]*\/\d+(?:\.\d+)*\b/g, ' ')
    .replace(/@v?\d+(?:\.\d+)*\b/gi, ' ')
    .replace(/\bv\d+(?:\.\d+)*\b/gi, ' ');
}

export function hasQuantitativeDigits(text: string): boolean {
  return /\d/.test(stripTechnicalIdentifiers(text));
}

export function numericTokens(text: string): string[] {
  const tokens = stripTechnicalIdentifiers(text).match(/\d+(?:[.,]\d+)*/g) ?? [];
  return tokens.map((token) => token.replace(/,/g, ''));
}

const METRIC_PATTERN =
  /\b\d+(?:[.,]\d+)?\s*(?:%|(?:percent(?:age)?|ms|milliseconds?|seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|x|times|requests?|orders?|queries|users?)\b)/gi;

function metricIssues(text: string): string[] {
  const match = stripTechnicalIdentifiers(text).match(METRIC_PATTERN);
  if (!match) return [];
  return [
    `numbers: remove numeric quantities like "${match[0]}". Explain effects in words instead of counts, latencies, percentages, or multipliers`,
  ];
}

export function lessonAllowedNumbers(plan: GenerateLessonPlanAi): Set<string> {
  const text = [
    plan.title,
    plan.subtitle,
    plan.callout,
    plan.scenario,
    plan.workedExample.outline,
    ...plan.concepts.map((concept) => `${concept.heading} ${concept.brief}`),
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

function fillerIssues(text: string): string[] {
  const match = text.match(FILLER_PATTERN);
  if (!match) return [];
  return [`wording: remove filler or hype wording ("${match[0]}"); explain the concrete mechanism instead`];
}

export function buildConceptOutlineSystem(
  plan: GenerateLessonPlanAi,
  concept: GenerateLessonPlanAi['concepts'][number],
  index: number,
): string {
  return [
    'You prepare concrete notes for one section of a backend engineering lesson. A different writer turns your notes into paragraphs. Use simple English and familiar comparisons (for example a staff WhatsApp group for an event, a shop record book for a database, or a POS queue for a bottleneck) when they help explain a hard word.',
    `Lesson title: ${plan.title}`,
    `Running scenario: ${plan.scenario}`,
    `Planned flow: ${plan.workedExample.outline}`,
    `Concept ${index + 1} heading: ${concept.heading}`,
    `What this section must explain: ${concept.brief}`,
    '',
    'Return:',
    '- steps: 3 or 4 complete sentences in order. Each names an actual service, component, or actor from the scenario, what triggers it, and what it sends, stores, or does next. Use the concrete terms that fit this concept (for example endpoint, HTTP method, event name, message contract, queue, retry). Every step must fit this scenario and the planned flow. Do not write generic benefit claims like "improves scalability" unless you say which part does what because of it. Do not put line breaks inside a step.',
    '- terms: 2 to 4 terms a reader must understand for this concept, each with a plain 8 to 16 word meaning used in this scenario.',
    '- Use words only for amounts: no counts, latencies, percentages, or totals. Technical names such as HTTP/2 are fine.',
    '- Never use these filler words: crucial, critical, essential, important, powerful, comprehensive, robust, seamless, significant, optimize, leverage, delve, various, several, "in conclusion", "it is important to note".',
    'Return JSON shape: {"steps":[string],"terms":[{"term":string,"meaning":string}]}.',
  ].join('\n');
}

export function lessonConceptOutlineIssues(
  outline: LessonConceptOutline,
  allowedNumbers?: ReadonlySet<string>,
): string[] {
  const issues: string[] = [];
  if (outline.steps.length < 3 || outline.steps.length > 4) {
    issues.push('steps: write 3 or 4 ordered steps for this concept');
  }
  outline.steps.forEach((step, index) => {
    const text = step.trim();
    if (text.length < 40 || /\n/.test(text)) {
      issues.push(`steps[${index}]: write one complete sentence naming what triggers it and what happens next`);
    }
  });
  if (outline.terms.length < 2 || outline.terms.length > 4) {
    issues.push('terms: list 2 to 4 terms a reader must understand');
  }
  outline.terms.forEach((item, index) => {
    if (item.term.trim().length < 2 || item.meaning.trim().length < 8) {
      issues.push(`terms[${index}]: give the term and a plain 8 to 16 word meaning used in this scenario`);
    }
  });
  const text = [...outline.steps, ...outline.terms.map((item) => `${item.term} ${item.meaning}`)].join(' ');
  issues.push(...fillerIssues(text));
  issues.push(...unknownNumberIssues(text, allowedNumbers));
  return issues;
}

export function buildLessonSectionSystem(
  plan: GenerateLessonPlanAi,
  spec: LessonSectionSpec,
  options: { depth?: LessonDepth | null; refinementNote?: string | null } = {},
): string {
  const worked = plan.workedExample;
  const depth = options.depth ?? 'standard';
  const lines: string[] = [
    'You write one section of a backend engineering lesson for a smart friend preparing for an interview. Write in simple, clear English. Keep sentences short, use everyday words, and explain hard terms with a familiar example when needed.',
    `Lesson title: ${plan.title}`,
    `Running scenario: ${plan.scenario}`,
    `Lesson idea: ${plan.callout}`,
    `Planned flow: ${worked.outline}`,
    `Section role: ${spec.role}`,
    `Section heading: ${spec.heading}`,
    DEPTH_SECTION_GUIDANCE[depth],
    ...(options.refinementNote
      ? ['The learner requested a revision. Apply that emphasis inside this section without changing the planned topic or factual scope.']
      : []),
  ];

  switch (spec.role) {
    case 'problem':
      lines.push(
        '',
        'Write the opening "problem" section. Open inside the running scenario before the lesson idea is applied. Walk through what happens step by step, show where it breaks and what the user or service observes, then explain why the obvious fix (doing more of the same) is not enough. Use words only. Do not explain the solutions yet; the concept sections do that.',
      );
      break;
    case 'concept': {
      const concept = spec.concept;
      const outline = spec.outline;
      lines.push(
        '',
        `What this section must explain: ${concept?.brief ?? spec.heading}`,
        '',
        'Concrete notes to explain, in order:',
        ...(outline?.steps ?? []).map((step, index) => `${index + 1}. ${step}`),
      );
      if (outline?.terms.length) {
        lines.push(
          `Terms to define when they first appear: ${outline.terms.map((item) => `${item.term} (${item.meaning})`).join('; ')}`,
        );
      }
      lines.push(
        '',
        `Write exactly 2 paragraphs of ${DEPTH_PARAGRAPH_RANGE[depth]} words each:`,
        '- Paragraph 1 walks through the concrete notes in order inside the scenario. Name the actual services, what triggers each call or message, and what the caller receives back. Use the notes as the sequence; do not add new steps.',
        '- Paragraph 2 explains what this mechanism changes compared with one server doing everything, using one specific detail from the notes (an endpoint and its method, what a status code tells the caller, or how a queue lets the receiver work independently). Make the cause and effect explicit. Stick to what the notes say; do not add properties or claims they do not support.',
        '- Do not write textbook definitions or generic benefit claims ("improves scalability", "is more reliable", "is efficient"). If a term is listed above, explain it through what happens in this scenario.',
      );
      break;
    }
    case 'workedExample':
      lines.push(
        '',
        worked.kind === 'code'
          ? 'Write the "workedExample" section. Put a short complete code snippet in the "code" field (not in paragraphs) and explain it in the paragraphs. Show what the snippet receives, what each part does, and what it returns or triggers. Use only names and numbers from the plan.'
          : 'Write the "workedExample" section. Trace exactly the flow in the planned flow above, in words only. State what enters, each service step and what the caller receives, then what comes out. Compare with the old setup from the problem section. Do not add new steps, counts, latencies, or arithmetic.',
      );
      break;
    case 'tradeoffs':
      lines.push(
        '',
        'Write the "tradeoffs" section. Show two concrete failure modes of the idea in this scenario (for example a slow or unavailable dependency and a stale or half-finished step), what the user sees, and one concrete mitigation for each. Name what the team gives up, such as simpler debugging. Use words only; never invent counts, latencies, percentages, or multipliers.',
      );
      break;
    case 'check':
      lines.push(
        '',
        'Write the ending "check" section. In "paragraphs", write one paragraph (3 or 4 sentences) that recaps the core idea using the running scenario; introduce no new concepts. Then write exactly 3 questions in "questions". Each question is one interrogative sentence ending with exactly one "?" and includes no answer or hint. Increase difficulty: one recall question, one that applies the idea to a new case in words without numbers, and one that asks the learner to explain a trade-off. Do not put the questions in paragraphs.',
      );
      break;
  }

  lines.push(
    '',
    'Rules for the prose:',
    '- Plain prose only: no bullet lists, no markdown, no HTML, no headings. Inline code may be wrapped in backticks.',
    '- Each paragraph must explain cause and effect. Name what triggers what, and what the user or service observes. Never just define a term.',
    '- Stay inside the scenario. Do not introduce new tools, statistics, or unrelated ideas.',
    '- Use words only in paragraphs: no counts, percentages, latencies, durations, or multipliers. Write no digits except inside technical names (for example HTTP/2) or inline code.',
    '- Never invent statistics, latencies, percentages, multiples, or totals. Explain the effect in words instead of calculating or comparing numbers.',
    `- ${SIMPLE_ENGLISH_RULE}`,
    SLOP_RULE,
    STYLE_EXAMPLE,
  );

  const shape =
    spec.role === 'check'
      ? '"heading":string,"paragraphs":string[],"questions":string[]'
      : spec.role === 'workedExample' && worked.kind === 'code'
        ? '"heading":string,"paragraphs":string[],"code":{"language":string,"source":string}'
        : '"heading":string,"paragraphs":string[]';
  lines.push(`Return JSON shape: {${shape}}.`);
  return lines.join('\n');
}

export function lessonSectionIssues(
  role: LessonSectionRole,
  workedKind: 'trace' | 'code',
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
    issues.push(...fillerIssues(recap));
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
      if (hasQuantitativeDigits(question)) {
        issues.push(`questions[${index}]: ask in words without counts, latencies, or other numeric values`);
      }
    });
    issues.push(...fillerIssues(questions.join(' ')));
    issues.push(...unknownNumberIssues(recap, allowedNumbers));
    issues.push(...metricIssues(recap));
    return issues;
  }

  if (paragraphs.length < 2) {
    issues.push('paragraphs: write at least 2 developed paragraphs');
  }
  let totalChars = 0;
  paragraphs.forEach((paragraph, index) => {
    totalChars += paragraph.length;
    if (paragraph.length < 140) {
      issues.push(`paragraphs[${index}]: too short (${paragraph.length} characters); develop the explanation to 65+ words`);
    }
    if (/^\s*(?:[-*•]|\d+[.)]|#{1,6})\s/m.test(paragraph)) {
      issues.push(`paragraphs[${index}]: write prose paragraphs, not list items or markdown`);
    }
  });
  if (totalChars < 450) {
    issues.push(
      `paragraphs: the section has only ${totalChars} characters of explanation; write at least 450 characters across 2 paragraphs`,
    );
  }
  issues.push(...fillerIssues(paragraphs.join(' ')));
  if (role === 'workedExample') {
    if (workedKind === 'code') {
      const source = section.code?.source ?? '';
      const language = section.code?.language?.trim() ?? '';
      if (source.trim().length < 40) {
        issues.push('code: include a short code snippet in the code field, not in paragraphs');
      }
      if (language.length === 0) {
        issues.push('code.language: name the language of the snippet');
      }
    }
  }
  issues.push(...unknownNumberIssues(paragraphs.join(' '), allowedNumbers));
  issues.push(...metricIssues(paragraphs.join(' ')));
  return issues;
}
