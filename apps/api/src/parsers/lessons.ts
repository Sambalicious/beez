import { posix } from 'node:path';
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

function sanitizeAttributeUrls(html: string): string {
  return html.replace(
    /\b(href|src|xlink:href|action|formaction)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (match, name: string, dq: string | undefined, sq: string | undefined, uq: string | undefined) => {
      const raw = (dq ?? sq ?? uq ?? '').trim();
      // eslint-disable-next-line no-control-regex -- control characters are stripped from URLs on purpose
      const decoded = decodeUrlEntities(raw).replace(/[\u0000-\u0020\u007f]+/g, '').toLowerCase();
      if (
        decoded.startsWith('javascript:') ||
        decoded.startsWith('vbscript:') ||
        decoded.startsWith('data:text/html') ||
        decoded.startsWith('data:image/svg+xml')
      ) {
        return `${name}="#"`;
      }
      return match;
    },
  );
}

function stripDangerousMarkup(html: string): string {
  let out = html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '');
  out = out.replace(/<\/?script\b[^>]*>/gi, '');
  out = out.replace(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/gi, '');
  out = out.replace(/<base\b[^>]*>/gi, '');
  out = out.replace(/\s+on[a-zA-Z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/g, '');
  out = sanitizeAttributeUrls(out);
  return out;
}

export function sanitizeHtmlFragment(html: string): string {
  return stripDangerousMarkup(html);
}

export function sanitizeLessonHtml(rawHtml: string): string {
  let html = stripDangerousMarkup(rawHtml);
  html = html.replace(
    /<meta\b[^>]*http-equiv\s*=\s*["']?Content-Security-Policy["']?[^>]*>/gi,
    '',
  );
  const nonce = (globalThis.crypto?.randomUUID?.() ?? String(Math.random()))
    .replace(/-/g, '')
    .slice(0, 24);
  const csp = `default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'nonce-${nonce}'; connect-src 'none'; form-action 'none'; base-uri 'none';`;
  const metaTag = `<meta http-equiv="Content-Security-Policy" content="${csp}">`;
  if (/<\/head>/i.test(html)) {
    html = html.replace(/<\/head>/i, `  ${metaTag}\n</head>`);
  } else if (/<head\b[^>]*>/i.test(html)) {
    html = html.replace(/<head\b[^>]*>/i, (match) => `${match}\n  ${metaTag}`);
  } else {
    html = `${metaTag}\n${html}`;
  }

  const bridge = `<script nonce="${nonce}">(function(){function f(e){var t=e.target;while(t&&t.nodeType===1&&t.tagName!=="A"){t=t.parentNode;}if(!t||t.tagName!=="A"){return;}var h=t.getAttribute("href");if(!h){return;}e.preventDefault();window.parent.postMessage({type:"beez:navigate",href:h},"*");}document.addEventListener("click",f,true);window.addEventListener("message",function(e){var d=e.data;if(d&&d.type==="beez:print"){window.print();}});})();</script>`;
  if (/<\/body>/i.test(html)) {
    html = html.replace(/<\/body>/i, `${bridge}\n</body>`);
  } else {
    html = `${html}\n${bridge}`;
  }
  return html;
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
