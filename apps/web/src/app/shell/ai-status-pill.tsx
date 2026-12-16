import { Link } from 'react-router-dom';
import { CheckCircle2, TriangleAlert } from 'lucide-react';
import { copy } from '../../shared/copy/copy';
import { Skeleton } from '../../shared/ui/skeleton';
import { useAiStatus } from '../../features/ai/hooks/useAiStatus';

export function AiStatusPill() {
  const aiQuery = useAiStatus();

  if (aiQuery.isPending) {
    return (
      <span className="inline-flex items-center rounded-full border border-transparent bg-fill px-2.5 py-1.5">
        <Skeleton className="h-3 w-16" />
      </span>
    );
  }

  const offline = aiQuery.isError || aiQuery.data?.available === false;

  if (offline) {
    return (
      <Link
        to="/settings"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-transparent bg-warning-soft px-3 py-1.5 type-label font-semibold text-warning transition-colors hover:opacity-85"
      >
        <TriangleAlert size={15} strokeWidth={2} aria-hidden="true" />
        {copy('shell.ai.offline')}
      </Link>
    );
  }

  return (
    <Link
      to="/settings"
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-transparent bg-success-soft px-3 py-1.5 type-label font-semibold text-success transition-colors hover:opacity-85"
    >
      <CheckCircle2 size={15} strokeWidth={2} aria-hidden="true" />
      {copy('shell.ai.ready')}
    </Link>
  );
}
