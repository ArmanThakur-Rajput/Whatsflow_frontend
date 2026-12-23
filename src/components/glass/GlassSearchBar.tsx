import React from 'react';
import { View, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import { glassSurface, glassTokens } from './glassTheme';

interface Props {
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  accessibilityLabel?: string;
  right?: React.ReactNode;      // e.g. filter toggle button
  onFocus?: () => void;
  onBlur?: () => void;
}

export default function GlassSearchBar({ value, onChangeText, placeholder, accessibilityLabel, right, onFocus, onBlur }: Props) {
  const g = glassTokens();
  return (
    <View style={[glassSurface(16), styles.wrap]}>
      <Ionicons name="search-outline" size={20} color={g.mute} />
      <TextInput
        style={[styles.input, { color: g.ink }]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={g.mute}
        accessibilityLabel={accessibilityLabel ?? placeholder}
        returnKeyType="search"
        autoCorrect={false}
        selectionColor={colors.primary}
        cursorColor={colors.primary}
        onFocus={onFocus}
        onBlur={onBlur}
      />
      {value.length > 0 ? (
        <TouchableOpacity onPress={() => onChangeText('')} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button" accessibilityLabel="Clear search">
          <Ionicons name="close-circle" size={18} color={g.faint} />
        </TouchableOpacity>
      ) : null}
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 46 },
  input: { flex: 1, fontSize: 14, paddingVertical: 0 },
});
