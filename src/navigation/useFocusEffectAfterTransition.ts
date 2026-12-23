// Drop-in replacement for React Navigation's useFocusEffect.
//
// Problem: useFocusEffect fires the moment a screen is focused, i.e. at the START of the slide
// animation. API calls, store updates and setState re-renders then compete with the transition and
// make it stutter (very visible on low-end Android).
//
// This hook waits for the REAL end of the transition (`transitionEnd` event from native-stack) and
// then runs the effect once the JS thread is idle. If no event arrives (tabs have no animation) a
// short fallback timer runs it instead. Usage is identical: wrap the callback in useCallback.
import { useCallback } from 'react';
import { InteractionManager, Platform } from 'react-native';
import type { EffectCallback } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';

// Fallback only - normally `transitionEnd` fires first.
// Stack screens: push takes ~350ms iOS / ~250-350ms Android, give slow phones extra room.
export const TRANSITION_DELAY_MS = Platform.OS === 'ios' ? 450 : 400;
// Tab switches have no animation, so don't make the user wait.
const TAB_DELAY_MS = 30;

export function useFocusEffectAfterTransition(
  effect: EffectCallback,
  delay?: number,
) {
  const navigation = useNavigation<any>();

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      let fired = false;
      let cleanup: ReturnType<EffectCallback>;
      let task: { cancel?: () => void } | undefined;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const isTab = navigation.getState?.()?.type === 'tab';
      const wait = delay ?? (isTab ? TAB_DELAY_MS : TRANSITION_DELAY_MS);

      const run = () => {
        if (cancelled || fired) return;
        fired = true;
        task = InteractionManager.runAfterInteractions(() => {
          if (!cancelled) cleanup = effect();
        });
      };

      const unsub = isTab
        ? undefined
        : navigation.addListener?.('transitionEnd', (e: any) => {
            if (!e?.data?.closing) run();
          });
      timer = setTimeout(run, wait);

      return () => {
        cancelled = true;
        if (timer) clearTimeout(timer);
        unsub?.();
        task?.cancel?.();
        if (typeof cleanup === 'function') cleanup();
      };
    }, [effect, delay, navigation]),
  );
}

export default useFocusEffectAfterTransition;
