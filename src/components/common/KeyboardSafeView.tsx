// Keeps inputs visible above the software keyboard on iOS *and* Android.
//
// Why this exists: on Android (especially with edge-to-edge, which newer Expo/RN
// builds turn on) the window does NOT resize when the keyboard opens, and
// KeyboardAvoidingView with `behavior={undefined}` does nothing, so the keyboard
// sat on top of the chat composer. Here we measure how much of this view the
// keyboard actually overlaps and add exactly that much bottom padding. If the OS
// already resized the window, the overlap is 0 and we add nothing (no double shift).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, View, StyleProp, ViewStyle, Dimensions } from 'react-native';

type Props = {
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
  /** Extra offset for iOS when a header sits above this view. */
  iosOffset?: number;
};

export default function KeyboardSafeView({ style, children, iosOffset = 0 }: Props) {
  const ref = useRef<View>(null);
  const [pad, setPad] = useState(0);

  const measure = useCallback((kbHeight: number, kbTop: number) => {
    ref.current?.measureInWindow((_x, y, _w, h) => {
      const viewBottom = y + h;
      const overlap = Math.max(0, Math.round(viewBottom - kbTop));
      setPad(kbHeight > 0 ? overlap : 0);
    });
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', (e) => {
      const kbTop = e.endCoordinates.screenY || Dimensions.get('screen').height - e.endCoordinates.height;
      // wait a frame so a window resize (if any) has settled before measuring
      requestAnimationFrame(() => measure(e.endCoordinates.height, kbTop));
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setPad(0));
    return () => { show.remove(); hide.remove(); };
  }, [measure]);

  if (Platform.OS === 'ios') {
    return (
      <KeyboardAvoidingView style={[{ flex: 1 }, style]} behavior="padding" keyboardVerticalOffset={iosOffset}>
        {children}
      </KeyboardAvoidingView>
    );
  }
  return (
    <View ref={ref} collapsable={false} style={[{ flex: 1 }, style, pad > 0 && { paddingBottom: pad }]}>
      {children}
    </View>
  );
}
