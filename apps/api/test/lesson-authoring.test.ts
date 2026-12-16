import { describe, expect, it } from 'vitest';
import type { GenerateLessonPlanAi, LessonConceptOutline, LessonSectionDraft } from '../src/ai/prompts';
import {
  buildConceptOutlineSystem,
  buildLessonPlanSystem,
  buildLessonSectionSystem,
  LESSON_PROBLEM_HEADING,
  lessonAllowedNumbers,
  lessonConceptOutlineIssues,
  lessonPlanIssues,
  lessonSectionIssues,
  numericTokens,
  requestedLessonTopics,
} from '../src/engine/lesson-authoring';
import { renderLessonSectionBody } from '../src/parsers/lessons';

const validPlan: GenerateLessonPlanAi = {
  slug: 'github-actions-ci',
  title: 'GitHub Actions CI',
  subtitle: 'Automate build, test, and deploy with a workflow file on every push.',
  kicker: 'CI/CD',
  callout: 'Running the same checks on every push catches a broken change before release day instead of discovering the failures at once.',
  scenario:
    'A small team merges a broken change on Friday afternoon, and nobody runs the tests until release day, when the failures surface all at once. They want every push to run the same checks so a bad change stops at the pull request instead of reaching main.',
  concepts: [
    {
      heading: 'Workflow triggers and jobs',
      brief: 'Walk through a ci.yml workflow whose on trigger starts a run, splits work into jobs, and gives each job its own runner and ordered steps.',
    },
    {
      heading: 'Fresh runners and needs',
      brief: 'Explain why each job starts on a clean runner and how needs makes a build or deploy job wait for the test job to finish.',
    },
    {
      heading: 'Hosted runners and secrets',
      brief: 'Compare hosted and self-hosted runners and show how a workflow-scoped secret reaches a step without being printed in logs.',
    },
  ],
  workedExample: {
    kind: 'trace',
    outline:
      'Every push starts a ci.yml run: the test job checks out the code on a fresh runner, installs locked dependencies, runs the suite, and turns the run green or red on that commit.',
  },
  relatedLinks: [],
  primarySource: {
    title: 'GitHub Actions Docs',
    url: 'https://docs.github.com/actions',
    note: 'Official reference.',
  },
  followUpPrompt: 'How would you add a build job that waits for tests?',
  illustration: {
    title: "One push at Ada's shop",
    subtitle: 'Workflow trigger · fresh runner · gated build',
    layout: 'flow',
    nodes: [
      { id: 'push', label: 'Push to main', detail: 'Starts the ci.yml workflow' },
      { id: 'runner', label: 'Fresh runner', detail: 'Checks out code and runs tests' },
      { id: 'build', label: 'Build job', detail: 'Waits for tests before packaging' },
    ],
    edges: [
      { from: 'push', to: 'runner', label: 'on: push' },
      { from: 'runner', to: 'build', label: 'needs: test' },
    ],
    caption:
      'A push starts the workflow on a fresh runner, and the build job waits until the tests pass before it starts.',
  },
};

describe('requested lesson topics', () => {
  it('splits explicit subtopics after a colon and drops joining words and trailing punctuation', () => {
    expect(
      requestedLessonTopics(
        'Backend communication design patterns: Microservices Architecture, RESTful API Design, Event-Driven Architecture, and gRPC Communication Protocol.',
      ),
    ).toEqual(['Microservices Architecture', 'RESTful API Design', 'Event-Driven Architecture', 'gRPC Communication Protocol']);
  });

  it('returns no forced topics for a plain focus sentence or an overlong list', () => {
    expect(requestedLessonTopics('Backend caching strategies')).toEqual([]);
    expect(requestedLessonTopics('A guide to API design: how REST endpoints stay stateless')).toEqual([]);
    expect(requestedLessonTopics('Patterns: one, two, three, four, five, six')).toEqual([]);
    expect(requestedLessonTopics(null)).toEqual([]);
  });
});

