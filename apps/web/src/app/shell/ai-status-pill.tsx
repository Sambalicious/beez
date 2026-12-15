import { Link } from 'react-router-dom';
import { CheckCircle2, TriangleAlert } from 'lucide-react';
import { copy } from '../../shared/copy/copy';
import { Skeleton } from '../../shared/ui/skeleton';
import { useAiStatus } from '../../features/ai/hooks/useAiStatus';

export function AiStatusPill() {
  const aiQuery = useAiStatus();

  if (aiQuery.isPending) {
    return (
      <span className="inline-flex items-center rounded-sm bg-raised px-2 py-1">
        <Skeleton className="h-3 w-16" />
      </span>
    );
  }

  const offline = aiQuery.isError || aiQuery.data?.available === false;

  if (offline) {
    return (
      <Link
        to="/settings"
        className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-warning-soft px-2 py-1 type-label font-medium text-warning"
      >
        <TriangleAlert size={16} strokeWidth={1.75} aria-hidden="true" />
        {copy('shell.ai.offline')}
      </Link>
    );
  }

  return (
    <Link
      to="/settings"
      className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-success-soft px-2 py-1 type-label font-medium text-success"
    >
      <CheckCircle2 size={16} strokeWidth={1.75} aria-hidden="true" />
      {copy('shell.ai.ready')}
    </Link>
  );
}
