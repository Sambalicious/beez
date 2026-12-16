import { Resvg } from '@resvg/resvg-js';
import type {
  LessonIllustrationSourcePlan,
  LessonIllustrationSpec,
} from '../domain/lesson-illustration';

export const ILLUSTRATION_WIDTH = 1200;
export const ILLUSTRATION_HEIGHT = 720;

export type LessonIllustrationTheme = 'light' | 'dark';

interface AccentPalette {
  solid: string;
  soft: string;
}

interface IllustrationTheme {
  ink: string;
  muted: string;
  paper: string;
  paperDecoration: string;
  card: string;
  cardLine: string;
  labelLine: string;
  badgeText: string;
  shadow: string;
  shadowOpacity: number;
  accents: AccentPalette[];
}

const LIGHT_ACCENTS: AccentPalette[] = [
  { solid: '#1f6b52', soft: '#e6f3ec' },
  { solid: '#2c5fa8', soft: '#e8f0fb' },
  { solid: '#c45a1a', soft: '#fbebdd' },
  { solid: '#6b4ea8', soft: '#efe9fa' },
  { solid: '#0f7a7a', soft: '#e2f4f3' },
];

const DARK_ACCENTS: AccentPalette[] = [
  { solid: '#58c79e', soft: '#17362c' },
  { solid: '#78aaff', soft: '#1b2c49' },
  { solid: '#f39a5f', soft: '#432a1b' },
  { solid: '#b9a0f5', soft: '#32274a' },
  { solid: '#5cd3d3', soft: '#16393a' },
];

const ILLUSTRATION_THEMES: Record<LessonIllustrationTheme, IllustrationTheme> = {
  light: {
    ink: '#1d1d1f',
    muted: '#64646b',
    paper: '#f6efe3',
    paperDecoration: '#efe3d0',
    card: '#fffdf9',
    cardLine: '#e6dccb',
    labelLine: '#e8ddcc',
    badgeText: '#ffffff',
    shadow: '#5b4526',
    shadowOpacity: 0.1,
    accents: LIGHT_ACCENTS,
  },
  dark: {
    ink: '#f5f5f7',
    muted: '#a1a1a6',
    paper: '#19191b',
    paperDecoration: '#222226',
    card: '#28282b',
    cardLine: '#3a3a3f',
    labelLine: '#4a4a50',
    badgeText: '#101114',
    shadow: '#000000',
    shadowOpacity: 0.45,
    accents: DARK_ACCENTS,
  },
};

