import { useEffect, useRef } from 'react';

const historyDepth = (): number => (history.state as { depth?: number } | null)?.depth ?? 0;

/**
 * Keeps one browser history entry per screen, so that the system back button
 * leads to the previous screen instead of closing the app.
 *
 * @param depth Number of screens before the current one.
 * @param onBack Called with the depth to return to. Returns false to stay on the current screen.
 */
export function useBackNavigation(depth: number, onBack: (depth: number) => boolean) {
  // After a reload the history can be deeper than the app, which restarts at the first screen
  const position = useRef(historyDepth());
  const latest = useRef({ depth, onBack });

  useEffect(() => {
    latest.current = { depth, onBack };
  });

  useEffect(() => {
    while (position.current < depth) history.pushState({ depth: ++position.current }, '');
    if (position.current > depth) {
      history.go(depth - position.current);
      position.current = depth;
    }
  }, [depth]);

  useEffect(() => {
    function onPop() {
      const target = historyDepth();
      const current = latest.current;
      if (target < current.depth) {
        if (current.onBack(target)) position.current = target;
        else history.go(current.depth - target);
      } else if (target > current.depth) {
        // The data of later screens is gone, so there is no way forward
        history.go(current.depth - target);
      }
    }
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
}
