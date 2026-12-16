import { cn } from 'cn';

export function BrandMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      <path
        d="M20 3.25 34.75 11.75v16.5L20 36.75 5.25 28.25v-16.5L20 3.25Z"
        fill="var(--accent-soft)"
        stroke="var(--accent)"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M20 10.75 28.5 15.65v9.7L20 30.25l-8.5-4.9v-9.7l8.5-4.9Z"
        fill="var(--accent)"
        stroke="var(--accent)"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="20.5" r="2.6" fill="var(--accent-contrast)" />
    </svg>
  );
}
