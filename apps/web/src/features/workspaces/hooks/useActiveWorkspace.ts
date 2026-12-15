import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'beez.activeWorkspaceId';
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function readActiveWorkspaceId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setActiveWorkspaceId(id: string | null): void {
  try {
    if (id === null) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Storage can be unavailable in locked-down windows; in-memory listeners still update.
  }
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

export function useActiveWorkspaceId(): string | null {
  return useSyncExternalStore(subscribe, readActiveWorkspaceId, () => null);
}
