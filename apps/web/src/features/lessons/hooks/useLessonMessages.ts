import { useEffect, type RefObject } from 'react';
import { resolveLessonLink } from '../domain/lesson-links';

interface LessonMessageHandlers {
  iframeRef: RefObject<HTMLIFrameElement | null>;
  onLesson: (lessonId: string) => void;
  onReference: (path: string) => void;
  onExternal: (url: string) => void;
  onBlocked: () => void;
  onSelection?: (text: string) => void;
  onScroll?: (y: number) => void;
}

type LessonFrameMessage =
  | { type: 'navigate'; href: string }
  | { type: 'selection'; text: string }
  | { type: 'scroll'; y: number };

function readFrameMessage(data: unknown): LessonFrameMessage | null {
  if (typeof data !== 'object' || data === null) return null;
  const record = data as Record<string, unknown>;
  if (record.type === 'beez:navigate' && typeof record.href === 'string') {
    return { type: 'navigate', href: record.href };
  }
  if (record.type === 'beez:selection' && typeof record.text === 'string') {
    const text = record.text.replace(/\s+/g, ' ').trim().slice(0, 1200);
    return text.length > 0 ? { type: 'selection', text } : null;
  }
  if (record.type === 'beez:scroll' && typeof record.y === 'number' && Number.isFinite(record.y)) {
    return { type: 'scroll', y: Math.max(0, Math.round(record.y)) };
  }
  return null;
}

/** Synchronizes with window message events posted by the sandboxed lesson iframe. */
export function useLessonMessages({
  iframeRef,
  onLesson,
  onReference,
  onExternal,
  onBlocked,
  onSelection,
  onScroll,
}: LessonMessageHandlers): void {
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const frameWindow = iframeRef.current?.contentWindow;
      if (!frameWindow || event.source !== frameWindow) return;
      const message = readFrameMessage(event.data);
      if (!message) return;
      if (message.type === 'selection') {
        onSelection?.(message.text);
        return;
      }
      if (message.type === 'scroll') {
        onScroll?.(message.y);
        return;
      }
      const target = resolveLessonLink(message.href);
      if (target.kind === 'lesson') onLesson(target.lessonId);
      else if (target.kind === 'reference') onReference(target.path);
      else if (target.kind === 'external') onExternal(target.url);
      else onBlocked();
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [iframeRef, onLesson, onReference, onExternal, onBlocked, onSelection, onScroll]);
}
