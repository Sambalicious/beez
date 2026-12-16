import { describe, expect, it } from 'vitest';
import type { LessonIllustrationPlan } from '../src/ai/prompts';
import {
  estimateTextWidth,
  fallbackLessonIllustration,
  illustrationFromLessonHtml,
  renderLessonIllustrationImage,
  renderLessonIllustrationImages,
  renderLessonIllustrationPng,
  renderLessonIllustrationSvg,
  withGeneratedLessonIllustration,
  wrapSvgText,
} from '../src/parsers/lesson-illustration';
import { sanitizeLessonHtml } from '../src/parsers/lessons';
import { lessonIllustrationIssues } from '../src/engine/lesson-authoring';

const flowSpec: LessonIllustrationPlan = {
  title: "One order at Ada's shop",
  subtitle: 'REST at the door · gRPC inside · events for work that can wait',
  layout: 'flow',
  nodes: [
    { id: 'order', label: 'Order service', detail: 'Saves the order and emits OrderPlaced' },
    { id: 'broker', label: 'OrderPlaced broker', detail: 'Holds work until a worker is ready' },
    { id: 'stock', label: 'Stock worker', detail: 'Reserves the rice and retries safely' },
  ],
  edges: [
    { from: 'order', to: 'broker', label: 'event' },
    { from: 'broker', to: 'stock', label: 'consume' },
  ],
  caption:
    'The order service saves the order first, then publishes an event so stock and dispatch can work independently.',
};

const hubSpec: LessonIllustrationPlan = {
  title: "One payment at Ada's shop",
  subtitle: 'One order service calls typed services while events wait',
  layout: 'hub',
  nodes: [
    { id: 'orders', label: 'Order service', detail: 'Owns the order and its steps' },
    { id: 'stock', label: 'Stock service', detail: 'Reserves the rice' },
    { id: 'payments', label: 'Payment service', detail: 'Checks the transfer' },
  ],
  edges: [
    { from: 'orders', to: 'stock', label: 'gRPC Reserve' },
    { from: 'orders', to: 'payments', label: 'gRPC Authorize' },
  ],
  caption:
    'Checkout asks stock and payments directly over typed calls so each step reports a clear result before the reply.',
};

