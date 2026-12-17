import { createHash, randomBytes } from 'node:crypto';
import { posix } from 'node:path';
import {
  html as parse5Html,
  parse,
  parseFragment,
  serialize,
  type DefaultTreeAdapterTypes,
} from 'parse5';
import type { LessonPrimarySource, LessonRelatedLink } from '@beez/contracts';
import {
  renderLessonIllustrationFigure,
  withGeneratedLessonIllustration,
  type LessonIllustrationFigure,
} from './lesson-illustration';
import { humanizeSlug } from './topic';

export function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number.parseInt(code, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_match, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

export function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

const LESSON_WORDS_PER_MINUTE = 150;
const NON_PROSE_ELEMENTS = new Set(['head', 'script', 'style', 'noscript', 'template', 'svg', 'math']);
const WORD_RE = /[\p{L}\p{N}]+(?:['\u2019-][\p{L}\p{N}]+)*/gu;

function countProseWords(node: Parse5ChildNode | Parse5ParentNode): number {
  if (!('childNodes' in node)) return 0;
  let count = 0;
  for (const child of node.childNodes) {
    if (isElement(child)) {
      if (!NON_PROSE_ELEMENTS.has(child.tagName.toLowerCase())) count += countProseWords(child);
    } else if (isTextNode(child)) {
      count += child.value.match(WORD_RE)?.length ?? 0;
    }
  }
  return count;
}

function collectProseText(node: Parse5ChildNode | Parse5ParentNode, parts: string[]): void {
  if (!('childNodes' in node)) return;
  for (const child of node.childNodes) {
    if (isElement(child)) {
      if (!NON_PROSE_ELEMENTS.has(child.tagName.toLowerCase())) collectProseText(child, parts);
    } else if (isTextNode(child)) {
      const trimmed = child.value.replace(/\s+/g, ' ').trim();
      if (trimmed) parts.push(trimmed);
    }
  }
}

/** Extracts visible lesson prose for the offline search index, skipping head, scripts, styles, and diagrams. */
export function extractLessonText(rawHtml: string): string {
  const parts: string[] = [];
  collectProseText(parse(rawHtml), parts);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/** Estimates how long a lesson takes to read and complete, rounded up to whole minutes. */
export function estimateLessonMinutes(rawHtml: string): number {
  const words = countProseWords(parse(rawHtml));
  return Math.max(1, Math.ceil(words / LESSON_WORDS_PER_MINUTE));
}

export function extractLessonTitle(rawHtml: string, slug: string): string {
  const match = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  let title = match?.[1] ? stripTags(match[1]) : '';
  title = title.replace(/^Lesson\s+\d{4}\s*(?:[\u00b7\u2022\-:|]\s*)+/i, '').trim();
  if (!title) return humanizeSlug(slug);
  return title;
}

function decodeUrlEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_m, c: string) => String.fromCodePoint(Number.parseInt(c, 16)))
    .replace(/&#(\d+);/g, (_m, c: string) => String.fromCodePoint(Number.parseInt(c, 10)))
    .replace(/&amp;/gi, '&');
}

type Parse5Attribute = DefaultTreeAdapterTypes.Element['attrs'][number];
type Parse5ChildNode = DefaultTreeAdapterTypes.ChildNode;
type Parse5Element = DefaultTreeAdapterTypes.Element;
type Parse5ParentNode = DefaultTreeAdapterTypes.ParentNode;

const DANGEROUS_ELEMENTS = new Set([
  'script',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'base',
  'meta',
  'link',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'option',
  'svg',
  'math',
  'template',
  'noscript',
  'audio',
  'video',
  'source',
  'track',
  'canvas',
  'portal',
]);

const DROPPED_ATTRIBUTES = new Set([
  'srcdoc',
  'formaction',
  'action',
  'ping',
  'background',
  'dynsrc',
  'lowsrc',
  'srcset',
]);

const URL_ATTRIBUTES = new Set(['href', 'src', 'xlink:href', 'poster']);

export const BRIDGE_SCRIPT =
  '(function(){function f(e){var t=e.target;while(t&&t.nodeType===1&&t.tagName!=="A"){t=t.parentNode;}if(!t||t.tagName!=="A"){return;}var h=t.getAttribute("href");if(!h){return;}e.preventDefault();window.parent.postMessage({type:"beez:navigate",href:h},"*");}function s(){var t=window.getSelection?String(window.getSelection()).trim():"";if(t){window.parent.postMessage({type:"beez:selection",text:t.slice(0,1200)},"*");}}var st=0;document.addEventListener("click",f,true);document.addEventListener("mouseup",function(){setTimeout(s,0);},true);document.addEventListener("keyup",function(e){if(e.shiftKey||e.key==="Shift"){setTimeout(s,0);}},true);window.addEventListener("scroll",function(){var n=Date.now();if(n-st<200){return;}st=n;window.parent.postMessage({type:"beez:scroll",y:Math.max(0,Math.round(window.scrollY))},"*");},false);window.addEventListener("message",function(e){var d=e.data;if(!d){return;}if(d.type==="beez:print"){window.print();}else if(d.type==="beez:theme"&&document.documentElement.dataset.beezLesson==="1"&&(d.theme==="dark"||d.theme==="light")){document.documentElement.dataset.theme=d.theme;}else if(d.type==="beez:scrollTo"&&typeof d.y==="number"){window.scrollTo(0,Math.max(0,d.y));}});})();';

export const BRIDGE_SCRIPT_HASH = `sha256-${createHash('sha256').update(BRIDGE_SCRIPT).digest('base64')}`;

function isElement(node: Parse5ChildNode): node is Parse5Element {
  return node.nodeName !== '#comment' && node.nodeName !== '#text' && node.nodeName !== '#documentType';
}

function isTextNode(node: Parse5ChildNode): node is DefaultTreeAdapterTypes.TextNode {
  return node.nodeName === '#text' && 'value' in node;
}

function normalizedUrl(value: string): string {
  // eslint-disable-next-line no-control-regex -- control characters are stripped before URL scheme checks
  return value.replace(/[\u0000-\u0020\u007f]+/g, '').toLowerCase();
}

function hasDangerousScheme(value: string): boolean {
  const normalized = normalizedUrl(value);
  return (
    normalized.startsWith('javascript:') ||
    normalized.startsWith('vbscript:') ||
    normalized.startsWith('data:text/html') ||
    normalized.startsWith('data:image/svg+xml')
  );
}

function hasUnsafeStyle(value: string): boolean {
  const normalized = normalizedUrl(value);
  return (
    normalized.includes('expression(') ||
    normalized.includes('javascript:') ||
    normalized.includes('vbscript:') ||
    normalized.includes('data:text/html') ||
    normalized.includes('data:image/svg+xml')
  );
}

function isSafeImageSrc(value: string): boolean {
  const trimmed = value.trim();
  if (/^data:image\/(?:png|jpe?g|gif|webp)(?:[;,]|$)/i.test(trimmed)) return true;
  if (trimmed.length === 0 || trimmed.startsWith('//')) return false;
  return !/^[a-z][a-z0-9+.-]*:/i.test(trimmed);
}

function attributeName(attribute: Parse5Attribute): string {
  const base = attribute.name.toLowerCase();
  return attribute.prefix ? `${attribute.prefix.toLowerCase()}:${base}` : base;
}

function sanitizeAttributes(element: Parse5Element, tagName: string): void {
  const safe: Parse5Attribute[] = [];
  for (const attribute of element.attrs) {
    const name = attributeName(attribute);
    if (name.startsWith('on')) continue;
    if (DROPPED_ATTRIBUTES.has(name)) continue;
    if (URL_ATTRIBUTES.has(name) && hasDangerousScheme(attribute.value)) {
      if (name === 'href' || name === 'xlink:href') safe.push({ ...attribute, value: '#' });
      continue;
    }
    if (name === 'style' && hasUnsafeStyle(attribute.value)) continue;
    if (tagName === 'img' && name === 'src' && !isSafeImageSrc(attribute.value)) continue;
    safe.push(attribute);
  }
  element.attrs = safe;
}

function sanitizeStyleElement(element: Parse5Element): void {
  for (const child of element.childNodes) {
    if (isTextNode(child)) {
      child.value = child.value
        .replace(/@import\s+[^;]+;?/gi, '')
        .replace(/<\/style/gi, '<\\/style');
    }
  }
}

function sanitizeChildNodes(parent: Parse5ParentNode): void {
  const kept: Parse5ChildNode[] = [];
  for (const child of parent.childNodes) {
    if (child.nodeName === '#comment') continue;
    if (isElement(child)) {
      const tagName = child.tagName.toLowerCase();
      if (DANGEROUS_ELEMENTS.has(tagName)) continue;
      sanitizeAttributes(child, tagName);
      sanitizeChildNodes(child);
      if (tagName === 'style') sanitizeStyleElement(child);
    }
    kept.push(child);
  }
  parent.childNodes = kept;
}

function createHtmlElement(tagName: string, attrs: Parse5Attribute[] = []): Parse5Element {
  return {
    nodeName: tagName,
    tagName,
    attrs,
    namespaceURI: parse5Html.NS.HTML,
    childNodes: [],
    parentNode: null,
  };
}

function findChildElement(parent: Parse5ParentNode, tagName: string): Parse5Element | null {
  for (const child of parent.childNodes) {
    if (isElement(child) && child.tagName.toLowerCase() === tagName) return child;
  }
  return null;
}

function attachChild(parent: Parse5ParentNode, child: Parse5ChildNode): void {
  child.parentNode = parent;
  parent.childNodes.push(child);
}

// Secret per-process salt keeps bridge nonces unpredictable while making the same
// sanitized lesson produce the same HTML on every request, so refetches do not reload the iframe.
const BRIDGE_NONCE_SALT = randomBytes(32).toString('hex');

function generateNonce(seed: string): string {
  return createHash('sha256').update(BRIDGE_NONCE_SALT).update(seed).digest('hex').slice(0, 32);
}

export function sanitizeHtmlFragment(html: string): string {
  const fragment = parseFragment(html);
  sanitizeChildNodes(fragment);
  return serialize(fragment);
}

function findDescendantElement(parent: Parse5ParentNode, tagName: string): Parse5Element | null {
  for (const child of parent.childNodes) {
    if (!isElement(child)) continue;
    if (child.tagName.toLowerCase() === tagName) return child;
    const nested = findDescendantElement(child, tagName);
    if (nested) return nested;
  }
  return null;
}

function upgradeGeneratedLessonTemplate(
  rawHtml: string,
  htmlRoot: Parse5Element,
  head: Parse5Element,
): void {
  const hasMarker = htmlRoot.attrs.some((attribute) => attribute.name === 'data-beez-lesson');
  const isLegacyGenerated =
    rawHtml.includes('class="follow-up"') &&
    rawHtml.includes('<strong>Follow-up question:</strong>') &&
    rawHtml.includes('.follow-up {');
  if (!hasMarker && !isLegacyGenerated) return;

  if (!hasMarker) {
    htmlRoot.attrs = [...htmlRoot.attrs, { name: 'data-beez-lesson', value: '1' }];
  }
  // Generated lessons are app-managed; keep their template in step with the current reader.
  let style = findDescendantElement(head, 'style');
  if (!style) {
    style = createHtmlElement('style');
    attachChild(head, style);
  }
  const textNode: Parse5ChildNode = { nodeName: '#text', value: LESSON_CSS, parentNode: style };
  style.childNodes = [textNode];
}

export function sanitizeLessonHtml(rawHtml: string): string {
  const doc = parse(withGeneratedLessonIllustration(rawHtml));
  sanitizeChildNodes(doc);

  let htmlRoot = findChildElement(doc, 'html');
  if (!htmlRoot) {
    htmlRoot = createHtmlElement('html');
    attachChild(doc, htmlRoot);
  }
  let head = findChildElement(htmlRoot, 'head');
  if (!head) {
    head = createHtmlElement('head');
    head.parentNode = htmlRoot;
    htmlRoot.childNodes.unshift(head);
  }
  let body = findChildElement(htmlRoot, 'body');
  if (!body) {
    body = createHtmlElement('body');
    attachChild(htmlRoot, body);
  }

  // Generated lessons keep their template across releases; restyle Beez template pages in memory.
  upgradeGeneratedLessonTemplate(rawHtml, htmlRoot, head);

  const nonce = generateNonce(serialize(doc));
  const csp = `default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'nonce-${nonce}'; connect-src 'none'; form-action 'none'; base-uri 'none';`;

  const meta = createHtmlElement('meta', [
    { name: 'http-equiv', value: 'Content-Security-Policy' },
    { name: 'content', value: csp },
  ]);
  meta.parentNode = head;
  head.childNodes.unshift(meta);

  const script = createHtmlElement('script', [{ name: 'nonce', value: nonce }]);
  const scriptText: Parse5ChildNode = { nodeName: '#text', value: BRIDGE_SCRIPT, parentNode: script };
  script.childNodes.push(scriptText);
  // Run the link/theme bridge before the lesson body parses so early link clicks are intercepted.
  attachChild(head, script);

  return serialize(doc);
}

const EXTERNAL_ANCHOR_RE = /<a\b[^>]*href\s*=\s*"([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;

export function extractPrimarySource(rawHtml: string, resourcesContent: string): LessonPrimarySource | null {
  const anchors: Array<{ url: string; label: string; context: string; index: number }> = [];
  let match: RegExpExecArray | null;
  EXTERNAL_ANCHOR_RE.lastIndex = 0;
  while ((match = EXTERNAL_ANCHOR_RE.exec(rawHtml)) !== null) {
    const url = decodeUrlEntities(match[1] ?? '').trim();
    if (!/^https?:\/\//i.test(url)) continue;
    const label = stripTags(match[2] ?? '');
    const start = rawHtml.lastIndexOf('<h2', match.index);
    const context = rawHtml.slice(Math.max(0, start >= 0 && match.index - start < 1200 ? start : match.index - 500), match.index);
    anchors.push({ url, label, context, index: match.index });
  }
  if (anchors.length === 0) return null;
  const preferred =
    anchors.find((a) => /primary source|read this next|go deeper/i.test(a.context)) ??
    anchors.find((a) => /class\s*=\s*"[^"]*source/i.test(a.context)) ??
    anchors[0];
  if (!preferred) return null;
  const note = resourcesContent.includes(preferred.url)
    ? 'Official reference from RESOURCES.md'
    : 'Primary source referenced in the lesson.';
  return {
    title: preferred.label || new URL(preferred.url).hostname,
    url: preferred.url,
    note,
  };
}

const ANCHOR_RE = /<a\b[^>]*href\s*=\s*"([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;

export function extractRelatedLinks(rawHtml: string): LessonRelatedLink[] {
  const links: LessonRelatedLink[] = [];
  const seen = new Set<string>();
  let match: RegExpExecArray | null;
  ANCHOR_RE.lastIndex = 0;
  while ((match = ANCHOR_RE.exec(rawHtml)) !== null) {
    const href = decodeUrlEntities(match[1] ?? '').trim();
    if (!href || href.startsWith('#')) continue;
    if (/^[a-z][a-z0-9+.-]*:/i.test(href)) continue;
    if (href.startsWith('//') || href.startsWith('/') || href.includes('\0')) continue;
    const normalized = posix.normalize(posix.join('lessons', href));
    if (normalized.startsWith('..') || normalized.startsWith('/')) continue;
    if (seen.has(href)) continue;
    const label = stripTags(match[2] ?? '') || href;
    seen.add(href);
    links.push({ label, href });
    if (links.length >= 30) break;
  }
  return links;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export type GeneratedLessonIllustration = LessonIllustrationFigure;

export interface GeneratedLessonContent {
  slug: string;
  title: string;
  subtitle: string;
  kicker: string;
  sections: Array<{ heading: string; bodyHtml: string }>;
  callout?: string | null;
  illustration?: GeneratedLessonIllustration | null;
  relatedLinks: Array<{ label: string; href: string }>;
  primarySource: { title: string; url?: string | null; note: string };
  followUpPrompt: string;
}

const LESSON_CSS = `
    :root {
      color-scheme: dark;
      --bg: #1c1c1e;
      --ink: #f5f5f7;
      --muted: #a1a1a6;
      --line: rgba(255, 255, 255, 0.1);
      --surface: #2c2c2e;
      --accent-soft: rgba(255, 255, 255, 0.12);
      --code-bg: #2c2c2e;
      --art-bg: #19191b;
    }
    :root[data-theme="light"] {
      color-scheme: light;
      --bg: #ffffff;
      --ink: #1c1c1e;
      --muted: #636366;
      --line: rgba(60, 60, 67, 0.14);
      --surface: #f2f2f7;
      --accent-soft: rgba(60, 60, 67, 0.08);
      --code-bg: #f2f2f7;
      --art-bg: #f6efe3;
    }
    * { box-sizing: border-box; }
    html { font-size: 16px; background: var(--bg); }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", system-ui, "Segoe UI", "Helvetica Neue", Arial, sans-serif;
      font-size: 1rem;
      line-height: 1.6;
      letter-spacing: -0.005em;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
      text-rendering: optimizeLegibility;
    }
    .wrap { max-width: 720px; margin: 0 auto; padding: 3rem 1.75rem 4.5rem; }
    .kicker {
      font-size: 0.72rem;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--muted);
      margin: 0 0 0.75rem;
    }
    h1 {
      font-size: clamp(2rem, 4vw, 2.5rem);
      line-height: 1.08;
      letter-spacing: -0.03em;
      margin: 0 0 0.75rem;
      font-weight: 700;
      text-wrap: balance;
    }
    .sub {
      color: var(--muted);
      font-size: 1.125rem;
      line-height: 1.45;
      letter-spacing: -0.012em;
      margin: 0 0 2rem;
    }
    h2 {
      font-size: 1.375rem;
      line-height: 1.25;
      letter-spacing: -0.02em;
      margin: 2.25rem 0 0.75rem;
      font-weight: 600;
    }
    p { margin: 0 0 1rem; }
    ul, ol { margin: 0 0 1rem; padding-left: 1.35rem; }
    li { margin: 0.35rem 0; }
    strong { font-weight: 600; }
    a {
      color: var(--ink);
      text-decoration: underline;
      text-decoration-color: color-mix(in srgb, var(--ink) 45%, transparent);
      text-underline-offset: 3px;
    }
    a:hover { text-decoration-color: var(--ink); }
    a:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; border-radius: 4px; }
    code {
      font-family: ui-monospace, "SF Mono", Menlo, Monaco, Consolas, monospace;
      font-size: 0.86em;
      background: var(--accent-soft);
      padding: 0.12em 0.36em;
      border-radius: 6px;
    }
    pre {
      background: var(--code-bg);
      border: 1px solid var(--line);
      border-radius: 14px;
      padding: 0.95rem 1.1rem;
      overflow-x: auto;
      font-size: 0.84rem;
      line-height: 1.55;
      margin: 0 0 1.25rem;
    }
    pre code { background: transparent; padding: 0; font-size: inherit; }
    blockquote {
      margin: 0 0 1rem;
      padding: 0.1rem 0 0.1rem 1rem;
      border-left: 3px solid var(--line);
      color: var(--muted);
    }
    table { width: 100%; border-collapse: collapse; margin: 0 0 1.25rem; font-size: 0.92rem; }
    th, td { border-bottom: 1px solid var(--line); padding: 0.65rem 0.75rem 0.65rem 0; text-align: left; vertical-align: top; }
    th {
      font-size: 0.75rem;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--muted);
    }
    tr:last-child td { border-bottom: 0; }
    .callout {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 16px;
      padding: 1rem 1.15rem;
      margin: 0 0 0.5rem;
    }
    .callout p { margin: 0; font-weight: 500; }
    .source, .related, .follow-up { margin-top: 2.25rem; }
    .source, .related { border-top: 1px solid var(--line); padding-top: 1.25rem; }
    .source h2, .related h2 {
      font-size: 0.75rem;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--muted);
      margin: 0 0 0.65rem;
    }
    .source p { margin: 0; color: var(--muted); font-size: 0.9rem; }
    .source a { color: var(--ink); }
    .related ul { margin: 0; }
    .follow-up {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 16px;
      padding: 1rem 1.15rem;
    }
    .follow-up p { margin: 0; }
    .follow-up strong {
      display: block;
      font-size: 0.75rem;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--muted);
      margin-bottom: 0.35rem;
    }
    .lesson-art { margin: 0 0 1.75rem; }
    .lesson-art img {
      display: block;
      width: 100%;
      height: auto;
      border-radius: 16px;
      border: 1px solid var(--line);
      background: var(--art-bg);
    }
    .lesson-art .lesson-art-dark { display: none; }
    :root:not([data-theme="light"]) .lesson-art .lesson-art-light { display: none; }
    :root:not([data-theme="light"]) .lesson-art .lesson-art-dark { display: block; }
    .lesson-art figcaption {
      margin-top: 0.6rem;
      color: var(--muted);
      font-size: 0.85rem;
      line-height: 1.45;
    }
    @media (max-width: 520px) {
      .wrap { padding: 2rem 1.15rem 3rem; }
      h1 { font-size: 1.95rem; }
      .sub { font-size: 1.03rem; margin-bottom: 1.5rem; }
      h2 { font-size: 1.25rem; margin-top: 1.9rem; }
    }
    @media print {
      :root, :root[data-theme="light"] {
        color-scheme: light;
        --bg: #ffffff;
        --ink: #111113;
        --muted: #4a4a4f;
        --line: #d8d8dc;
        --surface: #f5f5f7;
        --accent-soft: #f0f0f2;
        --code-bg: #f5f5f7;
        --art-bg: #f6efe3;
      }
      html { font-size: 11pt; background: #fff; }
      body { background: #fff; }
      .wrap { max-width: none; margin: 0; padding: 0; }
      a { color: var(--ink); text-decoration: underline; }
      pre, table, .callout, .follow-up, .lesson-art { break-inside: avoid; }
      .lesson-art .lesson-art-light { display: block !important; }
      .lesson-art .lesson-art-dark { display: none !important; }
      h1, h2 { break-after: avoid; }
      @page { margin: 18mm 16mm; }
    }
`;

export interface LessonSectionBody {
  paragraphs: string[];
  code?: { language: string; source: string } | null;
  questions?: string[];
}

function stripCodeFence(source: string): string {
  const trimmed = source.trim();
  const fenced = trimmed.match(/^```[^\n]*\n([\s\S]*?)\n```$/);
  return (fenced?.[1] ?? trimmed).replace(/\s+$/, '');
}

function renderParagraphHtml(text: string): string {
  const escaped = escapeHtml(text.trim());
  return `<p>${escaped.replace(/`([^`\n]+)`/g, '<code>$1</code>')}</p>`;
}

/** Converts a drafted lesson section (plain prose, optional code, optional questions) into safe body HTML. */
export function renderLessonSectionBody(section: LessonSectionBody): string {
  const parts: string[] = [];
  for (const paragraph of section.paragraphs) {
    if (paragraph.trim()) parts.push(renderParagraphHtml(paragraph));
  }
  if (section.code?.source.trim()) {
    const source = stripCodeFence(section.code.source);
    parts.push(`<pre><code>${escapeHtml(source)}</code></pre>`);
  }
  const questions = (section.questions ?? []).filter((question) => question.trim().length > 0);
  if (questions.length > 0) {
    parts.push(`<ol>${questions.map((question) => `<li>${escapeHtml(question.trim())}</li>`).join('')}</ol>`);
  }
  return parts.join('\n      ');
}

export function renderLessonHtml(numberPadded: string, content: GeneratedLessonContent): string {
  const safeUrl = (value: string | null | undefined): string | null => {
    if (!value) return null;
    const trimmed = value.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^\.{0,2}\/?[A-Za-z0-9_][A-Za-z0-9_./-]*$/.test(trimmed) && !trimmed.includes('..')) {
      return trimmed;
    }
    return null;
  };
  const sections = content.sections
    .map(
      (section) =>
        `    <section>\n      <h2>${escapeHtml(section.heading)}</h2>\n      ${sanitizeHtmlFragment(section.bodyHtml)}\n    </section>`,
    )
    .join('\n');
  const callout = content.callout
    ? `    <div class="callout">\n      <p>${escapeHtml(content.callout)}</p>\n    </div>`
    : '';
  const illustration = content.illustration
    ? `    ${renderLessonIllustrationFigure(content.illustration, '    ')}`
    : '';
  const related =
    content.relatedLinks.length > 0
      ? `    <section class="related">\n      <h2>Related</h2>\n      <ul>\n${content.relatedLinks
          .map((link) => {
            const href = safeUrl(link.href) ?? '#';
            return `        <li><a href="${escapeHtml(href)}">${escapeHtml(link.label)}</a></li>`;
          })
          .join('\n')}\n      </ul>\n    </section>`
      : '';
  const sourceUrl = safeUrl(content.primarySource.url);
  const sourceLink = sourceUrl
    ? `<a href="${escapeHtml(sourceUrl)}">${escapeHtml(content.primarySource.title)}</a>`
    : escapeHtml(content.primarySource.title);
  const source = `    <section class="source">\n      <h2>Primary source</h2>\n      <p>${sourceLink} \u2014 ${escapeHtml(content.primarySource.note)}</p>\n    </section>`;
  const followUp = `    <section class="follow-up">\n      <p><strong>Follow-up question:</strong> ${escapeHtml(content.followUpPrompt)}</p>\n    </section>`;
  return `<!DOCTYPE html>
<html lang="en" data-beez-lesson="1">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Lesson ${escapeHtml(numberPadded)} \u00b7 ${escapeHtml(content.title)}</title>
  <style>${LESSON_CSS}  </style>
</head>
<body>
  <div class="wrap">
    <p class="kicker">${escapeHtml(content.kicker)}</p>
    <h1>${escapeHtml(content.title)}</h1>
    <p class="sub">${escapeHtml(content.subtitle)}</p>
${callout}
${illustration}
${sections}
${related}
${source}
${followUp}
  </div>
</body>
</html>
`;
}
