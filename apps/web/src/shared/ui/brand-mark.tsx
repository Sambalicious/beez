import { useId } from 'react';
import { cn } from 'cn';

export function BrandMark({ size = 36, className }: { size?: number; className?: string }) {
  const maskId = `beez-b-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <svg
      viewBox="0 0 40 40"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0 text-ink', className)}
    >
      <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="40" height="40">
        <rect x="2" y="2" width="36" height="36" rx="10" fill="white" />
        <path
          d="M14 11.5v17M14 11.5h7.5a4.5 4.5 0 0 1 0 9H14M14 20.5h8a4.5 4.5 0 0 1 0 9H14"
          fill="none"
          stroke="black"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </mask>
      <rect x="2" y="2" width="36" height="36" rx="10" fill="currentColor" mask={`url(#${maskId})`} />
    </svg>
  );
}
