import { Monitor, Moon, Sun } from 'lucide-react';
import { cn } from 'cn';
import { ARIA, LABEL } from '../copy/copy';
import { useTheme } from '../hooks/useTheme';
import { IconButton } from './icon-button';

export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setPreference } = useTheme();
  const next = resolvedTheme === 'dark' ? 'light' : 'dark';
  const label = next === 'dark' ? ARIA.themeToDark : ARIA.themeToLight;

  return (
    <IconButton
      label={label}
      onClick={() => setPreference(next)}
      className={cn(
        'border border-line bg-raised text-muted hover:border-line-strong hover:bg-subtle hover:text-ink',
        className,
      )}
    >
      {resolvedTheme === 'dark' ? (
        <Sun size={16} strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <Moon size={16} strokeWidth={1.75} aria-hidden="true" />
      )}
    </IconButton>
  );
}

const THEME_OPTIONS: ReadonlyArray<{
  value: 'dark' | 'light' | 'system';
  label: string;
  icon: typeof Moon;
}> = [
  { value: 'dark', label: LABEL.themeDark, icon: Moon },
  { value: 'light', label: LABEL.themeLight, icon: Sun },
  { value: 'system', label: LABEL.themeSystem, icon: Monitor },
];

export function ThemeChooser() {
  const { preference, setPreference } = useTheme();

  return (
    <div role="group" aria-label={LABEL.appearanceHeading} className="segmented-control">
      {THEME_OPTIONS.map((option) => {
        const Icon = option.icon;
        const active = preference === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => setPreference(option.value)}
            className="segmented-tab"
          >
            <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