describe('lesson plan validation', () => {
  it('accepts a concrete, word-only plan with three concepts', () => {
    expect(lessonPlanIssues(validPlan)).toEqual([]);
  });

  it('requires every explicitly requested topic as a concept heading in order', () => {
    const focus =
      'Backend communication design patterns: Microservices Architecture, RESTful API Design, Event-Driven Architecture, and gRPC Communication Protocol.';
    const matching: GenerateLessonPlanAi = {
      ...validPlan,
      concepts: [
        { heading: 'Microservices Architecture', brief: 'Describe how checkout splits into separately deployable services and what each service owns.' },
        { heading: 'RESTful API Design', brief: 'Show how the browser sends POST /checkout and how the endpoint answers with a status code.' },
        { heading: 'Event-Driven Architecture', brief: 'Trace how OrderPlaced is published and consumed by shipping without the caller waiting.' },
        { heading: 'gRPC Communication Protocol', brief: 'Explain how payment calls inventory over a typed gRPC contract on internal links only.' },
      ],
    };
    expect(lessonPlanIssues(matching, focus)).toEqual([]);

    const missing = { ...matching, concepts: matching.concepts.slice(0, 3) };
    expect(lessonPlanIssues(missing, focus).join(' ')).toMatch(/asked for 4 topics/);

    const renamed = {
      ...matching,
      concepts: matching.concepts.map((concept, index) =>
        index === 1 ? { ...concept, heading: 'REST basics' } : concept,
      ),
    };
    expect(lessonPlanIssues(renamed, focus).join(' ')).toMatch(/use the requested topic "RESTful API Design"/);
  });

  it('rejects too few concepts, generic headings, thin briefs, generic benefits, and numeric briefs', () => {
    const weak: GenerateLessonPlanAi = {
      ...validPlan,
      concepts: [
        { heading: 'Introduction', brief: 'Explain CI.' },
        { heading: 'Hosted runners and secrets', brief: 'Improves scalability and ensures reliability for the team.' },
        { heading: 'Fresh runners and needs', brief: 'Explain how 5 jobs share the runner and why needs waits for the test job.' },
      ],
    };
    const issues = lessonPlanIssues(weak).join(' ');
    expect(issues).toMatch(/use a concrete heading/);
    expect(issues).toMatch(/brief: say exactly what to explain/);
    expect(issues).toMatch(/generic benefit claim/);
    expect(issues).toMatch(/brief: explain in words only/);
  });

  it('rejects a short plan, numeric scenario, teaser callout, thin examples, hype, and bad sources', () => {
    const weak: GenerateLessonPlanAi = {
      ...validPlan,
      title: 'Mastering CI',
      subtitle: 'Discover how CI works.',
      callout: 'CI is critical.',
      scenario: 'A team has a slow release. Each job adds 200ms of delay while the test suites wait for the previous job to finish.',
      workedExample: { kind: 'trace', outline: 'Trace a checkout.' },
      concepts: [
        { heading: 'Introduction', brief: 'Explain the idea.' },
        { heading: 'Hosted runners and secrets', brief: 'Explain the idea.' },
        { heading: 'Fresh runners and needs', brief: 'Explain the idea.' },
      ],
      primarySource: { title: 'Docs', url: 'ftp://example.com', note: '' },
    };
    const issues = lessonPlanIssues(weak).join(' ');
    expect(issues).toMatch(/scenario: use words only\. Remove counts and latency numbers/);
    expect(issues).toMatch(/workedExample\.outline/);
    expect(issues).toMatch(/title: make it a specific/);
    expect(issues).toMatch(/callout: remove hype words/);
    expect(issues).toMatch(/callout: state one cause-and-effect sentence/);
    expect(issues).toMatch(/subtitle: say concretely/);
    expect(issues).toMatch(/primarySource\.url/);
  });

  it('rejects quantitative digits in a trace worked example and callout but permits technical identifiers', () => {
    const numericTrace: GenerateLessonPlanAi = {
      ...validPlan,
      callout: 'Catching 3 failures before release keeps main healthy.',
      workedExample: { kind: 'trace', outline: 'A push starts 4 checks, the test job runs on a fresh runner, installs dependencies, runs tests, and reports green or red on that commit.' },
      followUpPrompt: 'How would the run change if 2 jobs needed the database?',
    };
    const issues = lessonPlanIssues(numericTrace).join(' ');
    expect(issues).toMatch(/callout: state one cause-and-effect sentence/);
    expect(issues).toMatch(/workedExample\.outline: trace the flow with words only/);
    expect(issues).toMatch(/text: use words only in the title, subtitle, and follow-up prompt/);

    const identifiers: GenerateLessonPlanAi = {
      ...validPlan,
      concepts: validPlan.concepts.map((concept, index) =>
        index === 0
          ? { ...concept, brief: 'Walk through a ci.yml workflow whose on trigger starts a run over HTTP/2, splits work into jobs, and gives each job its own runner.' }
          : concept,
      ),
    };
    expect(lessonPlanIssues(identifiers)).toEqual([]);
  });

  it('tells the planner to use requested topics, words only, and no clock arithmetic', () => {
    const prompt = buildLessonPlanSystem(
      'Backend communication design patterns: Microservices Architecture, RESTful API Design, Event-Driven Architecture, and gRPC Communication Protocol.',
    );
    expect(prompt).toContain('"Microservices Architecture", "RESTful API Design", "Event-Driven Architecture", "gRPC Communication Protocol"');
    expect(prompt).toContain('Do NOT use digits for counts, amounts, percentages, latencies, or rates');
    expect(prompt).toContain('Technical names such as HTTP/2 are fine');
    expect(prompt).toContain('Use simple English');
    expect(prompt).toContain('familiar Nigerian setting');
  });

  it('tells the planner how to design the lesson illustration', () => {
    const prompt = buildLessonPlanSystem('GitHub Actions CI');
    expect(prompt).toContain('Illustration: also design ONE simple diagram');
    expect(prompt).toContain('illustration.layout: "flow"');
    expect(prompt).toContain('"illustration":{"title":string');
    expect(prompt).toContain('illustration.caption: one complete sentence');
  });

  it('rejects hub diagrams that do not connect every card to the center', () => {
    const hub: GenerateLessonPlanAi['illustration'] = {
      title: "One order at Ada's shop",
      subtitle: 'One order service calls stock and payments directly',
      layout: 'hub',
      nodes: [
        { id: 'order-service', label: 'Order service', detail: 'Owns the order and its steps' },
        { id: 'stock-service', label: 'Stock service', detail: 'Reserves the bag of rice' },
        { id: 'payment-service', label: 'Payment service', detail: 'Checks the bank transfer' },
      ],
      edges: [
        { from: 'order-service', to: 'stock-service', label: 'gRPC Reserve' },
        { from: 'stock-service', to: 'payment-service', label: 'gRPC Authorize' },
      ],
      caption: 'Checkout calls stock and payments directly so each step reports a clear result before the reply.',
    };
    const issues = lessonPlanIssues({ ...validPlan, illustration: hub }).join(' ');
    expect(issues).toMatch(/hub arrows must connect the center "order-service" to another card/);
    expect(issues).toMatch(/connect the center "order-service" to "payment-service"/);
  });

  it('collects allowed numbers while ignoring technical identifiers', () => {
    expect(numericTokens('HTTP/2 and actions/checkout@v4 retry 3 times across 100 requests')).toEqual(['3', '100']);
    const allowed = lessonAllowedNumbers({
      ...validPlan,
      subtitle: 'Automate HTTP/2 checks with a workflow file on every push.',
      callout: 'Handling 3 failures before release avoids 2 hours of rework.',
    });
    expect(allowed.has('3')).toBe(true);
    expect(allowed.has('2')).toBe(true);
    expect(allowed.has('100')).toBe(false);
  });
});

