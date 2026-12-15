import { useEffect, type RefObject } from 'react';
import { resolveLessonLink } from '../domain/lesson-links';

interface LessonMessageHandlers {
  iframeRef: RefObject<HTMLIFrameElement | null>;
  onLesson: (lessonId: string) => void;
  onReference: (path: string) => void;
  onExternal: (url: string) => void;
  onBlocked: () => void;
}

function readNavigateHref(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null;
  const record = data as Record<string, unknown>;
  if (record.type !== 'beez:navigate' || typeof record.href !== 'string') return null;
  return record.href;
}

/** Synchronizes with window message events posted by the sandboxed lesson iframe. */
export function useLessonMessages({
  iframeRef,
  onLesson,
  onReference,
  onExternal,
  onBlocked,
}: LessonMessageHandlers): void {
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const frameWindow = iframeRef.current?.contentWindow;
      if (!frameWindow || event.source !== frameWindow) return;
      const href = readNavigateHref(event.data);
      if (href === null) return;
      const target = resolveLessonLink(href);
      if (target.kind === 'lesson') onLesson(target.lessonId);
      else if (target.kind === 'reference') onReference(target.path);
      else if (target.kind === 'external') onExternal(target.url);
      else onBlocked();
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [iframeRef, onLesson, onReference, onExternal, onBlocked]);
}
