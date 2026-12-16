import { Maximize2, Minimize2 } from 'lucide-react';
import { cn } from 'cn';
import { ARIA } from '../copy/copy';
import { useFullscreen } from '../hooks/useFullscreen';
import { IconButton } from './icon-button';

export function FullscreenToggle({ className }: { className?: string }) {
  const { isFullscreen, supported, toggleFullscreen } = useFullscreen();
  if (!supported) return null;

  const label = isFullscreen ? ARIA.fullscreenExit : ARIA.fullscreenEnter;
  return (
    <IconButton
      label={label}
      onClick={toggleFullscreen}
      className={cn('bg-fill text-muted hover:bg-fill-hover hover:text-ink', className)}
    >
      {isFullscreen ? (
        <Minimize2 size={16} strokeWidth={2} aria-hidden="true" />
      ) : (
        <Maximize2 size={16} strokeWidth={2} aria-hidden="true" />
      )}
    </IconButton>
  );
}