describe('lesson illustration rendering', () => {
  it('renders a flow diagram with escaped labels, nodes, edge labels and caption', () => {
    const svg = renderLessonIllustrationSvg({
      ...flowSpec,
      nodes: flowSpec.nodes.map((node, index) =>
        index === 0 ? { ...node, detail: 'Saves <the> order & emits OrderPlaced' } : node,
      ),
    });
    expect(svg).toContain('width="1200" height="720"');
    expect(svg).toContain('One order at Ada&#39;s shop');
    expect(svg).toContain('Saves &lt;the&gt; order &amp; emits');
    expect(svg).toContain('>OrderPlaced<');
    expect(svg).not.toContain('<the>');
    expect(svg).toContain('OrderPlaced broker');
    expect(svg).toContain('Stock worker');
    expect(svg).toContain('event');
    expect(svg).toContain('consume');
    expect(svg).toContain('marker-end="url(#arrow-0)"');
    expect(svg).toContain('marker-end="url(#arrow-1)"');
    expect(svg).not.toContain('<script');
  });

  it('renders a hub diagram with the center card emphasized and arrows to each satellite', () => {
    const svg = renderLessonIllustrationSvg(hubSpec);
    expect(svg).toContain('stroke-width="2.5"');
    expect(svg).toContain('Order service');
    expect(svg).toContain('Stock service');
    expect(svg).toContain('Payment service');
    expect(svg).toContain('gRPC Reserve');
    expect(svg).toContain('gRPC Authorize');
    expect(svg).toContain('marker-end="url(#arrow-1)"');
    expect(svg).toContain('marker-end="url(#arrow-2)"');
  });

  it('rasterizes to a 1200x720 PNG and wraps it as a PNG data URI for the lesson figure', () => {
    const png = renderLessonIllustrationPng(flowSpec);
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(720);
    expect(png.byteLength).toBeGreaterThan(10_000);
    expect(png.byteLength).toBeLessThan(400_000);

    const image = renderLessonIllustrationImage(flowSpec);
    expect(image.dataUri.startsWith('data:image/png;base64,')).toBe(true);
    expect(image.dataUri.length).toBeGreaterThan(10_000);
    expect(image).toMatchObject({
      width: 1200,
      height: 720,
      caption: flowSpec.caption,
      alt: `${flowSpec.title}. ${flowSpec.subtitle}`,
    });
  });

  it('renders a dark-theme diagram alongside the light one and keeps both in the image set', () => {
    const lightSvg = renderLessonIllustrationSvg(flowSpec, 'light');
    const darkSvg = renderLessonIllustrationSvg(flowSpec, 'dark');
    expect(lightSvg).toContain('fill="#f6efe3"');
    expect(lightSvg).toContain('fill="#fffdf9"');
    expect(darkSvg).toContain('fill="#19191b"');
    expect(darkSvg).toContain('fill="#28282b"');
    expect(darkSvg).toContain('fill="#f5f5f7"');
    expect(darkSvg).toContain('flood-color="#000000"');
    expect(darkSvg).not.toContain('#f6efe3');
    expect(darkSvg).not.toContain('#fffdf9');
    expect(darkSvg).toContain('One order at Ada&#39;s shop');
    expect(darkSvg).toContain('OrderPlaced broker');

    const lightPng = renderLessonIllustrationPng(flowSpec, 'light');
    const darkPng = renderLessonIllustrationPng(flowSpec, 'dark');
    expect(darkPng.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(darkPng.readUInt32BE(16)).toBe(1200);
    expect(darkPng.readUInt32BE(20)).toBe(720);
    expect(darkPng.equals(lightPng)).toBe(false);

    const images = renderLessonIllustrationImages(flowSpec);
    expect(images.light.dataUri.startsWith('data:image/png;base64,')).toBe(true);
    expect(images.dark.dataUri.startsWith('data:image/png;base64,')).toBe(true);
    expect(images.dark.dataUri).not.toBe(images.light.dataUri);
    expect(images).toMatchObject({
      width: 1200,
      height: 720,
      caption: flowSpec.caption,
      alt: `${flowSpec.title}. ${flowSpec.subtitle}`,
    });
  });

  it('wraps long text to the available width and truncates past the line limit', () => {
    expect(estimateTextWidth('Order service', 24, true)).toBeGreaterThan(120);
    const lines = wrapSvgText('OrderPlaced broker delivers work slowly', 95, 20, true, 2);
    expect(lines).toHaveLength(2);
    expect(lines.join(' ').length).toBeLessThanOrEqual('OrderPlaced broker delivers work slowly'.length);
    expect(lines[1]?.endsWith('...') || lines.join(' ').includes('slowly')).toBe(true);
    expect(wrapSvgText('Order service', 200, 20, true, 2)).toEqual(['Order service']);
  });
});

describe('lesson illustration fallback and validation', () => {
  const plan = {
    slug: 'github-actions-ci',
    title: 'GitHub Actions CI',
    subtitle: 'Automate build, test, and deploy with a workflow file on every push.',
    kicker: 'CI/CD',
    callout:
      'Running the same checks on every push catches a broken change before release day instead of discovering the failures at once.',
    scenario:
      'A small team merges a broken change on Friday afternoon, and nobody runs the tests until release day. They want every push to run the same checks.',
    concepts: [
      {
        heading: 'Workflow triggers and jobs',
        brief: 'Walk through a ci.yml workflow whose on trigger starts a run and splits work into jobs.',
      },
      {
        heading: 'Fresh runners and needs',
        brief: 'Explain why each job starts on a clean runner and how needs makes a build job wait for tests.',
      },
      {
        heading: 'Hosted runners and secrets',
        brief: 'Compare hosted and self-hosted runners and show how a secret reaches a step safely.',
      },
    ],
    workedExample: {
      kind: 'trace' as const,
      outline:
        'Every push starts a ci.yml run on a fresh runner that installs dependencies and runs the tests.',
    },
    relatedLinks: [],
    primarySource: { title: 'GitHub Actions Docs', url: 'https://docs.github.com/actions', note: 'Docs.' },
    followUpPrompt: 'How would you add a build job that waits for tests?',
    illustration: flowSpec,
  };

  it('builds a valid flow diagram from the plan when the model illustration cannot be used', () => {
    const fallback = fallbackLessonIllustration(plan);
    expect(fallback.layout).toBe('flow');
    expect(fallback.nodes).toHaveLength(3);
    expect(fallback.edges).toEqual([
      { from: 'card-1', to: 'card-2', label: 'starts' },
      { from: 'card-2', to: 'card-3', label: 'then' },
    ]);
    expect(lessonIllustrationIssues(fallback)).toEqual([]);
    const png = renderLessonIllustrationPng(fallback);
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  });

  it('rejects wrong flow order, broken hub links, numeric labels, and filler words', () => {
    expect(lessonIllustrationIssues(flowSpec)).toEqual([]);
    expect(lessonIllustrationIssues(hubSpec)).toEqual([]);

    const wrongFlow: LessonIllustrationPlan = {
      ...flowSpec,
      edges: [
        { from: 'broker', to: 'order', label: 'event' },
        { from: 'broker', to: 'stock', label: 'consume' },
      ],
      nodes: flowSpec.nodes.map((node, index) =>
        index === 2 ? { ...node, detail: 'Reserves 3 bags of rice quickly' } : node,
      ),
      caption: 'The order service saves the order first, then publishes a critical event for stock.',
    };
    const flowIssues = lessonIllustrationIssues(wrongFlow).join(' ');
    expect(flowIssues).toMatch(/flow arrows go in order from "order" to "broker"/);
    expect(flowIssues).toMatch(/use words only in the diagram/);
    expect(flowIssues).toMatch(/remove filler or hype wording \("critical"\)/);

    const brokenHub: LessonIllustrationPlan = {
      ...hubSpec,
      edges: [
        { from: 'orders', to: 'stock', label: 'gRPC Reserve' },
        { from: 'stock', to: 'payments', label: 'gRPC Authorize' },
      ],
      nodes: [...hubSpec.nodes, { id: 'events', label: 'Event broker', detail: 'Delivers events to workers' }],
    };
    const hubIssues = lessonIllustrationIssues(brokenHub).join(' ');
    expect(hubIssues).toMatch(/hub needs 3 arrows/);
    expect(hubIssues).toMatch(/hub arrows must connect the center "orders" to another card/);
    expect(hubIssues).toMatch(/connect the center "orders" to "events"/);
  });
});

describe('generated lesson illustration upgrade', () => {
  const legacyGenerated = `<!DOCTYPE html>
<html lang="en" data-beez-lesson="1">
<head><meta charset="utf-8"><title>Lesson 0001 · Backend Communications</title><style>body { color: #111; }</style></head>
<body>
  <div class="wrap">
    <p class="kicker">Lesson 0001</p>
    <h1>Backend Communications</h1>
    <p class="sub">Understand how HTTP/1.1, HTTP/2, and WebSockets enable fast transfer.</p>
    <div class="callout"><p>Learn how HTTP/1.1, HTTP/2, and WebSockets carry requests.</p></div>
    <section><h2>What goes wrong</h2><p>A slow request blocks the app.</p></section>
    <section><h2>HTTP/1.1</h2><p>A customer places an order at the app, triggering an HTTP POST request to the server's /order endpoint.</p></section>
    <section><h2>HTTP/2</h2><p>When a customer places an order, the app sends this event to the backend server using HTTP/2.</p></section>
    <section><h2>WebSockets</h2><p>When a customer places an order, they trigger a WebSocket connection to the server.</p></section>
    <section><h2>Worked example</h2><p>The courier app sends updates.</p></section>
    <section><h2>Check yourself</h2><p>Recap of the lesson.</p></section>
  </div>
</body>
</html>`;

  it('derives a hub concept diagram from an existing generated lesson without touching the file text', () => {
    const spec = illustrationFromLessonHtml(legacyGenerated);
    expect(spec).not.toBeNull();
    expect(spec?.layout).toBe('hub');
    expect(spec?.title).toBe('Backend Communications');
    expect(spec?.subtitle).toBe('HTTP/1.1, HTTP/2, and WebSockets enable fast transfer');
    expect(spec?.nodes.map((node) => node.label)).toEqual([
      'Backend Communications',
      'HTTP/1.1',
      'HTTP/2',
      'WebSockets',
    ]);
    expect(spec?.nodes[1]?.detail).toBe('A customer places an order at the app, triggering an');
    expect(spec?.nodes[2]?.detail).toBe('The app sends this event to the backend server using');
    expect(spec?.edges.map((edge) => edge.label)).toEqual(['covers', 'covers', 'covers']);
    expect(spec?.caption).toBe('This lesson explains how HTTP/1.1, HTTP/2, and WebSockets carry requests.');
  });

  it('inserts a theme-aware figure after the callout once and keeps imported or already illustrated lessons alone', () => {
    const upgraded = withGeneratedLessonIllustration(legacyGenerated);
    expect(upgraded).toContain('<figure class="lesson-art">');
    expect(upgraded).toContain('class="lesson-art-light" src="data:image/png;base64,');
    expect(upgraded).toContain('class="lesson-art-dark" src="data:image/png;base64,');
    expect(upgraded.match(/src="data:image\/png;base64,/g) ?? []).toHaveLength(2);
    expect(upgraded).toContain('<figcaption>This lesson explains how HTTP/1.1');
    expect(upgraded.match(/<figure\b/g) ?? []).toHaveLength(1);
    expect(upgraded.match(/<figcaption>/g) ?? []).toHaveLength(1);
    expect(upgraded.indexOf('<figure class="lesson-art">')).toBeGreaterThan(upgraded.indexOf('class="callout"'));
    expect(upgraded.indexOf('<figure class="lesson-art">')).toBeLessThan(upgraded.indexOf('<section><h2>What goes wrong'));
    expect(legacyGenerated).not.toContain('lesson-art');
    expect(withGeneratedLessonIllustration(upgraded)).toBe(upgraded);

    const imported = '<!DOCTYPE html><html><head><title>Imported</title></head><body><h1>Imported</h1><h2>One</h2><p>First idea here.</p><h2>Two</h2><p>Second idea here.</p></body></html>';
    expect(withGeneratedLessonIllustration(imported)).toBe(imported);
  });

  it('upgrades a single-image figure from the first illustration release to both theme variants', () => {
    const upgraded = withGeneratedLessonIllustration(legacyGenerated);
    const single = upgraded.replace(/\n\s*<img class="lesson-art-dark"[^>]*>/, '');
    expect(single).toContain('class="lesson-art-light"');
    expect(single).not.toContain('lesson-art-dark');

    const repaired = withGeneratedLessonIllustration(single);
    expect(repaired).toContain('class="lesson-art-light" src="data:image/png;base64,');
    expect(repaired).toContain('class="lesson-art-dark" src="data:image/png;base64,');
    expect(repaired.match(/<figure\b/g) ?? []).toHaveLength(1);
    expect(withGeneratedLessonIllustration(repaired)).toBe(repaired);
  });

  it('recognises the oldest Beez lesson template before data-beez-lesson was added', () => {
    const oldest = legacyGenerated
      .replace(' data-beez-lesson="1"', '')
      .replace('</style>', '.follow-up { margin-top: 2rem; }</style>')
      .replace('</body>', '<section class="follow-up"><p><strong>Follow-up question:</strong> What happens next?</p></section></body>');
    const upgraded = withGeneratedLessonIllustration(oldest);
    expect(upgraded).toContain('<figure class="lesson-art">');
    expect(upgraded).toContain('src="data:image/png;base64,');
    expect(withGeneratedLessonIllustration(oldest.replace('.follow-up { margin-top: 2rem; }', ''))).not.toContain('lesson-art');
  });

  it('keeps the derived illustration through lesson sanitization and refreshes the generated template CSS', () => {
    const sanitized = sanitizeLessonHtml(legacyGenerated);
    expect(sanitized).toContain('<figure class="lesson-art">');
    expect(sanitized).toContain('class="lesson-art-light" src="data:image/png;base64,');
    expect(sanitized).toContain('class="lesson-art-dark" src="data:image/png;base64,');
    expect(sanitized).toContain('<figcaption>This lesson explains how HTTP/1.1');
    expect(sanitized).toContain('--art-bg: #19191b');
    expect(sanitized).toContain('.lesson-art .lesson-art-dark { display: none; }');
    expect(sanitized).toContain(':root:not([data-theme="light"]) .lesson-art .lesson-art-light { display: none; }');
    expect(sanitized).toContain(':root:not([data-theme="light"]) .lesson-art .lesson-art-dark { display: block; }');
    expect(sanitized).toContain('.lesson-art .lesson-art-light { display: block !important; }');
    expect(sanitized).toContain('.lesson-art .lesson-art-dark { display: none !important; }');
    expect(sanitized).not.toContain('body { color: #111; }');
    expect(sanitized).not.toContain('allow-same-origin');
    expect(sanitized.match(/<script\b[^>]*>/gi) ?? []).toHaveLength(1);
    expect(sanitized).not.toContain('<script nonce="1234567890abcdef1234567890abcdef">alert');
  });
});
