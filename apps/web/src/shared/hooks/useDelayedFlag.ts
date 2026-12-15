import { useEffect, useState } from 'react';

/** Turns true only after `active` has stayed true for `delay` ms, so fast responses do not flash a spinner. */
export function useDelayedFlag(active: boolean, delay = 400): boolean {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!active) {
      setVisible(false);
      return;
    }
    const timer = window.setTimeout(() => setVisible(true), delay);
    return () => window.clearTimeout(timer);
  }, [active, delay]);

  return active && visible;
}