function themeFor(theme: LessonIllustrationTheme): IllustrationTheme {
  return ILLUSTRATION_THEMES[theme];
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LessonIllustrationImage {
  dataUri: string;
  alt: string;
  caption: string;
  width: number;
  height: number;
}

export interface LessonIllustrationImageSet {
  light: LessonIllustrationImage;
  dark: LessonIllustrationImage;
  alt: string;
  caption: string;
  width: number;
  height: number;
}

export interface LessonIllustrationFigure {
  lightDataUri: string;
  darkDataUri: string;
  alt: string;
  caption: string;
  width?: number;
  height?: number;
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function charWidth(char: string, fontSize: number, bold: boolean): number {
  if (char === ' ') return fontSize * 0.3;
  if ("ilI.,:;'|!/".includes(char)) return fontSize * 0.31;
  if ('mwMW@'.includes(char)) return fontSize * 0.86;
  if (/[A-Z0-9]/.test(char)) return fontSize * (bold ? 0.68 : 0.62);
  if (/[a-z]/.test(char)) return fontSize * (bold ? 0.57 : 0.52);
  return fontSize * 0.55;
}

export function estimateTextWidth(text: string, fontSize: number, bold = false): number {
  let total = 0;
  for (const char of text) total += charWidth(char, fontSize, bold);
  return total;
}

export function wrapSvgText(
  text: string,
  maxWidth: number,
  fontSize: number,
  bold: boolean,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';

  const appendWord = (word: string) => {
    let remaining = word;
    while (remaining && estimateTextWidth(remaining, fontSize, bold) > maxWidth && remaining.length > 1) {
      let cut = remaining.length - 1;
      while (cut > 1 && estimateTextWidth(remaining.slice(0, cut), fontSize, bold) > maxWidth) {
        cut -= 1;
      }
      if (current) {
        lines.push(current);
        current = '';
      }
      lines.push(remaining.slice(0, cut));
      remaining = remaining.slice(cut);
    }
    if (!remaining) return;
    const candidate = current ? `${current} ${remaining}` : remaining;
    if (current && estimateTextWidth(candidate, fontSize, bold) > maxWidth) {
      lines.push(current);
      current = remaining;
    } else {
      current = candidate;
    }
  };

  for (const word of words) appendWord(word);
  if (current) lines.push(current);

  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1] ?? '';
  while (last.length > 1 && estimateTextWidth(`${last}...`, fontSize, bold) > maxWidth) {
    last = last.slice(0, -1).trimEnd();
  }
  kept[maxLines - 1] = `${last}...`;
  return kept;
}

function svgTextBlock(
  lines: string[],
  x: number,
  firstBaseline: number,
  lineHeight: number,
  options: {
    fontSize: number;
    fontWeight?: number;
    fill: string;
    anchor?: 'start' | 'middle';
    letterSpacing?: number;
  },
): string {
  const attrs = [
    `x="${round(x)}"`,
    `y="${round(firstBaseline)}"`,
    `font-size="${options.fontSize}"`,
    `font-weight="${options.fontWeight ?? 400}"`,
    `fill="${options.fill}"`,
    options.anchor ? `text-anchor="${options.anchor}"` : '',
    options.letterSpacing !== undefined ? `letter-spacing="${options.letterSpacing}"` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const spans = lines
    .map((line, index) => {
      const dy = index === 0 ? 0 : lineHeight;
      return `<tspan x="${round(x)}" dy="${round(dy)}">${escapeXml(line)}</tspan>`;
    })
    .join('');
  return `<text ${attrs}>${spans}</text>`;
}

function renderHeader(spec: LessonIllustrationSpec, theme: LessonIllustrationTheme): string {
  const look = themeFor(theme);
  const titleSize = spec.title.length > 34 ? 34 : 38;
  const subtitleSize = spec.subtitle.length > 82 ? 18 : 20;
  const parts = [
    svgTextBlock([spec.title], 70, 76, 42, {
      fontSize: titleSize,
      fontWeight: 700,
      fill: look.ink,
      letterSpacing: -0.6,
    }),
    svgTextBlock([spec.subtitle], 72, 112, 24, {
      fontSize: subtitleSize,
      fill: look.muted,
    }),
  ];
  return parts.join('\n  ');
}

function renderCard(
  node: LessonIllustrationSpec['nodes'][number],
  index: number,
  rect: Rect,
  accent: AccentPalette,
  emphasized = false,
  theme: LessonIllustrationTheme = 'light',
): string {
  const look = themeFor(theme);
  const padX = rect.w >= 200 ? 28 : 22;
  const innerW = rect.w - padX * 2;
  const big = rect.h >= 200 || emphasized;
  const badgeR = big ? 23 : 17;
  const badgeCx = rect.x + padX + badgeR;
  const badgeCy = rect.y + (big ? 50 : 30);

  const labelSize = emphasized ? 27 : big ? 24 : 20;
  const labelLh = Math.round(labelSize * 1.22);
  const detailSize = emphasized ? 18 : big ? 17 : 14.5;
  const detailLh = Math.round(detailSize * 1.4);

  const labelLines = wrapSvgText(node.label, innerW, labelSize, true, 2);
  const labelBaseline = badgeCy + badgeR + (big ? 34 : 24);

  const remainingBottom = rect.y + rect.h - (big ? 42 : 20);
  const detailFirstBaseline =
    labelBaseline + (labelLines.length - 1) * labelLh + (big ? 12 : 8) + detailSize;
  const detailLineCount = Math.max(
    1,
    Math.min(big ? 4 : 2, Math.floor((remainingBottom - detailFirstBaseline) / detailLh) + 1),
  );
  const detailLines = wrapSvgText(node.detail, innerW, detailSize, false, detailLineCount);

  const parts: string[] = [
    `<rect x="${round(rect.x)}" y="${round(rect.y)}" width="${round(rect.w)}" height="${round(rect.h)}" rx="24" fill="${look.card}" stroke="${emphasized ? accent.solid : look.cardLine}" stroke-width="${emphasized ? 2.5 : 1.5}" filter="url(#cardShadow)"/>`,
    `<circle cx="${round(badgeCx)}" cy="${round(badgeCy)}" r="${badgeR}" fill="${accent.solid}"/>`,
    `<text x="${round(badgeCx)}" y="${round(badgeCy + badgeR * 0.34)}" font-size="${Math.round(badgeR * 0.95)}" font-weight="700" fill="${look.badgeText}" text-anchor="middle">${index + 1}</text>`,
    svgTextBlock(labelLines, rect.x + padX, labelBaseline, labelLh, {
      fontSize: labelSize,
      fontWeight: 700,
      fill: look.ink,
    }),
    detailLines.length > 0
      ? svgTextBlock(detailLines, rect.x + padX, detailFirstBaseline, detailLh, {
          fontSize: detailSize,
          fill: look.muted,
        })
      : '',
    `<rect x="${round(rect.x + padX)}" y="${round(rect.y + rect.h - (big ? 28 : 16))}" width="42" height="5" rx="2.5" fill="${accent.solid}"/>`,
  ];
  return parts.filter(Boolean).join('\n    ');
}

function renderArrowLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  paletteIndex: number,
  theme: LessonIllustrationTheme,
): string {
  const accents = themeFor(theme).accents;
  const color = accents[paletteIndex % accents.length]!.solid;
  return `<line x1="${round(x1)}" y1="${round(y1)}" x2="${round(x2)}" y2="${round(y2)}" stroke="${color}" stroke-width="3.2" stroke-linecap="round" marker-end="url(#arrow-${paletteIndex})"/>`;
}

function edgeLabelPill(
  lines: string[],
  cx: number,
  cy: number,
  maxWidth: number,
  colorIndex: number,
  fontSize = 13.5,
  theme: LessonIllustrationTheme = 'light',
): string {
  const look = themeFor(theme);
  const color = look.accents[colorIndex % look.accents.length]!.solid;
  const lineHeight = Math.round(fontSize * 1.2);
  const textWidth = Math.max(...lines.map((line) => estimateTextWidth(line, fontSize, true)));
  const pillW = Math.min(maxWidth, Math.max(46, textWidth + 20));
  const pillH = lines.length * lineHeight + 11;
  const x = cx - pillW / 2;
  const y = cy - pillH / 2;
  const firstBaseline = y + 5.5 + fontSize;
  return [
    `<rect x="${round(x)}" y="${round(y)}" width="${round(pillW)}" height="${round(pillH)}" rx="10" fill="${look.card}" stroke="${look.labelLine}" stroke-width="1.2"/>`,
    svgTextBlock(lines, cx, firstBaseline, lineHeight, {
      fontSize,
      fontWeight: 700,
      fill: color,
      anchor: 'middle',
    }),
  ].join('\n    ');
}

function renderFlow(spec: LessonIllustrationSpec, theme: LessonIllustrationTheme): string {
  const accents = themeFor(theme).accents;
  const nodes = spec.nodes;
  const count = nodes.length;
  const margin = 60;
  const gap = count === 3 ? 92 : count === 4 ? 76 : 62;
  const cardW = (ILLUSTRATION_WIDTH - margin * 2 - (count - 1) * gap) / count;
  const cardH = 300;
  const cardY = 232;
  const cardsX = nodes.map((_, index) => margin + index * (cardW + gap));

  const cardSvg = nodes
    .map((node, index) =>
      renderCard(
        node,
        index,
        { x: cardsX[index]!, y: cardY, w: cardW, h: cardH },
        accents[index % accents.length]!,
        false,
        theme,
      ),
    )
    .join('\n    ');

  const lineY = cardY + cardH / 2;
  const arrowSvg: string[] = [];
  const labelSvg: string[] = [];
  spec.edges.forEach((edge) => {
    const fromIndex = nodes.findIndex((node) => node.id === edge.from);
    const toIndex = nodes.findIndex((node) => node.id === edge.to);
    const x1 = cardsX[fromIndex]! + cardW + 4;
    const x2 = cardsX[toIndex]! - 7;
    const colorIndex = ((fromIndex % accents.length) + accents.length) % accents.length;
    arrowSvg.push(renderArrowLine(x1, lineY, x2, lineY, colorIndex, theme));

    const fontSize = 13.5;
    const maxPillWidth = gap + 18;
    const maxLines = 3;
    const lines = wrapSvgText(edge.label, maxPillWidth - 18, fontSize, true, maxLines);
    const pillHeight = lines.length * Math.round(fontSize * 1.2) + 11;
    const pillCenterY = lineY - 10 - pillHeight / 2;
    const cx = cardsX[fromIndex]! + cardW + gap / 2;
    labelSvg.push(edgeLabelPill(lines, cx, pillCenterY, maxPillWidth, colorIndex, fontSize, theme));
  });

  return [cardSvg, ...arrowSvg, ...labelSvg].join('\n    ');
}

function rectEdgePoint(rect: Rect, towardX: number, towardY: number): { x: number; y: number } {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const dx = towardX - cx;
  const dy = towardY - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const hw = rect.w / 2 - 2;
  const hh = rect.h / 2 - 2;
  const tx = dx === 0 ? Number.POSITIVE_INFINITY : hw / Math.abs(dx);
  const ty = dy === 0 ? Number.POSITIVE_INFINITY : hh / Math.abs(dy);
  const scale = Math.min(tx, ty);
  return { x: cx + dx * scale, y: cy + dy * scale };
}

function renderHub(spec: LessonIllustrationSpec, theme: LessonIllustrationTheme): string {
  const accents = themeFor(theme).accents;
  const [center, ...satellites] = spec.nodes;
  if (!center) return '';
  const k = satellites.length;
  const centerRect: Rect = { x: 440, y: 246, w: 320, h: 240 };
  const satW = 248;
  const satH = 172;
  const positions: Array<{ x: number; y: number }> =
    k === 2
      ? [
          { x: 70, y: 286 },
          { x: 882, y: 286 },
        ]
      : k === 3
        ? [
            { x: 70, y: 236 },
            { x: 882, y: 236 },
            { x: 476, y: 510 },
          ]
        : [
            { x: 84, y: 150 },
            { x: 84, y: 504 },
            { x: 868, y: 150 },
            { x: 868, y: 504 },
          ];
  const satRects = satellites.map((_, index) => ({
    x: positions[index]?.x ?? 84,
    y: positions[index]?.y ?? 168,
    w: satW,
    h: satH,
  }));
  const nodeInfo = new Map<string, { rect: Rect; index: number }>();
  nodeInfo.set(center.id, { rect: centerRect, index: 0 });
  satellites.forEach((node, index) => {
    nodeInfo.set(node.id, { rect: satRects[index]!, index: index + 1 });
  });

  const cardSvg = [
    renderCard(center, 0, centerRect, accents[0]!, true, theme),
    ...satellites.map((node, index) =>
      renderCard(node, index + 1, satRects[index]!, accents[(index + 1) % accents.length]!, false, theme),
    ),
  ].join('\n    ');

  const arrowSvg: string[] = [];
  const labelSvg: string[] = [];
  spec.edges.forEach((edge) => {
    const fromInfo = nodeInfo.get(edge.from);
    const toInfo = nodeInfo.get(edge.to);
    if (!fromInfo || !toInfo) return;
    const fromCenter = {
      x: fromInfo.rect.x + fromInfo.rect.w / 2,
      y: fromInfo.rect.y + fromInfo.rect.h / 2,
    };
    const toCenter = {
      x: toInfo.rect.x + toInfo.rect.w / 2,
      y: toInfo.rect.y + toInfo.rect.h / 2,
    };
    const start = rectEdgePoint(fromInfo.rect, toCenter.x, toCenter.y);
    const end = rectEdgePoint(toInfo.rect, fromCenter.x, fromCenter.y);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;
    const startPad = 6;
    const endPad = 12;
    const x1 = start.x + ux * startPad;
    const y1 = start.y + uy * startPad;
    const x2 = end.x - ux * endPad;
    const y2 = end.y - uy * endPad;
    const satelliteIndex = fromInfo.index === 0 ? toInfo.index : fromInfo.index;
    const colorIndex = ((satelliteIndex % accents.length) + accents.length) % accents.length;
    arrowSvg.push(renderArrowLine(x1, y1, x2, y2, colorIndex, theme));

    const fontSize = 13.5;
    const maxPillWidth = 156;
    const lines = wrapSvgText(edge.label, maxPillWidth - 18, fontSize, true, 2);
    const midX = (x1 + x2) / 2;
    const midY = (y1 + y2) / 2;
    labelSvg.push(edgeLabelPill(lines, midX, midY, maxPillWidth, colorIndex, fontSize, theme));
  });

  return [cardSvg, ...arrowSvg, ...labelSvg].join('\n    ');
}

export function renderLessonIllustrationSvg(
  spec: LessonIllustrationSpec,
  theme: LessonIllustrationTheme = 'light',
): string {
  const look = themeFor(theme);
  const markers = look.accents
    .map(
      (accent, index) =>
        `<marker id="arrow-${index}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 1 1 L 9 5 L 1 9 z" fill="${accent.solid}"/></marker>`,
    )
    .join('\n      ');
  const body = spec.layout === 'hub' ? renderHub(spec, theme) : renderFlow(spec, theme);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ILLUSTRATION_WIDTH}" height="${ILLUSTRATION_HEIGHT}" viewBox="0 0 ${ILLUSTRATION_WIDTH} ${ILLUSTRATION_HEIGHT}" font-family="'Helvetica Neue', Helvetica, Arial, sans-serif">
  <defs>
    <filter id="cardShadow" x="-20%" y="-20%" width="140%" height="150%">
      <feDropShadow dx="0" dy="6" stdDeviation="10" flood-color="${look.shadow}" flood-opacity="${look.shadowOpacity}"/>
    </filter>
    ${markers}
  </defs>
  <rect width="${ILLUSTRATION_WIDTH}" height="${ILLUSTRATION_HEIGHT}" fill="${look.paper}"/>
  <circle cx="1120" cy="40" r="240" fill="${look.paperDecoration}" opacity="0.9"/>
  <circle cx="40" cy="710" r="210" fill="${look.paperDecoration}" opacity="0.9"/>
  ${renderHeader(spec, theme)}
  <g>
    ${body}
  </g>
</svg>
`;
}

export function renderLessonIllustrationPng(
  spec: LessonIllustrationSpec,
  theme: LessonIllustrationTheme = 'light',
): Buffer {
  const svg = renderLessonIllustrationSvg(spec, theme);
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: ILLUSTRATION_WIDTH },
    font: { loadSystemFonts: true },
  });
  const rendered = resvg.render();
  return Buffer.from(rendered.asPng());
}

export function renderLessonIllustrationImage(
  spec: LessonIllustrationSpec,
  theme: LessonIllustrationTheme = 'light',
): LessonIllustrationImage {
  const png = renderLessonIllustrationPng(spec, theme);
  return {
    dataUri: `data:image/png;base64,${png.toString('base64')}`,
    alt: `${spec.title}. ${spec.subtitle}`.slice(0, 240),
    caption: spec.caption.trim(),
    width: ILLUSTRATION_WIDTH,
    height: ILLUSTRATION_HEIGHT,
  };
}

export function renderLessonIllustrationImages(spec: LessonIllustrationSpec): LessonIllustrationImageSet {
  const light = renderLessonIllustrationImage(spec, 'light');
  const dark = renderLessonIllustrationImage(spec, 'dark');
  return {
    light,
    dark,
    alt: light.alt,
    caption: light.caption,
    width: light.width,
    height: light.height,
  };
}

export function renderLessonIllustrationFigure(
  illustration: LessonIllustrationFigure,
  indent = '    ',
): string {
  const width = illustration.width ?? ILLUSTRATION_WIDTH;
  const height = illustration.height ?? ILLUSTRATION_HEIGHT;
  const alt = escapeXml(illustration.alt);
  return `<figure class="lesson-art">
${indent}  <img class="lesson-art-light" src="${escapeXml(illustration.lightDataUri)}" alt="${alt}" width="${width}" height="${height}" decoding="async">
${indent}  <img class="lesson-art-dark" src="${escapeXml(illustration.darkDataUri)}" alt="${alt}" width="${width}" height="${height}" decoding="async">
${indent}  <figcaption>${escapeXml(illustration.caption)}</figcaption>
${indent}</figure>`;
}

function shortenText(value: string, maxWords: number, maxChars: number): string {
  const words = value.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  let text = words.slice(0, maxWords).join(' ');
  if (text.length > maxChars) text = text.slice(0, Math.max(1, maxChars - 3)).trimEnd();
  return text.replace(/[,;:.\s]+$/, '') || 'Step';
}

function diagramLabel(value: string, maxWords: number, maxChars: number): string {
  const cleaned = value.trim().replace(/\s+/g, ' ');
  const words = cleaned.split(' ').filter(Boolean);
  if (cleaned.length <= maxChars && words.length <= maxWords) return cleaned;
  const sliced = words.slice(0, maxWords).join(' ');
  if (sliced.length <= maxChars) return sliced.replace(/[,;:.\s]+$/, '') || cleaned;
  const cut = sliced.slice(0, maxChars + 1);
  const boundary = cut.lastIndexOf(' ');
  const chosen = boundary > 0 ? cut.slice(0, boundary) : sliced.slice(0, maxChars);
  return chosen.replace(/[,;:.\s]+$/, '') || cleaned.slice(0, maxChars);
}

export function fallbackLessonIllustration(plan: LessonIllustrationSourcePlan): LessonIllustrationSpec {
  const nodes = plan.concepts.slice(0, 4).map((concept, index) => ({
    id: `card-${index + 1}`,
    label: shortenText(concept.heading, 4, 34),
    detail: shortenText(
      concept.brief.replace(/^(?:walk through|explain|show|describe|compare|trace)\s+/i, ''),
      8,
      56,
    ),
  }));
  while (nodes.length < 3) {
    nodes.push({
      id: `card-${nodes.length + 1}`,
      label: `Part ${nodes.length + 1}`,
      detail: 'Explain this part in the scenario',
    });
  }
  const edges = nodes.slice(0, -1).map((node, index) => ({
    from: node.id,
    to: nodes[index + 1]!.id,
    label: index === 0 ? 'starts' : 'then',
  }));
  const caption = shortenText(plan.callout, 30, 224);
  return {
    title: shortenText(plan.title, 5, 42),
    subtitle: shortenText(plan.subtitle.replace(/\.$/, ''), 14, 92),
    layout: 'flow',
    nodes: nodes as LessonIllustrationSpec['nodes'],
    edges: edges as LessonIllustrationSpec['edges'],
    caption: /[.!?]$/.test(caption) ? caption : `${caption}.`,
  };
}

function decodeHtmlText(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_m, code: string) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_m, code: string) => String.fromCodePoint(Number.parseInt(code, 10)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function plainText(fragment: string): string {
  return decodeHtmlText(fragment.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function firstMatchText(html: string, pattern: RegExp): string {
  const match = html.match(pattern);
  return match?.[1] ? plainText(match[1]) : '';
}

function cleanSubtitleForDiagram(subtitle: string): string {
  const trimmed = subtitle.trim().replace(/\.$/, '');
  const stripped = trimmed.replace(/^(?:understand how|understanding|mastering|learn how to|learn how|learn to)\s+/i, '');
  const chosen = stripped.length > 0 ? stripped : trimmed;
  return chosen.charAt(0).toUpperCase() + chosen.slice(1);
}

function summarizeParagraph(paragraph: string): string {
  let text = plainText(paragraph);
  if (text.length === 0) return '';
  const clauseMatch = text.match(/^(?:when|while|suppose|imagine|if)\b[^,]{4,90},\s*(.+)$/i);
  if (clauseMatch?.[1]) text = clauseMatch[1];
  text = text.replace(/^(?:imagine|suppose|consider)\s+/i, '');
  const sentence = text.match(/^(.+?[.!?])(?:\s|$)/)?.[1] ?? text;
  const trimmed = sentence.replace(/[,;:.!?\s]+$/, '').trim();
  if (trimmed.length === 0) return '';
  return shortenText(trimmed.charAt(0).toUpperCase() + trimmed.slice(1), 10, 56);
}

const NON_CONCEPT_HEADINGS =
  /^(?:what goes wrong|worked example|trade-?offs?(?: and failure modes)?|check yourself|primary source|related|follow-up)\b/i;

export function illustrationFromLessonHtml(rawHtml: string): LessonIllustrationSpec | null {
  const title = firstMatchText(rawHtml, /<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  if (!title) return null;
  const subtitle = firstMatchText(rawHtml, /<p\b[^>]*class=["'][^"']*\bsub\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
  const callout = firstMatchText(rawHtml, /<div\b[^>]*class=["'][^"']*\bcallout\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);

  const concepts: Array<{ heading: string; detail: string }> = [];
  const sectionPattern = /<h2\b[^>]*>([\s\S]*?)<\/h2>\s*<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  let match: RegExpExecArray | null;
  while ((match = sectionPattern.exec(rawHtml)) !== null) {
    const heading = plainText(match[1] ?? '');
    if (!heading || NON_CONCEPT_HEADINGS.test(heading)) continue;
    const detail = summarizeParagraph(match[2] ?? '');
    if (detail.length < 4) continue;
    concepts.push({ heading, detail });
    if (concepts.length >= 4) break;
  }
  if (concepts.length < 2) return null;

  const baseTitle = title.includes(':') ? title.split(':')[0]!.trim() : title;
  const nodes: LessonIllustrationSpec['nodes'] = [
    {
      id: 'lesson-idea',
      label: diagramLabel(baseTitle.replace(/^The\s+/i, ''), 4, 32),
      detail: cleanSubtitleForDiagram(subtitle)
        ? diagramLabel(cleanSubtitleForDiagram(subtitle), 9, 54)
        : 'Main idea of this lesson',
    },
    ...concepts.map((concept, index) => ({
      id: `concept-${index + 1}`,
      label: diagramLabel(concept.heading, 7, 38),
      detail: diagramLabel(concept.detail, 10, 56),
    })),
  ];
  const edges: LessonIllustrationSpec['edges'] = concepts.map((_, index) => ({
    from: 'lesson-idea',
    to: `concept-${index + 1}`,
    label: 'covers',
  }));
  const cleanCallout = callout
    .replace(/^Learn how\b/i, 'This lesson explains how')
    .replace(/\s+/g, ' ')
    .trim();
  const fallbackCaption = `A concept map of ${title} showing its main ideas and how they fit the lesson scenario.`;
  const captionSource = cleanCallout.length >= 30 ? cleanCallout : fallbackCaption;
  const captionBase = shortenText(captionSource, 28, 224);
  return {
    title: shortenText(title, 5, 42),
    subtitle: shortenText(cleanSubtitleForDiagram(subtitle) || 'Key ideas and how they work together', 14, 92),
    layout: 'hub',
    nodes,
    edges,
    caption: /[.!?]$/.test(captionBase) ? captionBase : `${captionBase}.`,
  };
}

const legacyIllustrationCache = new Map<string, LessonIllustrationImageSet>();
const LESSON_ART_FIGURE_PATTERN =
  /([ \t]*)<figure\b[^>]*class\s*=\s*["'][^"']*\blesson-art\b[^"']*["'][^>]*>[\s\S]*?<\/figure>/i;
const LESSON_ART_DARK_PATTERN = /class\s*=\s*["'][^"']*\blesson-art-dark\b/i;

function cachedLessonIllustration(spec: LessonIllustrationSpec): LessonIllustrationImageSet {
  const key = JSON.stringify(spec);
  const cached = legacyIllustrationCache.get(key);
  if (cached) return cached;
  const images = renderLessonIllustrationImages(spec);
  if (legacyIllustrationCache.size >= 40) {
    const oldest = legacyIllustrationCache.keys().next().value;
    if (oldest !== undefined) legacyIllustrationCache.delete(oldest);
  }
  legacyIllustrationCache.set(key, images);
  return images;
}

function figureFromImages(images: LessonIllustrationImageSet): string {
  return renderLessonIllustrationFigure({
    lightDataUri: images.light.dataUri,
    darkDataUri: images.dark.dataUri,
    alt: images.alt,
    caption: images.caption,
    width: images.width,
    height: images.height,
  });
}

function isGeneratedLessonHtml(rawHtml: string): boolean {
  if (/data-beez-lesson\s*=\s*["']1["']/i.test(rawHtml)) return true;
  return (
    rawHtml.includes('class="follow-up"') &&
    rawHtml.includes('<strong>Follow-up question:</strong>') &&
    rawHtml.includes('.follow-up {')
  );
}

/**
 * Generated lessons written before illustration support get a concept-map diagram
 * derived from their own headings and first paragraphs, inserted in memory so the
 * lesson file on disk stays untouched. Lessons keep both light and dark renders so
 * the figure follows the reader theme without writing to disk.
 */
export function withGeneratedLessonIllustration(rawHtml: string): string {
  if (!isGeneratedLessonHtml(rawHtml)) return rawHtml;
  if (!/<div\b[^>]*class\s*=\s*["'][^"']*\bwrap\b[^"']*["'][^>]*>/i.test(rawHtml)) return rawHtml;
  const existingFigure = rawHtml.match(LESSON_ART_FIGURE_PATTERN);
  if (existingFigure && LESSON_ART_DARK_PATTERN.test(existingFigure[0])) return rawHtml;
  const spec = illustrationFromLessonHtml(rawHtml);
  if (!spec) return rawHtml;
  const figure = figureFromImages(cachedLessonIllustration(spec));
  if (existingFigure) {
    return rawHtml.replace(LESSON_ART_FIGURE_PATTERN, (_match, indent: string) => `${indent}${figure}`);
  }
  const calloutPattern = /(<div\b[^>]*class=["'][^"']*\bcallout\b[^"']*["'][^>]*>[\s\S]*?<\/div>)/i;
  if (calloutPattern.test(rawHtml)) {
    return rawHtml.replace(calloutPattern, (_match, callout: string) => `${callout}\n    ${figure}`);
  }
  const subPattern = /(<p\b[^>]*class=["'][^"']*\bsub\b[^"']*["'][^>]*>[\s\S]*?<\/p>)/i;
  if (subPattern.test(rawHtml)) {
    return rawHtml.replace(subPattern, (_match, sub: string) => `${sub}\n    ${figure}`);
  }
  return rawHtml.replace(/(<section\b)/i, (_match, section: string) => `    ${figure}\n    ${section}`);
}
