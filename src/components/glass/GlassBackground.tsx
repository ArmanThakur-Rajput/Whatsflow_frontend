import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, RadialGradient, Stop, Circle } from 'react-native-svg';
import { glassTokens, PLAIN_BACKGROUND } from './glassTheme';

// Soft ambient colour blob (RN has no blur filter, so a radial gradient does the job).
const Blob = ({ id, size, color, style }: { id: string; size: number; color: string; style: ViewStyle }) => (
  <View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size }, style]}>
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor={color} stopOpacity={0.12} />
          <Stop offset="100%" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
    </Svg>
  </View>
);

/** Page background: cyan-tinted gradient + 3 ambient blobs. Wrap every glass screen in it. */
export default function GlassBackground({ children, style }: { children?: React.ReactNode; style?: ViewStyle }) {
  const g = glassTokens();
  if (PLAIN_BACKGROUND) return <View style={[styles.root, { backgroundColor: g.gradient[1] }, style]}>{children}</View>;
  return (
    <View style={[styles.root, { backgroundColor: g.gradient[1] }, style]}>
      <LinearGradient colors={g.gradient} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={StyleSheet.absoluteFill} />
      <Blob id="b1" size={340} color={g.blob1} style={{ top: -110, left: -110 }} />
      <Blob id="b2" size={380} color={g.blob2} style={{ top: 190, right: -150 }} />
      <Blob id="b3" size={300} color={g.blob3} style={{ bottom: 40, left: -70 }} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, overflow: 'hidden' } });
