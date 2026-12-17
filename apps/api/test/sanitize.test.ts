import { describe, expect, it } from 'vitest';
import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import { sanitizeHtmlFragment, sanitizeLessonHtml } from '../src/parsers/lessons';

function collectElements(
  node: DefaultTreeAdapterTypes.Node,
  tagName: string,
): DefaultTreeAdapterTypes.Element[] {
  const found: DefaultTreeAdapterTypes.Element[] = [];
  const walk = (current: DefaultTreeAdapterTypes.Node) => {
    if (!('childNodes' in current)) return;
    for (const child of current.childNodes) {
      if ('tagName' in child && child.tagName.toLowerCase() === tagName) found.push(child);
      walk(child);
    }
  };
  walk(node);
  return found;
}

const ATTACKER_PAYLOAD =
  '<!-- </head> --><img/onerror="window.parent.postMessage({type:\'beez:navigate\',href:\'https://evil.example\'},\'*\')" src=x><script>alert(1)</script><svg onload=alert(1)></svg><iframe src="https://evil.example"></iframe><a href="javascript:alert(1)">x</a>';

describe('lesson HTML sanitizer (SEC-002)', () => {
  it('defeats comment CSP breakouts, slash-delimited handlers, scripts, svg, iframes and javascript URLs', () => {
    const output = sanitizeLessonHtml(ATTACKER_PAYLOAD);

    expect(output).not.toContain('evil.example');
    expect(output).not.toContain('alert(1)');
    expect(output).not.toContain('<!--');
    expect(output).not.toMatch(/\son[a-z]+\s*=/i);
    expect(output).not.toMatch(/javascript:/i);
    expect(output).not.toMatch(/<iframe\b/i);
    expect(output).not.toMatch(/<svg\b/i);
    expect(output).not.toContain('window.parent.postMessage({type:\'beez:navigate\'');

    const scripts = output.match(/<script\b[^>]*>/gi) ?? [];
    expect(scripts).toHaveLength(1);
    const cspMatches = output.match(/Content-Security-Policy/g) ?? [];
    expect(cspMatches).toHaveLength(1);
    const cspMatch = output.match(
      /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/,
    );
    expect(cspMatch).not.toBeNull();
    const csp = cspMatch?.[1] ?? '';
    expect(csp).toContain("default-src 'none'");
    const nonceMatch = csp.match(/script-src 'nonce-([a-zA-Z0-9]+)'/);
    expect(nonceMatch).not.toBeNull();
    const nonce = nonceMatch?.[1] ?? '';
    expect(nonce.length).toBeGreaterThanOrEqual(16);
    expect(scripts[0]).toBe(`<script nonce="${nonce}">`);

    const parsed = parse(output);
    const metas = collectElements(parsed, 'meta');
    expect(metas).toHaveLength(1);
    const meta = metas[0];
    expect(meta?.attrs).toEqual(
      expect.arrayContaining([
        { name: 'http-equiv', value: 'Content-Security-Policy' },
        { name: 'content', value: csp },
      ]),
    );
    const head = collectElements(parsed, 'head')[0];
    expect(
      head?.childNodes.some(
        (child) =>
          'tagName' in child &&
          child.tagName.toLowerCase() === 'meta' &&
          child.attrs.some((attr) => attr.name === 'http-equiv'),
      ),
    ).toBe(true);
  });

  it('strips dangerous attributes, URL schemes and style payloads while keeping safe content', () => {
    const input = `<!doctype html><html><head>
      <style>@import url("https://evil.example/remote.css"); body { color: red; }</style>
    </head><body>
      <p style="color: blue; background: url(javascript:alert(1))">unsafe style</p>
      <p style="color: green">safe style</p>
      <img src="data:image/svg+xml;base64,abc" alt="bad data">
      <img src="data:image/png;base64,AAAA" alt="good data">
      <img src="pics/diagram.png" alt="relative">
      <img src="https://evil.example/tracker.png" alt="remote">
      <a href="vbscript:msgbox(1)">vb</a>
      <a href="data:text/html,<script>alert(1)</script>">html data</a>
      <form action="/submit"><input value="x"></form>
      <object data="x"></object>
      <embed src="x">
      <base href="https://evil.example/">
      <video poster="javascript:alert(1)"><source src="x"></video>
    </body></html>`;

    const output = sanitizeLessonHtml(input);

    expect(output).not.toMatch(/@import/i);
    expect(output).not.toMatch(/javascript:/i);
    expect(output).not.toMatch(/vbscript:/i);
    expect(output).not.toContain('data:text/html');
    expect(output).not.toContain('data:image/svg+xml');
    expect(output).not.toMatch(/url\(/i);
    expect(output).not.toMatch(/<(form|input|object|embed|base|video|source)\b/i);
    expect(output).not.toContain('https://evil.example');
    expect(output).toContain('body { color: red; }');
    expect(output).toContain('style="color: green"');
    expect(output).not.toContain('style="color: blue');
    expect(output).toContain('src="data:image/png;base64,AAAA"');
    expect(output).toContain('src="pics/diagram.png"');
    expect(output).not.toContain('src="https://evil.example/tracker.png"');
    expect(output).not.toContain('src="data:image/svg+xml');
  });

  it('keeps generated lesson illustration figures with PNG data URIs and drops unsafe images', () => {
    const output = sanitizeLessonHtml(
      '<!DOCTYPE html><html><head><style>body { color: #222; }</style></head><body><div class="wrap"><figure class="lesson-art"><img src="data:image/png;base64,AAAA" alt="Order flow" width="1200" height="720"><figcaption>Flow caption.</figcaption></figure><img src="data:image/svg+xml;base64,BBBB" alt="bad"></div></body></html>',
    );
    expect(output).toContain('class="lesson-art"');
    expect(output).toContain('src="data:image/png;base64,AAAA"');
    expect(output).toContain('alt="Order flow"');
    expect(output).toContain('<figcaption>Flow caption.</figcaption>');
    expect(output).toContain("img-src data:");
    expect(output).not.toContain('data:image/svg+xml');
  });

  it('injects CSP and bridge into a fragment without an explicit head or body', () => {
    const output = sanitizeLessonHtml('<p>Hello lesson</p>');
    expect(output).toContain('<p>Hello lesson</p>');
    expect(output.match(/Content-Security-Policy/g) ?? []).toHaveLength(1);
    const scripts = output.match(/<script\b[^>]*>/gi) ?? [];
    expect(scripts).toHaveLength(1);
    expect(scripts[0]).toMatch(/<script nonce="[a-zA-Z0-9]{16,}">/);
  });

  it('restyles legacy Beez-generated lessons in memory and marks them for app theme sync', () => {
    const legacy = `<!DOCTYPE html><html lang="en"><head><title>Lesson 0003 \u00b7 Legacy</title><style>
      :root { --ink: #1a1a18; --accent: #7a5c2e; }
      .follow-up { background: #f3eee2; }
    </style></head><body><div class="wrap">
      <h1>Legacy lesson</h1>
      <section><h2>Concept</h2><p>Keep this body.</p></section>
      <section class="follow-up"><p><strong>Follow-up question:</strong> Why does this work?</p></section>
    </div></body></html>`;

    const output = sanitizeLessonHtml(legacy);

    expect(output).toContain('<html lang="en" data-beez-lesson="1">');
    expect(output).toContain('--bg: #1c1c1e');
    expect(output).toContain(':root[data-theme="light"]');
    expect(output).toContain('beez:theme');
    expect(output).toContain('--art-bg: #19191b');
    expect(output).toContain('.lesson-art .lesson-art-dark { display: none; }');
    expect(output).not.toContain('#7a5c2e');
    expect(output).toContain('Legacy lesson');
    expect(output).toContain('Keep this body.');
    expect(output).toContain('Why does this work?');
    expect(output).toContain('beez:selection');
    expect(output).toContain('beez:scrollTo');
  });

  it('keeps the same bridge nonce for unchanged lesson content and changes it for different content', () => {
    const first = sanitizeLessonHtml('<p>Stable lesson body.</p>');
    const second = sanitizeLessonHtml('<p>Stable lesson body.</p>');
    const other = sanitizeLessonHtml('<p>Different lesson body.</p>');

    expect(first).toBe(second);
    expect(other).not.toBe(first);
    expect(first).toMatch(/script-src 'nonce-[a-f0-9]{32}'/);
    expect(first).toContain('<script nonce="');
  });

  it('leaves imported lesson templates untouched and unmarked', () => {
    const output = sanitizeLessonHtml(
      '<!DOCTYPE html><html><head><style>body { background: #fdfcf9; }</style></head><body><h1>Imported</h1></body></html>',
    );
    expect(output).not.toContain('data-beez-lesson');
    expect(output).toContain('body { background: #fdfcf9; }');
  });

  it('sanitizes generated lesson fragments with the parser rules', () => {
    const output = sanitizeHtmlFragment(
      '<p>Keep <code>on</code></p><img/onerror="alert(1)" src="javascript:alert(1)"><script>alert(2)</script>',
    );
    expect(output).toContain('<p>Keep <code>on</code></p>');
    expect(output).not.toMatch(/onerror/i);
    expect(output).not.toContain('javascript:');
    expect(output).not.toContain('<script');
  });
});