const developedProblem: LessonSectionDraft = {
  heading: LESSON_PROBLEM_HEADING,
  paragraphs: [
    'At the end of the week a broken change reaches main, and nobody runs the full test suite until release day. That delay lets failures sit in the branch while other work builds on top of them, so the team has to untangle two changes at once to find the cause.',
    'Adding more reviewers does not fix this. Reviewers read the diff, but they rarely run the whole setup by hand, so a broken dependency or missed migration still slips through. The missing piece is a check that runs the same steps on every push, not another opinion after the merge.',
  ],
};

const developedConcept: LessonSectionDraft = {
  heading: 'Workflow triggers and jobs',
  paragraphs: [
    'A push to main matches the on trigger in the workflow file, so GitHub creates a run for that commit. The run schedules the test job on a runner, and the job runs its steps in order: checkout the repository, install the locked dependencies, and run the test command.',
    'Each job is a separate unit with its own steps, so the team can add a build job without turning the test job into one long shell script. GitHub starts jobs in parallel unless needs names a prerequisite, which lets the test and build work run side by side while the workflow still waits where order matters.',
  ],
};

describe('concept outline notes', () => {
  const allowed = lessonAllowedNumbers(validPlan);
  const validOutline: LessonConceptOutline = {
    steps: [
      'A push to main starts the ci.yml workflow because its on trigger lists push.',
      'GitHub creates a run for that commit and schedules the test job on a fresh ubuntu-latest runner.',
      'The runner checks out the repository, installs the locked dependencies with npm ci, and runs npm test.',
      'The job exits successfully when every test passes, and the run turns green for that commit.',
    ],
    terms: [
      { term: 'Workflow trigger', meaning: 'The on block that decides which events start a workflow run' },
      { term: 'Job', meaning: 'A group of steps that runs together on one runner' },
    ],
  };

  it('accepts concrete steps and terms for the scenario', () => {
    expect(lessonConceptOutlineIssues(validOutline, allowed)).toEqual([]);
  });

  it('flags thin or line-broken steps, thin terms, filler wording, and numbers absent from the plan', () => {
    const weak: LessonConceptOutline = {
      steps: [
        'A push starts a run.',
        'The runner processes\neverything for 500 jobs with a 25ms handshake and a crucial check in place.',
      ],
      terms: [{ term: 'Runner', meaning: 'Tiny' }],
    };
    const issues = lessonConceptOutlineIssues(weak, allowed).join(' ');
    expect(issues).toMatch(/steps: write 3 or 4 ordered steps/);
    expect(issues).toMatch(/steps\[0\]: write one complete sentence/);
    expect(issues).toMatch(/steps\[1\]: write one complete sentence/);
    expect(issues).toMatch(/terms: list 2 to 4 terms/);
    expect(issues).toMatch(/terms\[0\]: give the term/);
    expect(issues).toMatch(/remove filler or hype wording \("crucial"\)/);
    expect(issues).toMatch(/not in the plan: 500, 25/);
  });

  it('passes the section speaker the concrete notes and terms without asking for numeric amounts', () => {
    const system = buildConceptOutlineSystem(validPlan, validPlan.concepts[0]!, 0);
    expect(system).toContain('Concept 1 heading: Workflow triggers and jobs');
    expect(system).toContain('What this section must explain: Walk through a ci.yml workflow');
    expect(system).toContain('Use words only for amounts');
    expect(system).toContain('Technical names such as HTTP/2 are fine');
    expect(system).toContain('Use simple English and familiar comparisons');
  });
});

