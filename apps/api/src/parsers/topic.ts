const TOPIC_RULES: Array<{ pattern: RegExp; topic: string }> = [
  { pattern: /linux|shell|chmod|bash|ssh|curl|wget|pipe|find|df|free/i, topic: 'Linux & Shell' },
  { pattern: /docker|container|image|dockerfile|compose|registry/i, topic: 'Containers & Docker' },
  { pattern: /terraform|hcl|tfstate|iac/i, topic: 'Terraform & IaC' },
  { pattern: /ansible|playbook|inventory|bastion/i, topic: 'Ansible' },
  { pattern: /ec2|\baws\b|ami|ebs|iam|ssm|runinstances|hypervisor|\bvm\b/i, topic: 'AWS & Virtualization' },
  { pattern: /git|ci\/cd|jenkins|runner|pipeline|delivery|deployment/i, topic: 'Git & CI/CD' },
];

export function classifyTopic(text: string): string {
  for (const rule of TOPIC_RULES) {
    if (rule.pattern.test(text)) return rule.topic;
  }
  const words = text
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 0)
    .slice(0, 3);
  return words.length > 0 ? words.join(' ') : 'General';
}

export interface TopicOverrides {
  recordTopics?: Record<string, string>;
  lessonTopics?: Record<string, string>;
}

export function lookupOverride(
  overrides: TopicOverrides | null,
  kind: 'record' | 'lesson',
  keys: string[],
): string | null {
  const map = kind === 'record' ? overrides?.recordTopics : overrides?.lessonTopics;
  if (!map) return null;
  for (const key of keys) {
    const value = map[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

export function humanizeSlug(slug: string): string {
  const cleaned = slug.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Untitled';
  const lower = cleaned.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function slugify(value: string, maxLength = 60): string {
  const slug = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
  return slug;
}
