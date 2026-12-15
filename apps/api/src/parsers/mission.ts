import type { MissionFields } from '@beez/contracts';

export function renderMission(name: string, fields: MissionFields): string {
  const list = (items: string[]) =>
    items.length > 0 ? `${items.map((item) => `- ${item}`).join('\n')}\n` : '\n';
  return [
    `# Mission: ${name}`,
    '',
    '## Why',
    fields.why,
    '',
    '## Success looks like',
    list(fields.successCriteria),
    '## Constraints',
    list(fields.constraints),
    '## Out of scope',
    list(fields.outOfScope),
  ].join('\n');
}

export function parseMission(content: string): { title: string | null; fields: Partial<MissionFields> } {
  const titleMatch = content.match(/^#\s+(.+)$/m);
  const title = titleMatch?.[1]?.trim() ?? null;
  const sections: Record<string, string[]> = {};
  let current: string | null = null;
  for (const line of content.split('\n')) {
    const heading = line.match(/^##\s+(.+?)\s*$/);
    if (heading) {
      current = (heading[1] ?? '').toLowerCase();
      sections[current] = [];
      continue;
    }
    if (current) sections[current]?.push(line);
  }
  const sectionText = (prefix: string): string[] => {
    const key = Object.keys(sections).find((name) => name.startsWith(prefix));
    if (!key) return [];
    return (sections[key] ?? [])
      .map((line) => line.replace(/^-+\s?/, '').trim())
      .filter((line) => line.length > 0);
  };
  const whyKey = Object.keys(sections).find((name) => name.startsWith('why'));
  const why = whyKey
    ? (sections[whyKey] ?? [])
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
        .join(' ')
    : '';
  return {
    title,
    fields: {
      why,
      successCriteria: sectionText('success'),
      constraints: sectionText('constraint'),
      outOfScope: sectionText('out of scope'),
    },
  };
}