describe('lesson section validation', () => {
  const allowed = lessonAllowedNumbers(validPlan);

  it('accepts developed explanatory prose in words only', () => {
    expect(lessonSectionIssues('problem', 'trace', developedProblem, allowed)).toEqual([]);
    expect(lessonSectionIssues('concept', 'trace', developedConcept, allowed)).toEqual([]);
    expect(lessonSectionIssues('tradeoffs', 'trace', developedConcept, allowed)).toEqual([]);
  });

  it('flags invented numbers, numeric metrics, filler wording, and list formatting', () => {
    const invented: LessonSectionDraft = {
      ...developedProblem,
      paragraphs: [
        `${developedProblem.paragraphs[0]} A second check server costs 300 dollars per hour.`,
        `- ${developedProblem.paragraphs[1]}`,
      ],
    };
    const issues = lessonSectionIssues('problem', 'trace', invented, allowed).join(' ');
    expect(issues).toMatch(/not in the plan: 300/);
    expect(issues).toMatch(/write prose paragraphs, not list items or markdown/);

    const metrics: LessonSectionDraft = {
      ...developedProblem,
      paragraphs: [
        developedProblem.paragraphs[0]!.replace('At the end of the week', 'This takes 100ms at the end of the week'),
        developedProblem.paragraphs[1]!,
      ],
    };
    expect(lessonSectionIssues('problem', 'trace', metrics, allowed).join(' ')).toMatch(/remove numeric quantities like "100ms"/);

    const slop: LessonSectionDraft = {
      ...developedProblem,
      paragraphs: [
        developedProblem.paragraphs[0]!.replace('At the end of the week', 'This is a crucial step at the end of the week'),
        developedProblem.paragraphs[1]!,
      ],
    };
    expect(lessonSectionIssues('problem', 'trace', slop, allowed).join(' ')).toMatch(/remove filler or hype wording \("crucial"\)/);
  });

  it('flags thin paragraphs and sections that lack the minimum depth', () => {
    const thin: LessonSectionDraft = { heading: 'Too thin', paragraphs: ['Caching is fast.', 'It avoids the database.'] };
    const issues = lessonSectionIssues('concept', 'trace', thin, allowed).join(' ');
    expect(issues).toMatch(/too short/);
    expect(issues).toMatch(/only \d+ characters of explanation/);
  });

  it('requires a code snippet for a planned code example and accepts a word-only trace', () => {
    expect(lessonSectionIssues('workedExample', 'code', developedConcept, allowed).join(' ')).toMatch(
      /include a short code snippet in the code field/,
    );
    const coded: LessonSectionDraft = {
      ...developedConcept,
      code: { language: 'yaml', source: 'on: [push]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm test' },
    };
    expect(lessonSectionIssues('workedExample', 'code', coded, allowed)).toEqual([]);
    expect(lessonSectionIssues('workedExample', 'trace', developedConcept, allowed)).toEqual([]);
  });

  it('accepts a check section with one recap and three single-question prompts in words', () => {
    const check: LessonSectionDraft = {
      heading: 'Check yourself',
      paragraphs: [
        'A workflow file turns the checks the team runs locally into a pipeline that starts on every push. Jobs run the same steps on fresh runners, and secrets should stay short-lived and limited to the workflows that need them.',
      ],
      questions: [
        'What starts a GitHub Actions workflow, and what does a runner provide?',
        'If a workflow only deploys from the main branch, how should the deploy secret be scoped to limit what a leaked token can reach?',
        'Why might a team choose hosted runners over faster self-hosted runners?',
      ],
    };
    expect(lessonSectionIssues('check', 'trace', check, allowed)).toEqual([]);
  });

  it('rejects questions with an answer, two question marks, or no question mark, plus recap and question numbers', () => {
    const check: LessonSectionDraft = {
      heading: 'Check yourself',
      paragraphs: [
        'A workflow file turns the checks the team runs locally into a pipeline that starts on every push. Jobs run the same steps on fresh runners and finish 75% faster, while secrets should stay short-lived and limited to the workflows that need them.',
      ],
      questions: [
        'What is the runner? It is a virtual machine?',
        'Explain how 5 retries help.',
        'Why does a longer-lived token create a trade-off without a question mark',
      ],
    };
    const issues = lessonSectionIssues('check', 'trace', check, allowed).join(' ');
    expect(issues).toMatch(/not in the plan: 75/);
    expect(issues).toMatch(/remove numeric quantities like "75%"/);
    expect(issues).toMatch(/questions\[0\]: write one interrogative sentence/);
    expect(issues).toMatch(/questions\[1\]: write one interrogative sentence/);
    expect(issues).toMatch(/questions\[1\]: ask in words without counts/);
    expect(issues).toMatch(/questions\[2\]: write one interrogative sentence/);
  });

  it('builds role-specific prompts that name the scenario and keep prose in words', () => {
    const conceptPrompt = buildLessonSectionSystem(
      validPlan,
      {
        role: 'concept',
        heading: 'Workflow triggers and jobs',
        concept: validPlan.concepts[0],
        outline: {
          steps: ['A push starts a run.', 'A job gets a runner.', 'Steps run in order.'],
          terms: [{ term: 'Runner', meaning: 'The clean machine for one job' }],
        },
      },
    );
    expect(conceptPrompt).toContain('Section role: concept');
    expect(conceptPrompt).toContain('Concrete notes to explain, in order:');
    expect(conceptPrompt).toContain('Use words only in paragraphs');
    expect(conceptPrompt).toContain('Write in simple, clear English');
    expect(conceptPrompt).toContain('Use a familiar Nigerian example');

    const checkPrompt = buildLessonSectionSystem(validPlan, { role: 'check', heading: 'Check yourself' });
    expect(checkPrompt).toContain('exactly 3 questions');
    expect(checkPrompt).not.toContain('Concrete notes to explain');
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
