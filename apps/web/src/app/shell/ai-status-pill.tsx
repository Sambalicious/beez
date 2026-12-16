import { Link } from 'react-router-dom';
import { CheckCircle2, TriangleAlert } from 'lucide-react';
import { copy } from '../../shared/copy/copy';
import { Skeleton } from '../../shared/ui/skeleton';
import { useAiStatus } from '../../features/ai/hooks/useAiStatus';

export function AiStatusPill() {
  const aiQuery = useAiStatus();

  if (aiQuery.isPending) {
    return (
      <span className="inline-flex items-center rounded-[var(--radius-pill)] border border-line bg-raised px-2.5 py-1.5">
        <Skeleton className="h-3 w-16" />
      </span>
    );
  }

  const offline = aiQuery.isError || aiQuery.data?.available === false;

  if (offline) {
    return (
      <Link
        to="/settings"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-pill)] border border-warning/25 bg-warning-soft px-3 py-1.5 type-label font-semibold text-warning transition-colors hover:border-warning/50"
      >
        <TriangleAlert size={15} strokeWidth={1.75} aria-hidden="true" />
        {copy('shell.ai.offline')}
      </Link>
    );
  }

  return (
    <Link
      to="/settings"
      className="inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-pill)] border border-success/20 bg-success-soft px-3 py-1.5 type-label font-semibold text-success transition-colors hover:border-success/45"
    >
      <CheckCircle2 size={15} strokeWidth={1.75} aria-hidden="true" />
      {copy('shell.ai.ready')}
    </Link>
  );
}
