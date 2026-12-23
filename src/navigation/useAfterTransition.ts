// Returns `true` once the screen's open (push) animation has finished.
//
// Why: heavy sections / API calls / big lists that mount DURING the native slide animation make it
// stutter, especially on low-end phones. Render a light shell first, then flip to the full UI when
// this hook says ready.
//
// How: native-stack emits `transitionEnd` when the animation really finishes (so a slow phone waits
// longer, a fast phone shorter - no guessed delays). A fallback timer covers screens that have no
// transition event (tabs, first screen, animation: 'none').
import { useEffect, useState } from 'react';
import { InteractionManager, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';

const FALLBACK_MS = Platform.OS === 'ios' ? 600 : 500;

export function useAfterTransition(fallbackMs: number = FALLBACK_MS): boolean {
  const navigation = useNavigation<any>();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let done = false;
    let task: { cancel?: () => void } | undefined;
    const finish = () => {
      if (done) return;
      done = true;
      // let the last animation frame paint first, then do the heavy work
      task = InteractionManager.runAfterInteractions(() => setReady(true));
    };

    const unsub = navigation.addListener('transitionEnd', (e: any) => {
      if (!e?.data?.closing) finish();
    });
    const timer = setTimeout(finish, fallbackMs);

    return () => {
      done = true;
      clearTimeout(timer);
      task?.cancel?.();
      unsub?.();
    };
  }, [navigation, fallbackMs]);

  return ready;
}

export default useAfterTransition;
