import { useEffect } from 'react';

/** Moves focus to the main h1 whenever the route key changes. */
export function useFocusMainHeadingOnRouteChange(routeKey: string): void {
  useEffect(() => {
    const heading = document.querySelector<HTMLElement>('main h1');
    heading?.focus({ preventScroll: true });
  }, [routeKey]);
}
