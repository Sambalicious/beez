import { useId } from 'react';
import { cn } from 'cn';

export function BrandMark({ size = 36, className }: { size?: number; className?: string }) {
  const gradientId = `beez-honey-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <svg
      viewBox="0 0 40 40"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      <defs>
        <linearGradient id={gradientId} x1="6" y1="4" x2="35" y2="37" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--accent)" />
          <stop offset="0.58" stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--accent-2)" />
        </linearGradient>
      </defs>
      <path
        d="M20 2.75 35.25 11.5v17L20 37.25 4.75 28.5v-17L20 2.75Z"
        fill="color-mix(in srgb, var(--accent) 8%, var(--surface-raised))"
        stroke={`url(#${gradientId})`}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M20 10.4 29 15.6v10.2l-9 5.2-9-5.2V15.6l9-5.2Z"
        fill="color-mix(in srgb, var(--accent) 18%, transparent)"
        stroke={`url(#${gradientId})`}
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="21" r="2.7" fill="var(--accent)" />
      <circle cx="20" cy="21" r="5.2" stroke="var(--accent)" strokeOpacity="0.32" strokeWidth="1" />
      <path d="M20 4.4v5.1" stroke="var(--accent)" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
