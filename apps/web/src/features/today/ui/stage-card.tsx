import { useId, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { StatusChip, type StatusTone } from '../../../shared/ui/status-chip';

interface StageCardProps {
  step: string;
  title: string;
  chip: { tone: StatusTone; icon: LucideIcon; label: string; strong?: boolean };
  children: ReactNode;
  description?: string;
}

export function StageCard({ step, title, chip, children, description }: StageCardProps) {
  const headingId = useId();
  const Icon = chip.icon;
  const active = chip.tone === 'info' || chip.tone === 'warning';

  return (
    <section
      className="card stage-card p-5 pl-6 md:p-6 md:pl-7"
      data-tone={chip.tone}
      data-active={active ? 'true' : 'false'}
      aria-labelledby={headingId}
    >
      <span
        className="stage-watermark pointer-events-none absolute -top-1 right-5 hidden text-[88px] sm:block"
        aria-hidden="true"
      >
        {step}
      </span>
      <div className="relative flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3.5">
            <span className="icon-tile" data-tone={chip.tone === 'neutral' ? undefined : chip.tone}>
              <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 id={headingId} className="type-h1 m-0 break-words text-[23px]">
                {title}
              </h2>
              {description ? <p className="type-body m-0 mt-1.5 max-w-[560px] break-words text-muted">{description}</p> : null}
            </div>
          </div>
          <StatusChip tone={chip.tone} icon={chip.icon} label={chip.label} strong={chip.strong} className="relative z-10" />
        </div>
        <div className="relative">{children}</div>
      </div>
    </section>
  );
}
