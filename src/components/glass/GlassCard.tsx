import React from 'react';
import { View, Pressable, ViewStyle, StyleProp } from 'react-native';
import { glassSurface } from './glassTheme';

interface Props {
  children?: React.ReactNode;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
}

/** Frosted-glass surface. Pass onPress to make it tappable. */
export default function GlassCard({ children, radius = 16, style, onPress, accessibilityLabel }: Props) {
  const base = [glassSurface(radius), style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [base, pressed && { opacity: 0.85 }]}
    >
      {children}
    </Pressable>
  );
}
