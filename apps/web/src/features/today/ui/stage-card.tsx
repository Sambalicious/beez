import type { ReactNode } from 'react';
import { useId } from 'react';
import type { LucideIcon } from 'lucide-react';
import { StatusChip, type StatusTone } from '../../../shared/ui/status-chip';

interface StageCardProps {
  title: string;
  chip: { tone: StatusTone; icon: LucideIcon; label: string; strong?: boolean };
  children: ReactNode;
  description?: string;
}

export function StageCard({ title, chip, children, description }: StageCardProps) {
  const headingId = useId();
  return (
    <section className="card p-4 md:p-6" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id={headingId} className="type-h2 m-0 break-words">
            {title}
          </h2>
          {description ? <p className="type-body m-0 mt-1 break-words text-muted">{description}</p> : null}
        </div>
        <StatusChip tone={chip.tone} icon={chip.icon} label={chip.label} strong={chip.strong} />
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}
