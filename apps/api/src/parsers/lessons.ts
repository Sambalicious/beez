import { posix } from 'node:path';
import {
  html as parse5Html,
  parse,
  parseFragment,
  serialize,
  type DefaultTreeAdapterTypes,
} from 'parse5';
import type { LessonPrimarySource, LessonRelatedLink } from '@beez/contracts';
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

const BRIDGE_SCRIPT =
  '(function(){function f(e){var t=e.target;while(t&&t.nodeType===1&&t.tagName!=="A"){t=t.parentNode;}if(!t||t.tagName!=="A"){return;}var h=t.getAttribute("href");if(!h){return;}e.preventDefault();window.parent.postMessage({type:"beez:navigate",href:h},"*");}document.addEventListener("click",f,true);window.addEventListener("message",function(e){var d=e.data;if(d&&d.type==="beez:print"){window.print();}});})();';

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

function generateNonce(): string {
  return (globalThis.crypto?.randomUUID?.() ?? String(Math.random()))
    .replace(/-/g, '')
    .slice(0, 24);
}

export function sanitizeHtmlFragment(html: string): string {
  const fragment = parseFragment(html);
  sanitizeChildNodes(fragment);
  return serialize(fragment);
}

export function sanitizeLessonHtml(rawHtml: string): string {
  const doc = parse(rawHtml);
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

  const nonce = generateNonce();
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
  attachChild(body, script);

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

export interface GeneratedLessonContent {
  slug: string;
  title: string;
  subtitle: string;
  kicker: string;
  sections: Array<{ heading: string; bodyHtml: string }>;
  callout?: string | null;
  relatedLinks: Array<{ label: string; href: string }>;
  primarySource: { title: string; url?: string | null; note: string };
  followUpPrompt: string;
}

const LESSON_CSS = `
    :root {
      --ink: #1a1a18;
      --muted: #6b6b66;
      --line: #e3e0d8;
      --bg: #fdfcf9;
      --accent: #7a5c2e;
      --accent-soft: #f3eee2;
    }
    * { box-sizing: border-box; }
    html { font-size: 18px; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: Georgia, "Iowan Old Style", "Palatino Linotype", serif;
      line-height: 1.55;
      -webkit-font-smoothing: antialiased;
    }
    .wrap { max-width: 740px; margin: 0 auto; padding: 4rem 1.5rem 6rem; }
    .kicker {
      font-family: -apple-system, Helvetica, Arial, sans-serif;
      font-size: 0.72rem;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      color: var(--muted);
      margin: 0 0 0.6rem;
    }
    h1 { font-size: 2rem; line-height: 1.12; margin: 0 0 0.5rem; font-weight: 600; }
    .sub { color: var(--muted); font-size: 1rem; margin: 0 0 2rem; }
    h2 {
      font-size: 1.2rem;
      margin: 2.2rem 0 0.6rem;
      font-weight: 600;
      border-bottom: 1px solid var(--line);
      padding-bottom: 0.25rem;
    }
    p { margin: 0.75rem 0; }
    a { color: var(--accent); }
    code {
      font-family: "SF Mono", Menlo, Consolas, monospace;
      font-size: 0.86em;
      background: var(--accent-soft);
      padding: 0.1em 0.3em;
      border-radius: 3px;
    }
    pre {
      background: #f5f2ea;
      border: 1px solid var(--line);
      border-radius: 5px;
      padding: 0.9rem 1rem;
      overflow-x: auto;
      font-size: 0.82rem;
      line-height: 1.45;
    }
    pre code { background: transparent; padding: 0; }
    table { width: 100%; border-collapse: collapse; margin: 1rem 0; font-size: 0.9rem; }
    th, td { border: 1px solid var(--line); padding: 0.5rem 0.6rem; text-align: left; vertical-align: top; }
    th { background: var(--accent-soft); }
    .callout {
      background: var(--accent-soft);
      border-left: 3px solid var(--accent);
      padding: 0.8rem 1rem;
      margin: 1.2rem 0;
    }
    .source, .related, .follow-up {
      border-top: 1px solid var(--line);
      margin-top: 2rem;
      padding-top: 0.8rem;
      font-size: 0.92rem;
    }
    .follow-up {
      background: var(--accent-soft);
      border: 1px solid var(--line);
      border-radius: 5px;
      padding: 0.9rem 1rem;
    }
    @media print {
      :root { --bg: #fff; }
      html { font-size: 11pt; }
      body { background: #fff; }
      .wrap { max-width: none; margin: 0; padding: 0; }
      a { color: var(--ink); text-decoration: underline; }
      pre, table, .callout, .follow-up { break-inside: avoid; }
      h2 { break-after: avoid; }
      @page { margin: 18mm 16mm; }
    }
`;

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
<html lang="en">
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
${sections}
${related}
${source}
${followUp}
  </div>
</body>
</html>
`;
}
