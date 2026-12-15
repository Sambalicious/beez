export type LessonLinkTarget =
  | { kind: 'lesson'; lessonId: string }
  | { kind: 'reference'; path: string }
  | { kind: 'external'; url: string }
  | { kind: 'blocked' };

const LESSON_FILE = /^(\d{4})(?:-[A-Za-z0-9._-]+)?\.html$/i;
const SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

function isSafeRelative(rest: string): boolean {
  if (rest.length === 0) return false;
  if (rest.startsWith('/') || rest.includes('\\')) return false;
  return rest.split('/').every((segment) => segment.length > 0 && segment !== '.' && segment !== '..');
}

/** Resolves a href posted from the sandboxed lesson iframe to an in-app target or a block decision. */
export function resolveLessonLink(href: string): LessonLinkTarget {
  const raw = href.trim();
  if (!raw) return { kind: 'blocked' };

  if (/^https:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'https:') return { kind: 'external', url: raw };
    } catch {
      return { kind: 'blocked' };
    }
    return { kind: 'blocked' };
  }
  if (raw.startsWith('//') || SCHEME.test(raw)) return { kind: 'blocked' };

  const withoutFragment = raw.split(/[?#]/)[0] ?? '';
  let normalized = withoutFragment;
  if (normalized.startsWith('./')) normalized = normalized.slice(2);

  const lessonMatch = LESSON_FILE.exec(normalized);
  if (lessonMatch?.[1]) return { kind: 'lesson', lessonId: lessonMatch[1] };

  if (normalized === 'GLOSSARY.md') return { kind: 'reference', path: 'GLOSSARY.md' };

  if (normalized.startsWith('../reference/')) {
    const rest = normalized.slice('../reference/'.length);
    return isSafeRelative(rest) ? { kind: 'reference', path: `reference/${rest}` } : { kind: 'blocked' };
  }
  if (normalized.startsWith('reference/')) {
    const rest = normalized.slice('reference/'.length);
    return isSafeRelative(rest) ? { kind: 'reference', path: normalized } : { kind: 'blocked' };
  }

  return { kind: 'blocked' };
}

export function encodeReferencePath(path: string): string {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}
