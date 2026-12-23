// One consistent native-stack transition for the whole app + bottom-tab behaviour.
// Everything here is tuned for low-end Android phones: native-driven animation (UI thread),
// hidden screens frozen, no extra JS work while a transition is running.
import type { BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { colors } from '../theme/colors';

// Read as a function so screen colors stay updated when theme changes
export const getStackScreenOptions = (): NativeStackNavigationOptions => ({
  headerShown: false,
  // Same slide-from-right push on iOS and Android, for every screen in every navigator.
  // Native-driven: runs on the UI thread, so it stays smooth even if JS is busy.
  animation: 'slide_from_right',
  animationTypeForReplace: 'push',
  contentStyle: { backgroundColor: colors.background },
  gestureEnabled: true,
  fullScreenGestureEnabled: true,
  // Keep the same slide animation when going back with a swipe gesture on iOS
  customAnimationOnGesture: true,
  // Screens hidden behind the top screen stop re-rendering (store updates no longer
  // re-render the whole stack under the one you are looking at).
  freezeOnBlur: true,
});

// Form screens (AddNote, AddFollowUp, AddEmployee...) use the SAME transition as every
// other screen, so navigation feels uniform. The name is kept so existing imports still work.
// To bring back bottom-up forms: change this to { animation: 'slide_from_bottom' }.
export const modalLikeOptions: NativeStackNavigationOptions = {
  animation: 'slide_from_right',
};

// Tabs switch instantly (no sideways shift / partial screen peeking in).
//
// lazy: true  -> a tab is mounted the first time it is opened, not all 4 at app start. This makes
//               the login -> home open much faster and uses far less memory on low-end phones.
//               (The other tabs are pre-mounted in the background, see preloadTabs below.)
// freezeOnBlur: true -> a tab you are not looking at stops re-rendering. Before, all 4 big
//               screens re-rendered on every store update, even the hidden ones.
export const getTabScreenOptions = (): BottomTabNavigationOptions =>
  ({
    headerShown: false,
    lazy: true,
    freezeOnBlur: true,
    animation: 'none',
    sceneStyle: { backgroundColor: colors.background },
  } as BottomTabNavigationOptions);
