// Floating frosted-glass dock. Active tab = white pill with dark icon + label. Uses live theme colours.
import React from 'react';
import { View, Text, StyleSheet, Keyboard, Platform, Pressable } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { StackActions } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import { usePreloadTabs } from '../../navigation/preloadTabs';
import { glassSurface, glassTokens, FLAT_TAB_BAR, activeFill } from '../glass/glassTheme';

// [label, filled icon, outline icon]
const META: Record<string, [string, string, string]> = {
  AdminDashboard: ['Dashboard', 'grid', 'grid-outline'],
  AdminLeads: ['Leads', 'list', 'list-outline'],
  AdminWhatsApp: ['WhatsApp', 'chatbubble', 'chatbubble-outline'],
  AdminProperties: ['Properties', 'business', 'business-outline'],
  AdminProfile: ['Settings', 'settings', 'settings-outline'],
  Dashboard: ['Dashboard', 'grid', 'grid-outline'],
  Leads: ['Leads', 'people', 'people-outline'],
  Archive: ['Archive', 'archive', 'archive-outline'],
  Profile: ['Profile', 'person', 'person-outline'],
};

const TabBar = React.memo(function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const [kb, setKb] = React.useState(false);

  // mount the other tabs quietly when idle so the first switch is instant
  usePreloadTabs(navigation, state.routes.filter((_, i) => i !== state.index).map((r) => r.name));

  React.useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKb(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKb(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  if (kb) return null;

  const gap = Platform.OS === 'android' ? (insets.bottom > 0 ? insets.bottom + 6 : 16) : Math.max(insets.bottom, 6);

  const g = glassTokens();

  return (
    <View style={[styles.outer, { paddingBottom: gap, backgroundColor: g.dockOuter },
      FLAT_TAB_BAR && { paddingHorizontal: 0, paddingTop: 0, backgroundColor: g.dark ? colors.background : '#FFFFFF', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: g.dark ? g.border : '#E5E7EB' }]}>
      <View style={[FLAT_TAB_BAR ? styles.flatBar : glassSurface(999), styles.bar]}>
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const [label, filled, outline] = META[route.name] ?? [route.name, 'ellipse', 'ellipse-outline'];
          const onPress = () => {
            const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (e.defaultPrevented) return;
            if (!focused) navigation.navigate(route.name as never);
            else if ((route.state as any)?.index > 0 && route.state?.key)
              navigation.dispatch({ ...StackActions.popToTop(), target: route.state.key });
          };
          return (
            // key changes with focus -> the pill is mounted fresh WITH its elevation/shadow, exactly like the
            // first tab on app start. (On Android a shadow added to an already-mounted view often doesn't render.)
            <Pressable key={`${route.key}-${focused ? 'on' : 'off'}`} onPressIn={onPress} hitSlop={{ top: 6, bottom: 6 }}
              accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={label}
              style={({ pressed }) => [styles.item, focused && (FLAT_TAB_BAR ? { backgroundColor: activeFill() } : [styles.itemOn, { backgroundColor: activeFill() }]), pressed && !focused && { backgroundColor: 'rgba(148,163,184,0.15)' }]}>
              <Ionicons name={(focused ? filled : outline) as any} size={19} color={focused ? '#FFFFFF' : g.body} />
              <Text style={[styles.label, { color: focused ? '#FFFFFF' : g.body }, focused && { fontWeight: '700' }]} numberOfLines={1}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

export default TabBar;
export const renderTabBar = (props: BottomTabBarProps) => <TabBar {...props} />;

const styles = StyleSheet.create({
  outer: { width: '100%', paddingHorizontal: 16, paddingTop: 6 },
  flatBar: { paddingHorizontal: 10 },
  bar: { flexDirection: 'row', alignItems: 'center', padding: 6 },
  item: { flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', gap: 1 },
  itemOn: { elevation: 3, shadowColor: colors.primary, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 8 },
  label: { fontSize: 10, fontWeight: '500' },
});
