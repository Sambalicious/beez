export interface UdemyLecture {
  title: string;
  summary: string | null;
}

export interface UdemySection {
  id: string;
  title: string;
  description: string | null;
  lectures: UdemyLecture[];
}

export interface UdemyCourseOutline {
  url: string;
  slug: string;
  title: string;
  headline: string | null;
  outcomes: string[];
  sections: UdemySection[];
}

export interface NormalizedUdemyCourseUrl {
  url: string;
  slug: string;
}

const MAX_COURSE_TITLE = 300;
const MAX_HEADLINE = 1000;
const MAX_OUTCOME = 300;
const MAX_SECTION_TITLE = 200;
const MAX_SECTION_DESCRIPTION = 1000;
const MAX_LECTURE_TITLE = 200;
const MAX_LECTURE_SUMMARY = 500;
const MAX_OUTCOMES = 12;
const MAX_SECTIONS = 120;
const MAX_LECTURES_PER_SECTION = 60;

export function normalizeUdemyCourseUrl(input: string): NormalizedUdemyCourseUrl | null {
  const value = input.trim();
  if (!value || value.length > 500) return null;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();
  if (host !== 'udemy.com' && host !== 'www.udemy.com') return null;
  if (parsed.username || parsed.password) return null;
  const match = parsed.pathname.match(/^\/course\/([A-Za-z0-9][A-Za-z0-9-]{0,159})(?:\/|$)/);
  const slug = match?.[1];
  if (!slug) return null;
  return { url: `https://www.udemy.com/course/${slug}/`, slug };
}

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.replace(/\s+/g, ' ').trim();
  if (!trimmed || trimmed === '$undefined') return null;
  return trimmed.length > maxLength ? trimmed.slice(0, maxLength).trimEnd() : trimmed;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCourseType(value: unknown): boolean {
  if (value === 'Course') return true;
  return Array.isArray(value) && value.includes('Course');
}

function extractJsonLdCourse(html: string): Record<string, unknown> | null {
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRe.exec(html)) !== null) {
    const attrs = match[1] ?? '';
    const body = match[2] ?? '';
    if (!/type\s*=\s*["']application\/ld\+json["']/i.test(attrs)) continue;
    try {
      const parsed: unknown = JSON.parse(body.trim());
      const graph = isRecord(parsed) && Array.isArray(parsed['@graph']) ? parsed['@graph'] : [parsed];
      const items = Array.isArray(graph) ? graph : [graph];
      for (const item of items) {
        if (isRecord(item) && isCourseType(item['@type'])) return item;
      }
    } catch {
      // Ignore malformed JSON-LD blocks and keep looking.
    }
  }
  return null;
}

function decodeNextFlightPayload(html: string): string {
  const chunks: string[] = [];
  const scriptRe = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRe.exec(html)) !== null) {
    const body = match[1] ?? '';
    if (!body.includes('self.__next_f.push')) continue;
    const pushRe = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")/g;
    let push: RegExpExecArray | null;
    while ((push = pushRe.exec(body)) !== null) {
      try {
        const decoded: unknown = JSON.parse(push[1] ?? '');
        if (typeof decoded === 'string') chunks.push(decoded);
      } catch {
        // Ignore malformed Next.js flight chunks.
      }
    }
  }
  return chunks.join('');
}

function findJsonArrayEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  let escaped = false;
  const limit = Math.min(text.length, start + 2_000_000);
  for (let index = start; index < limit; index += 1) {
    const char = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '[') depth += 1;
    else if (char === ']') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

function extractRscCurriculumSections(payload: string): Record<string, unknown>[] | null {
  const marker = '"curriculum":{"sections":';
  let searchFrom = 0;
  let best: Record<string, unknown>[] | null = null;
  for (;;) {
    const markerIndex = payload.indexOf(marker, searchFrom);
    if (markerIndex === -1) break;
    const start = markerIndex + marker.length;
    searchFrom = start;
    if (payload[start] !== '[') continue;
    const end = findJsonArrayEnd(payload, start);
    if (end === -1) continue;
    const raw = payload.slice(start, end + 1);
    for (const candidate of [raw, raw.replace(/"\$undefined"/g, 'null')]) {
      try {
        const parsed: unknown = JSON.parse(candidate);
        if (!Array.isArray(parsed)) continue;
        const sections = parsed.filter(isRecord);
        if (sections.length > 0 && (!best || sections.length > best.length)) best = sections;
        break;
      } catch {
        // Try the next candidate.
      }
    }
  }
  return best;
}

function sectionSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function uniqueSectionId(rawId: unknown, title: string, index: number, used: Set<string>): string {
  const base =
    (typeof rawId === 'string' && rawId.trim() ? rawId.trim() : null) ??
    `section-${index + 1}-${sectionSlug(title) || 'section'}`;
  let candidate = base;
  let suffix = 2;
  while (used.has(candidate)) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  used.add(candidate);
  return candidate;
}

function parseRscSections(rawSections: Record<string, unknown>[]): UdemySection[] {
  const sections: UdemySection[] = [];
  const usedIds = new Set<string>();
  for (const [index, rawSection] of rawSections.entries()) {
    if (sections.length >= MAX_SECTIONS) break;
    const title = cleanText(rawSection['title'], MAX_SECTION_TITLE);
    if (!title) continue;
    const id = uniqueSectionId(rawSection['id'], title, index, usedIds);
    const description = cleanText(rawSection['description'], MAX_SECTION_DESCRIPTION);
    const lectures: UdemyLecture[] = [];
    if (Array.isArray(rawSection['items'])) {
      for (const rawItem of rawSection['items']) {
        if (lectures.length >= MAX_LECTURES_PER_SECTION) break;
        if (!isRecord(rawItem)) continue;
        const lectureTitle = cleanText(rawItem['title'], MAX_LECTURE_TITLE);
        if (!lectureTitle) continue;
        const summary =
          cleanText(rawItem['aiSummary'], MAX_LECTURE_SUMMARY) ??
          cleanText(rawItem['description'], MAX_LECTURE_SUMMARY);
        lectures.push({ title: lectureTitle, summary });
      }
    }
    sections.push({ id, title, description, lectures });
  }
  return sections;
}

function parseJsonLdSections(course: Record<string, unknown>): UdemySection[] {
  const rawSections = course['syllabusSections'];
  if (!Array.isArray(rawSections)) return [];
  const sections: UdemySection[] = [];
  const usedIds = new Set<string>();
  for (const [index, rawSection] of rawSections.entries()) {
    if (sections.length >= MAX_SECTIONS) break;
    const title = isRecord(rawSection)
      ? cleanText(rawSection['name'], MAX_SECTION_TITLE)
      : cleanText(rawSection, MAX_SECTION_TITLE);
    if (!title) continue;
    sections.push({
      id: uniqueSectionId(null, title, index, usedIds),
      title,
      description: null,
      lectures: [],
    });
  }
  return sections;
}

function readOutcomes(course: Record<string, unknown>): string[] {
  const raw = course['teaches'];
  const values = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
  const outcomes: string[] = [];
  for (const item of values) {
    const text = cleanText(item, MAX_OUTCOME);
    if (text && !outcomes.includes(text)) outcomes.push(text);
    if (outcomes.length >= MAX_OUTCOMES) break;
  }
  return outcomes;
}

export function parseUdemyCoursePage(
  html: string,
  courseUrl: NormalizedUdemyCourseUrl,
): UdemyCourseOutline | null {
  const jsonLd = extractJsonLdCourse(html);
  const payload = decodeNextFlightPayload(html);
  const rawRscSections = payload ? extractRscCurriculumSections(payload) : null;
  const rscSections = rawRscSections ? parseRscSections(rawRscSections) : [];

  const heading = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
  const headingTitle = heading ? cleanText(heading.replace(/<[^>]+>/g, ' '), MAX_COURSE_TITLE) : null;
  const title = (jsonLd ? cleanText(jsonLd['name'], MAX_COURSE_TITLE) : null) ?? headingTitle;
  const sections = rscSections.length > 0 ? rscSections : jsonLd ? parseJsonLdSections(jsonLd) : [];
  if (!title || sections.length === 0) return null;

  return {
    url: courseUrl.url,
    slug: courseUrl.slug,
    title,
    headline: jsonLd ? cleanText(jsonLd['description'], MAX_HEADLINE) : null,
    outcomes: jsonLd ? readOutcomes(jsonLd) : [],
    sections,
  };
}
