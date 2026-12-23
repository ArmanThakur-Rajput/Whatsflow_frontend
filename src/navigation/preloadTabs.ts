// Mounts the other tabs quietly AFTER the first tab has appeared and the UI is idle, so the
// first tab switch is instant without paying for all 4 tabs at app start.
import { useEffect } from 'react';
import { InteractionManager } from 'react-native';

export function usePreloadTabs(navigation: any, names: string[]) {
  useEffect(() => {
    if (typeof navigation?.preload !== 'function') return; // older react-navigation: skip
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const task = InteractionManager.runAfterInteractions(() => {
      // one tab at a time, spaced out, so we never block the JS thread for long
      names.forEach((name, i) => {
        timers.push(
          setTimeout(() => {
            if (cancelled) return;
            try { navigation.preload(name); } catch { /* ignore */ }
          }, 1200 + i * 700),
        );
      });
    });
    return () => {
      cancelled = true;
      task.cancel?.();
      timers.forEach(clearTimeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation]);
}

export default usePreloadTabs;
