/**
 * AgentScreen.tsx — Riva AI · Professional Real Estate AI
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import KeyboardSafeView from '../../components/common/KeyboardSafeView';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  FlatList, Platform, ActivityIndicator,
  Animated, Easing, StatusBar, Vibration, Clipboard,
  Modal, Pressable, ScrollView, Image, Linking, Share, Dimensions, ImageSourcePropType,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import axiosInstance from '../../api/axiosInstance';
import * as Speech from 'expo-speech';
import Svg, { Circle, Ellipse, Path, Polyline, Line, Polygon, Rect } from 'react-native-svg';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';

// Riva requests go through the authenticated backend; no n8n secret is shipped in the app.


type MicState = 'idle' | 'listening' | 'processing';
type MsgRole  = 'user' | 'agent';

interface Msg {
  id:       string;
  role:     MsgRole;
  text:     string;
  ts:       Date;
  status?:  'sending' | 'sent' | 'error';
  property?: { society: string; location: string; price: string; bhk: string };
  properties?:  PropertyItem[];
  suggestions?: string[];
}

const SESSION_ID = `session_${Date.now()}`;

// ── Design tokens (matches preview exactly) ──────────────────────────────────
const C = {
  gradA:       '#1243A8',
  gradB:       '#0EA5E9',
  gradC:       '#0EA5E9',
  blue:        '#0EA5E9',
  blueDark:    '#0EA5E9',
  chatBg:      '#F4F7FD',
  userBubble:  '#0EA5E9',
  agentBubble: '#FFFFFF',
  green:       '#22C55E',
  red:         '#EF4444',
  amber:       '#F59E0B',
  cardBg:      '#F0F7FF',
  cardBorder:  '#BFDBFE',
  inputBg:     '#F5F7FA',
  border:      '#E5E7EB',
  text:        '#1A1A2E',
  textSec:     '#374151',
  textLight:   '#9CA3AF',
  textNavy:    '#1E3A5F',
  white:       '#FFFFFF',
  ink:         '#0F1B3D',
};

const WELCOME: Msg = {
  id: 'welcome', role: 'agent', ts: new Date(), status: 'sent',
  text: "Hello! I'm Riva AI 👋\nYou can type your property details or use the mic to speak — I'll help you add, search or find the best properties.",
};

// ── Property results ─────────────────────────────────────────────────────────
// Route name of your property-details screen (View Details button).
const PROPERTY_DETAIL_ROUTE = 'PropertyDetails';
// Riva's portrait: copy riva.png into src/assets/ (path below is relative to this screen). Set to null to use the vector avatar.
const RIVA_IMG: ImageSourcePropType | null = require('../../../assets/riva.png');

interface PropertyItem {
  id: string; title: string; society: string; location: string; price: string;
  area?: string; floor?: string; status?: string; parking?: string;
  image?: string; verified?: boolean; link?: string;
}

const DEFAULT_SUGGESTIONS = ['Show on map', 'Only ready to move', 'With parking'];

// Landing actions. `message` is what gets sent to the agent when tapped.
const ACTIONS = [
  { key: 'add',  icon: 'add-circle',    title: 'Add a Property',       sub: 'List a new property', tint: '#0EA5E9', bg: '#E8F0FF', message: 'Add a property' },
  { key: 'find', icon: 'search',        title: 'Find a Property',      sub: 'Search by area, budget & BHK',            tint: '#16A34A', bg: '#E6F8EC', message: 'Find a property' },
  { key: 'req',  icon: 'document-text', title: 'Property Requirement', sub: 'Save what a client is looking for',         tint: '#D97706', bg: '#FFF3E0', message: 'Property requirement' },
];

const pick = (o: any, ...keys: string[]) => {
  for (const k of keys) if (o?.[k] !== undefined && o[k] !== null && o[k] !== '') return o[k];
  return undefined;
};
const fmtPrice = (v: any): string => {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string' && /[a-z₹]/i.test(v)) return v.includes('₹') ? v : `₹${v}`;
  const n = Number(v);
  if (!isFinite(n)) return String(v);
  if (n >= 1e7) return `₹${+(n / 1e7).toFixed(2)} Cr`;
  if (n >= 1e5) return `₹${+(n / 1e5).toFixed(2)} Lakh`;
  return `₹${n.toLocaleString('en-IN')}`;
};
// Accepts several backend field names so the n8n output doesn't need to match exactly.
function normalizeProperty(r: any, i: number): PropertyItem {
  const bhk   = pick(r, 'bhk', 'bhkType');
  const kind  = pick(r, 'propertyType', 'category', 'type') ?? 'Apartment';
  const area  = pick(r, 'area', 'sqft', 'carpetArea', 'builtUpArea');
  const floor = pick(r, 'floor');
  const parking = pick(r, 'parking');
  const img   = pick(r, 'image', 'imageUrl', 'thumbnail', 'photo') ?? (Array.isArray(r?.images) ? (r.images[0]?.url ?? r.images[0]) : undefined);
  return {
    id:       String(pick(r, 'id', '_id', 'propertyId') ?? i),
    title:    pick(r, 'title') ?? (bhk ? `${String(bhk).replace(/\s*bhk/i, '').trim()} BHK ${kind}` : String(kind)),
    society:  String(pick(r, 'society', 'societyName', 'project', 'name') ?? ''),
    location: String(pick(r, 'location', 'locality', 'address') ?? ''),
    price:    fmtPrice(pick(r, 'price', 'amount')),
    area:     area !== undefined ? (typeof area === 'number' || /^\d+$/.test(String(area)) ? `${area} sq.ft` : String(area)) : undefined,
    floor:    floor !== undefined ? (/^\d+$/.test(String(floor)) ? `${floor} Floor` : String(floor)) : undefined,
    status:   pick(r, 'status', 'possession', 'availability'),
    parking:  parking !== undefined ? (/^\d+$/.test(String(parking)) ? `${parking} Parking` : String(parking)) : undefined,
    image:    img ? String(img) : undefined,
    verified: Boolean(pick(r, 'verified', 'isVerified')),
    link:     pick(r, 'link', 'url', 'shareUrl'),
  };
}

// ─── SVG Avatar (professional female silhouette) ─────────────────────────────
function RivaAvatar({ size = 36, small = false }: { size?: number; small?: boolean }) {
  const s = size;
  // Scale the SVG paths for a 62-unit viewBox
  return (
    <Svg width={s} height={s} viewBox="0 0 62 62">
      {/* Hair */}
      <Ellipse cx="31" cy="15" rx="10" ry="7" fill={small ? 'white' : C.gradB} opacity={small ? '0.9' : '1'} />
      {/* Head */}
      <Ellipse cx="31" cy="21" rx="11" ry="12" fill={small ? 'white' : C.blueDark} opacity={small ? '0.9' : '1'} />
      {/* Face */}
      <Ellipse cx="31" cy="23" rx="8.5" ry="9" fill={small ? 'rgba(255,255,255,0.85)' : '#E0F2FE'} />
      {/* Body/shoulders */}
      <Path d="M10 58 C10 41 17 35 31 35 C45 35 52 41 52 58Z" fill={small ? 'white' : C.blueDark} opacity={small ? '0.75' : '1'} />
      {/* Collar highlight */}
      <Path d="M25 35 L31 42 L37 35" fill={small ? 'rgba(255,255,255,0.5)' : '#E0F2FE'} opacity="0.8" />
      {/* Face highlight */}
      <Ellipse cx="27.5" cy="21" rx="2" ry="2.5" fill="white" opacity="0.2" />
    </Svg>
  );
}

// ─── Typing Dots ──────────────────────────────────────────────────────────────
function TypingDots() {
  const dots = [useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current];
  useEffect(() => {
    const anims = dots.map((d, i) => Animated.loop(Animated.sequence([
      Animated.delay(i * 150),
      Animated.timing(d, { toValue: 1, duration: 350, useNativeDriver: true }),
      Animated.timing(d, { toValue: 0, duration: 350, useNativeDriver: true }),
      Animated.delay(300),
    ])));
    anims.forEach(a => a.start());
    return () => anims.forEach(a => a.stop());
  }, []);
  return (
    <View style={tdS.row}>
      <View style={tdS.av}><RivaAvatar size={16} small /></View>
      <View style={tdS.bubble}>
        {dots.map((d, i) => (
          <Animated.View key={i} style={[tdS.dot, { opacity: d, transform: [{ translateY: d.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }] }]} />
        ))}
      </View>
    </View>
  );
}
const tdS = StyleSheet.create({
  row:    { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 12, marginVertical: 3 },
  av:     { width: 26, height: 26, borderRadius: 13, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center', marginRight: 7 },
  bubble: { backgroundColor: C.white, borderRadius: 16, borderBottomLeftRadius: 4, paddingHorizontal: 16, paddingVertical: 13, flexDirection: 'row', gap: 5, elevation: 2 },
  dot:    { width: 7, height: 7, borderRadius: 3.5, backgroundColor: C.blue },
});

// ─── Property Card ────────────────────────────────────────────────────────────
function PropertyCard({ p, onReply }: { p: NonNullable<Msg['property']>; onReply: (ans: string) => void }) {
  const [answered, setAnswered] = useState(false);
  const rows = [
    { label: 'Society',  val: p.society,  icon: 'business-outline'    },
    { label: 'Location', val: p.location, icon: 'location-outline'    },
    { label: 'Price',    val: p.price,    icon: 'pricetag-outline'    },
    { label: 'BHK',      val: p.bhk,      icon: 'bed-outline'         },
  ];
  const handleAnswer = (ans: string) => {
    if (answered) return;
    setAnswered(true);
    onReply(ans);
  };
  return (
    <View style={pcS.card}>
      <View style={pcS.head}>
        <Ionicons name="home-outline" size={15} color={C.blue} />
        <Text style={pcS.title}>Property Details</Text>
      </View>
      <Text style={pcS.sub}>Please review the details before saving.</Text>
      <View style={pcS.divider} />
      {rows.map((r, i) => (
        <View key={i} style={[pcS.row, i < rows.length - 1 && pcS.rowBorder]}>
          <Ionicons name={r.icon as any} size={14} color="#6B7280" style={{ marginRight: 7 }} />
          <Text style={pcS.label}>{r.label}</Text>
          <Text style={pcS.val}>{r.val}</Text>
        </View>
      ))}
      <View style={pcS.confirm}>
        <Ionicons name="information-circle-outline" size={13} color={C.blue} style={{ marginTop: 1 }} />
        <Text style={pcS.confirmTxt}>Is this correct?</Text>
      </View>
      <View style={pcS.btnRow}>
        <TouchableOpacity
          style={[pcS.btn, pcS.btnYes, answered && pcS.btnDisabled]}
          onPress={() => handleAnswer('Yes')}
          activeOpacity={0.8}
          disabled={answered}
        >
          <Ionicons name="checkmark" size={15} color="#fff" />
          <Text style={pcS.btnTxt}>Yes, Save</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[pcS.btn, pcS.btnNo, answered && pcS.btnDisabled]}
          onPress={() => handleAnswer('No')}
          activeOpacity={0.8}
          disabled={answered}
        >
          <Ionicons name="close" size={15} color="#fff" />
          <Text style={pcS.btnTxt}>No, Modify</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
const pcS = StyleSheet.create({
  card:       { backgroundColor: C.cardBg, borderWidth: 1, borderColor: C.cardBorder, borderRadius: 10, marginTop: 7, overflow: 'hidden' },
  head:       { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8, paddingBottom: 3 },
  title:      { fontSize: 11.5, fontWeight: '700', color: C.textNavy },
  sub:        { fontSize: 10, color: '#6B7280', paddingHorizontal: 10, paddingBottom: 5 },
  divider:    { height: 1, backgroundColor: C.cardBorder },
  row:        { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 7 },
  rowBorder:  { borderBottomWidth: 1, borderBottomColor: '#E0F2FE' },
  label:      { flex: 1, fontSize: 12, color: C.textSec },
  val:        { fontSize: 12, fontWeight: '700', color: C.textNavy },
  confirm:    { flexDirection: 'row', alignItems: 'flex-start', gap: 5, backgroundColor: '#E0F2FE', marginHorizontal: 7, marginTop: 7, borderRadius: 7, padding: 8 },
  confirmTxt: { flex: 1, fontSize: 10.5, color: C.blue, lineHeight: 15.5, fontWeight: '600' },
  btnRow:     { flexDirection: 'row', gap: 8, padding: 8, paddingTop: 6 },
  btn:        { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 10, paddingVertical: 10, elevation: 2, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } },
  btnYes:     { backgroundColor: '#16A34A' },
  btnNo:      { backgroundColor: '#DC2626' },
  btnDisabled:{ opacity: 0.5 },
  btnTxt:     { fontSize: 13, fontWeight: '700', color: '#fff' },
});

// ─── Riva portrait (image if provided, vector avatar otherwise) ─────────────
function RivaPortrait({ size }: { size: number }) {
  if (RIVA_IMG) return <Image source={RIVA_IMG} style={{ width: size, height: size, borderRadius: size / 2 }} resizeMode="cover" />;
  return <RivaAvatar size={size} />;
}

// ─── Landing hero: greeting + 3 actions ───────────────────────────────────────
type ActionItem = typeof ACTIONS[number];

function ActionTile({ a, onPress, disabled, wide }: { a: ActionItem; onPress: () => void; disabled: boolean; wide?: boolean }) {
  return (
    <TouchableOpacity style={[hrS.card, wide ? hrS.cardWide : hrS.cardTall]} activeOpacity={0.88} disabled={disabled} onPress={onPress}>
      <View style={[hrS.tile, { backgroundColor: a.bg }]}>
        <Ionicons name={a.icon as any} size={26} color={a.tint} />
      </View>
      <View style={wide ? { flex: 1, marginLeft: 14 } : { marginTop: 14 }}>
        <Text style={hrS.title}>{a.title}</Text>
        <Text style={hrS.sub} numberOfLines={2}>{a.sub}</Text>
      </View>
      {wide && <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />}
    </TouchableOpacity>
  );
}

// ─── Opening animation (light theme, ~1.7s, tap to skip) ─────────────────────
function EntryOverlay({ onReveal, onDone }: { onReveal: () => void; onDone: () => void }) {
  const opacity = useRef(new Animated.Value(1)).current;
  const pop     = useRef(new Animated.Value(0.55)).current;
  const popFade = useRef(new Animated.Value(0)).current;
  const textV   = useRef(new Animated.Value(0)).current;
  const ripples = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  const closing = useRef(false);

  const exit = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    onReveal();                                   // start Hero stagger while we fade
    Animated.timing(opacity, { toValue: 0, duration: 380, easing: Easing.out(Easing.quad), useNativeDriver: true })
      .start(() => onDone());
  }, [onReveal, onDone]);

  useEffect(() => {
    Animated.parallel([
      Animated.spring(pop,     { toValue: 1, tension: 60, friction: 7, useNativeDriver: true }),
      Animated.timing(popFade, { toValue: 1, duration: 280, useNativeDriver: true }),
    ]).start();
    Animated.timing(textV, { toValue: 1, duration: 450, delay: 340, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();

    const loops = ripples.map((r, i) => Animated.loop(Animated.sequence([
      Animated.delay(i * 380),
      Animated.timing(r, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(r, { toValue: 0, duration: 0, useNativeDriver: true }),
    ])));
    loops.forEach((l) => l.start());

    const t = setTimeout(exit, 1500);
    return () => { clearTimeout(t); loops.forEach((l) => l.stop()); };
  }, []);

  return (
    <Animated.View style={[eoS.overlay, { opacity }]}>
      <Pressable style={{ flex: 1 }} onPress={exit}>
        <LinearGradient colors={['#FFFFFF', '#E0F2FE', '#DDE9FF']} style={eoS.grad}>
          <Animated.View style={[eoS.center, { transform: [{ scale: opacity.interpolate({ inputRange: [0, 1], outputRange: [1.08, 1] }) }] }]}>
            <View style={eoS.stage}>
              {ripples.map((r, i) => (
                <Animated.View
                  key={i}
                  style={[eoS.ripple, {
                    opacity: r.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.35, 0] }),
                    transform: [{ scale: r.interpolate({ inputRange: [0, 1], outputRange: [0.85, 2.5] }) }],
                  }]}
                />
              ))}
              <Animated.View style={[eoS.portrait, { opacity: popFade, transform: [{ scale: pop }] }]}>
                <RivaPortrait size={104} />
              </Animated.View>
            </View>
            <Animated.View style={{ alignItems: 'center', opacity: textV, transform: [{ translateY: textV.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>
              <Text style={eoS.name}>Riva AI</Text>
              <Text style={eoS.tagline}>Your Property Assistant</Text>
            </Animated.View>
          </Animated.View>
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}
const eoS = StyleSheet.create({
  overlay:  { ...StyleSheet.absoluteFillObject, zIndex: 999 },
  grad:     { flex: 1, alignItems: 'center', justifyContent: 'center' },
  center:   { alignItems: 'center' },
  stage:    { width: 112, height: 112, alignItems: 'center', justifyContent: 'center', marginBottom: 28 },
  ripple:   { position: 'absolute', width: 112, height: 112, borderRadius: 56, borderWidth: 2, borderColor: C.blue, backgroundColor: 'rgba(37,99,235,0.06)' },
  portrait: { width: 112, height: 112, borderRadius: 56, backgroundColor: '#BAE6FD', borderWidth: 3, borderColor: C.white, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', elevation: 10, shadowColor: '#0C4A6E', shadowOpacity: 0.22, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
  name:     { fontSize: 28, fontWeight: '800', color: C.ink, letterSpacing: 0.2 },
  tagline:  { fontSize: 13.5, fontWeight: '600', color: C.blue, marginTop: 6 },
});

// true once the opening animation starts fading out -> Hero content staggers in
const HeroPlayCtx = React.createContext(true);

function FadeUp({ delay = 0, style, children }: { delay?: number; style?: any; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  const play = React.useContext(HeroPlayCtx);
  useEffect(() => {
    if (!play) return;
    Animated.timing(v, { toValue: 1, duration: 420, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [play]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

function PortraitPop() {
  const pop     = useRef(new Animated.Value(0.7)).current;
  const fade    = useRef(new Animated.Value(0)).current;
  const breathe = useRef(new Animated.Value(0)).current;
  const play    = React.useContext(HeroPlayCtx);
  useEffect(() => {
    if (!play) return;
    Animated.parallel([
      Animated.spring(pop,  { toValue: 1, tension: 60, friction: 8, useNativeDriver: true }),
      Animated.timing(fade, { toValue: 1, duration: 300, useNativeDriver: true }),
    ]).start();
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breathe, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(breathe, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [play]);
  return (
    <Animated.View style={{ opacity: fade, transform: [{ scale: pop }] }}>
      <Animated.View style={[hrS.glow, { transform: [{ scale: breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] }]}>
        <View style={hrS.portrait}><RivaPortrait size={118} /></View>
      </Animated.View>
      <View style={hrS.onlineDot} />
    </Animated.View>
  );
}

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

function Hero({ onAction, disabled }: { onAction: (msg: string) => void; disabled: boolean }) {
  return (
    <LinearGradient colors={['#FFFFFF', '#E0F2FE', '#DDE9FF']} style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={hrS.wrap} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={hrS.greetRow}>
          <PortraitPop />
          <FadeUp delay={160} style={hrS.bubble}>
            <Text style={hrS.hi}>{greeting()}! I'm Riva 👋</Text>
            <Text style={hrS.hiSub}>Your AI Property Assistant. Pick what you want to do and I'll take it from here.</Text>
          </FadeUp>
        </View>

        <FadeUp delay={260}>
          <Text style={hrS.section}>What would you like to do?</Text>
        </FadeUp>
        <View style={hrS.row}>
          <FadeUp delay={330} style={{ flex: 1 }}>
            <ActionTile a={ACTIONS[0]} disabled={disabled} onPress={() => onAction(ACTIONS[0].message)} />
          </FadeUp>
          <FadeUp delay={400} style={{ flex: 1 }}>
            <ActionTile a={ACTIONS[1]} disabled={disabled} onPress={() => onAction(ACTIONS[1].message)} />
          </FadeUp>
        </View>
        <FadeUp delay={470}>
          <ActionTile a={ACTIONS[2]} wide disabled={disabled} onPress={() => onAction(ACTIONS[2].message)} />
        </FadeUp>

        <FadeUp delay={560}>
          <Text style={hrS.hint}>Prefer talking? Tap the mic below and just say it.</Text>
        </FadeUp>
      </ScrollView>
    </LinearGradient>
  );
}
const hrS = StyleSheet.create({
  wrap:     { padding: 18, paddingTop: 26, paddingBottom: 30 },
  greetRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 28 },
  glow:     { width: 144, height: 144, borderRadius: 72, backgroundColor: 'rgba(37,99,235,0.08)', alignItems: 'center', justifyContent: 'center' },
  portrait: { width: 124, height: 124, borderRadius: 62, backgroundColor: '#BAE6FD', borderWidth: 3, borderColor: C.white, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', elevation: 6, shadowColor: '#0C4A6E', shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  onlineDot:{ position: 'absolute', right: 16, bottom: 16, width: 18, height: 18, borderRadius: 9, backgroundColor: C.green, borderWidth: 3, borderColor: C.white },
  bubble:   { flex: 1, marginLeft: -4, backgroundColor: C.white, borderRadius: 20, borderTopLeftRadius: 6, padding: 16, elevation: 4, shadowColor: '#0C4A6E', shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  hi:       { fontSize: 18, fontWeight: '800', color: C.ink },
  hiSub:    { fontSize: 13, lineHeight: 20, color: '#6B7280', marginTop: 5 },
  section:  { fontSize: 15, fontWeight: '700', color: C.ink, marginBottom: 12, marginLeft: 2 },
  row:      { flexDirection: 'row', gap: 12, marginBottom: 12 },
  card:     { backgroundColor: C.white, borderRadius: 22, borderWidth: 1, borderColor: '#E0F2FE', elevation: 4, shadowColor: '#0C4A6E', shadowOpacity: 0.07, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
  cardTall: { flex: 1, padding: 16, minHeight: 142 },
  cardWide: { flexDirection: 'row', alignItems: 'center', padding: 16 },
  tile:     { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  title:    { fontSize: 15.5, fontWeight: '800', color: C.ink },
  sub:      { fontSize: 12.5, lineHeight: 17, color: '#6B7280', marginTop: 3 },
  hint:     { textAlign: 'center', fontSize: 12, color: '#8A94A6', marginTop: 18 },
});

// ─── Property result card (swipeable carousel inside chat) ───────────────────
const CARD_W = Math.min(270, Dimensions.get('window').width * 0.72);

function PropertyResultCard({ p, onOpen }: { p: PropertyItem; onOpen: (p: PropertyItem) => void }) {
  const [saved, setSaved] = useState(false);
  const [imgFail, setImgFail] = useState(false);

  const share = async () => {
    const msg = `${p.title} – ${p.society}${p.location ? `, ${p.location}` : ''}\n${p.price}${p.area ? ` · ${p.area}` : ''}${p.link ? `\n${p.link}` : ''}`;
    const url = `whatsapp://send?text=${encodeURIComponent(msg)}`;
    try {
      if (await Linking.canOpenURL(url)) await Linking.openURL(url);
      else await Share.share({ message: msg });
    } catch { /* user cancelled */ }
  };

  return (
    <View style={prS.card}>
      <View>
        {p.image && !imgFail
          ? <Image source={{ uri: p.image }} style={prS.img} resizeMode="cover" onError={() => setImgFail(true)} />
          : <LinearGradient colors={['#BAE6FD', '#E0F2FE']} style={[prS.img, prS.ph]}>
              <View style={prS.phCircle}><Ionicons name="home" size={26} color={C.blue} /></View>
              <Text style={prS.phTxt}>Photos coming soon</Text>
            </LinearGradient>}
        <TouchableOpacity style={prS.heart} onPress={() => setSaved(v => !v)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Ionicons name={saved ? 'heart' : 'heart-outline'} size={17} color={saved ? C.red : C.ink} />
        </TouchableOpacity>
        {p.verified && (
          <View style={prS.verified}>
            <Ionicons name="checkmark-circle" size={14} color="#16A34A" />
            <Text style={prS.verTxt}>Verified</Text>
          </View>
        )}
      </View>
      <View style={prS.body}>
        <Text style={prS.title} numberOfLines={1}>{p.title}</Text>
        <Text style={prS.society} numberOfLines={1}>{p.society}</Text>
        {!!p.location && (
          <View style={prS.locRow}>
            <Ionicons name="location-outline" size={13} color="#6B7280" />
            <Text style={prS.loc} numberOfLines={1}>{p.location}</Text>
          </View>
        )}
        <Text style={prS.price}>{p.price}</Text>
        <View style={prS.stats}>
          {!!p.area   && <View style={prS.stat}><Ionicons name="resize-outline" size={14} color="#6B7280" /><Text style={prS.statTxt}>{p.area}</Text></View>}
          {!!p.floor  && <View style={prS.stat}><Ionicons name="business-outline" size={14} color="#6B7280" /><Text style={prS.statTxt}>{p.floor}</Text></View>}
          {!!p.status && <View style={prS.stat}><Ionicons name="checkmark-done-outline" size={14} color="#6B7280" /><Text style={prS.statTxt}>{p.status}</Text></View>}
          {!!p.parking && <View style={prS.stat}><Ionicons name="car-outline" size={14} color="#6B7280" /><Text style={prS.statTxt}>{p.parking}</Text></View>}
        </View>
        <View style={prS.btns}>
          <TouchableOpacity style={prS.view} onPress={() => onOpen(p)} activeOpacity={0.8}>
            <Text style={prS.viewTxt}>View Details</Text>
          </TouchableOpacity>
          <TouchableOpacity style={prS.share} onPress={share} activeOpacity={0.8}>
            <Ionicons name="logo-whatsapp" size={16} color="#16A34A" />
            <Text style={prS.shareTxt}>Share</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

function PropertyCarousel({ items, onOpen }: { items: PropertyItem[]; onOpen: (p: PropertyItem) => void }) {
  return (
    <FlatList removeClippedSubviews windowSize={7} initialNumToRender={10} maxToRenderPerBatch={8}
      horizontal
      data={items}
      keyExtractor={p => p.id}
      renderItem={({ item }) => <PropertyResultCard p={item} onOpen={onOpen} />}
      showsHorizontalScrollIndicator={false}
      snapToInterval={CARD_W + 12}
      decelerationRate="fast"
      contentContainerStyle={{ paddingHorizontal: 10, paddingTop: 8, paddingBottom: 4, gap: 12 }}
    />
  );
}

function SuggestionChips({ items, onPick }: { items: string[]; onPick: (t: string) => void }) {
  const iconFor = (t: string) => /map/i.test(t) ? 'map-outline' : /ready/i.test(t) ? 'checkmark-circle-outline' : /park/i.test(t) ? 'car-outline' : 'sparkles-outline';
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 10, paddingVertical: 10, gap: 8 }}>
      {items.map(t => (
        <TouchableOpacity key={t} style={prS.chip} onPress={() => onPick(t)} activeOpacity={0.8}>
          <Ionicons name={iconFor(t) as any} size={14} color={C.blue} />
          <Text style={prS.chipTxt}>{t}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}
const prS = StyleSheet.create({
  card:     { width: CARD_W, backgroundColor: C.white, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: '#E0F2FE', elevation: 4, shadowColor: '#0C4A6E', shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 4 } },
  img:      { width: '100%', height: 150 },
  ph:       { alignItems: 'center', justifyContent: 'center' },
  phCircle: { width: 52, height: 52, borderRadius: 26, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', elevation: 2 },
  phTxt:    { fontSize: 11, color: '#6B87B8', marginTop: 6, fontWeight: '600' },
  heart:    { position: 'absolute', top: 10, right: 10, width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' },
  verified: { position: 'absolute', left: 10, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  verTxt:   { fontSize: 11, fontWeight: '700', color: '#15803D' },
  body:     { padding: 12 },
  title:    { fontSize: 15, fontWeight: '800', color: C.ink },
  society:  { fontSize: 12.5, color: '#6B7280', marginTop: 2 },
  locRow:   { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  loc:      { fontSize: 12, color: '#6B7280', flex: 1 },
  price:    { fontSize: 21, fontWeight: '800', color: C.ink, marginTop: 8 },
  stats:    { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 6, marginTop: 8 },
  stat:     { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statTxt:  { fontSize: 12, color: '#6B7280' },
  btns:     { flexDirection: 'row', gap: 8, marginTop: 12 },
  view:     { flex: 1, backgroundColor: '#EAF1FF', borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  viewTxt:  { fontSize: 13, fontWeight: '700', color: C.blue },
  share:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderWidth: 1, borderColor: '#BBF7D0', backgroundColor: '#F0FDF4', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14 },
  shareTxt: { fontSize: 13, fontWeight: '700', color: '#15803D' },
  chip:     { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.white, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: C.cardBorder },
  chipTxt:  { fontSize: 12.5, color: C.text, fontWeight: '500' },
});


// ─── Message Bubble ───────────────────────────────────────────────────────────
function Bubble({ msg, onSpeak, onRetry, onCopy, isMuted, onReply, onOpen }: {
  msg: Msg; onSpeak: (t: string) => void;
  onRetry: (m: Msg) => void; onCopy: (t: string) => void; isMuted: boolean;
  onReply: (ans: string) => void; onOpen: (p: PropertyItem) => void;
}) {
  const isUser = msg.role === 'user';
  const fade   = useRef(new Animated.Value(0)).current;
  const slide  = useRef(new Animated.Value(isUser ? 28 : -28)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade,  { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.spring(slide, { toValue: 0, tension: 60, friction: 8, useNativeDriver: true }),
    ]).start();
  }, []);

  const time = msg.ts.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  return (
    <View>
    <Animated.View style={[bS.row, isUser ? bS.rowR : bS.rowL, { opacity: fade, transform: [{ translateX: slide }] }]}>
      {!isUser && (
        <View style={bS.av}><RivaAvatar size={19} small /></View>
      )}
      <View style={{ maxWidth: '82%' }}>
        <View style={[bS.bubble, isUser ? bS.bUser : bS.bAgent]}>
          <Text style={[bS.text, isUser ? bS.tUser : bS.tAgent]}>{msg.text}</Text>
          {msg.property && <PropertyCard p={msg.property} onReply={onReply} />}
          <View style={bS.foot}>
            <Text style={[bS.time, isUser && bS.timeU]}>{time}</Text>
            {isUser && (
              msg.status === 'sending'
                ? <ActivityIndicator size={10} color="rgba(255,255,255,0.6)" style={{ marginLeft: 4 }} />
                : msg.status === 'error'
                ? <TouchableOpacity onPress={() => onRetry(msg)} style={bS.retryBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Ionicons name="refresh" size={11} color="#fff" />
                    <Text style={bS.retryTxt}>Retry</Text>
                  </TouchableOpacity>
                : <Ionicons name="checkmark-done" size={12} color="rgba(255,255,255,0.6)" style={{ marginLeft: 3 }} />
            )}
            {!isUser && !isMuted && (
              <TouchableOpacity onPress={() => onSpeak(msg.text)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={{ marginLeft: 5 }}>
                <Ionicons name="volume-medium-outline" size={13} color="#9CA3AF" />
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={() => onCopy(msg.text)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={{ marginLeft: 4 }}>
              <Ionicons name="copy-outline" size={12} color={isUser ? 'rgba(255,255,255,0.5)' : '#9CA3AF'} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Animated.View>
    {msg.properties && msg.properties.length > 0 && <PropertyCarousel items={msg.properties} onOpen={onOpen} />}
    {msg.suggestions && msg.suggestions.length > 0 && <SuggestionChips items={msg.suggestions} onPick={onReply} />}
    </View>
  );
}
const bS = StyleSheet.create({
  row:      { flexDirection: 'row', marginVertical: 2, paddingHorizontal: 10, alignItems: 'flex-end' },
  rowR:     { justifyContent: 'flex-end' },
  rowL:     { justifyContent: 'flex-start' },
  av:       { width: 30, height: 30, borderRadius: 15, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center', marginRight: 7, marginBottom: 2 },
  bubble:   { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, elevation: 2, shadowColor: '#0C4A6E', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 8 },
  bUser:    { backgroundColor: C.userBubble, borderBottomRightRadius: 4 },
  bAgent:   { backgroundColor: C.agentBubble, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: '#E6EDFB' },
  text:     { fontSize: 14, lineHeight: 21 },
  tUser:    { color: '#fff' },
  tAgent:   { color: C.text },
  foot:     { flexDirection: 'row', alignItems: 'center', marginTop: 4, justifyContent: 'flex-end' },
  time:     { fontSize: 9.5, color: '#9CA3AF' },
  timeU:    { color: 'rgba(255,255,255,0.58)' },
  retryBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, marginLeft: 4 },
  retryTxt: { fontSize: 10, color: '#fff', fontWeight: '600' },
});

// ─── Quick Chips ──────────────────────────────────────────────────────────────
const CHIPS = [
  { icon: 'people-outline',        label: 'Qualify a Lead'    },
  { icon: 'call-outline',          label: 'Follow-up Script'  },
  { icon: 'home-outline',          label: 'Find Property'     },
  { icon: 'document-text-outline', label: 'Handle Objections' },
];

// ─── Pulse Orb (hero mode) ────────────────────────────────────────────────────
function PulseOrb({ mic, speaking }: { mic: MicState; speaking: boolean }) {
  const rings = [useRef(new Animated.Value(1)).current, useRef(new Animated.Value(1)).current, useRef(new Animated.Value(1)).current];
  const active = mic === 'listening' || speaking;
  const col    = speaking ? C.green : mic === 'listening' ? C.red : C.blue;

  useEffect(() => {
    if (!active) { rings.forEach(r => r.setValue(1)); return; }
    const anims = rings.map((r, i) => Animated.loop(Animated.sequence([
      Animated.delay(i * 260),
      Animated.timing(r, { toValue: speaking ? 2.3 : 1.95, duration: 700, easing: Easing.out(Easing.ease), useNativeDriver: true }),
      Animated.timing(r, { toValue: 1, duration: 700, easing: Easing.in(Easing.ease), useNativeDriver: true }),
    ])));
    anims.forEach(a => a.start());
    return () => anims.forEach(a => a.stop());
  }, [active, speaking]);

  return (
    <View style={oS.wrap}>
      {rings.map((r, i) => (
        <Animated.View key={i} style={[oS.ring, { width: 72 + i * 28, height: 72 + i * 28, borderRadius: (72 + i * 28) / 2, backgroundColor: col + ['26', '14', '08'][i], transform: [{ scale: r }] }]} />
      ))}
      <View style={[oS.core, { backgroundColor: col, shadowColor: col }]}>
        <Ionicons name={speaking ? 'volume-high' : mic === 'listening' ? 'mic' : 'sparkles'} size={27} color="#fff" />
      </View>
    </View>
  );
}
const oS = StyleSheet.create({
  wrap: { width: 148, height: 148, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute' },
  core: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', elevation: 14, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.45, shadowRadius: 14 },
});

// ─── More Menu ────────────────────────────────────────────────────────────────
function MoreMenu({ visible, onClose, onCopyAll, onNewChat }: { visible: boolean; onClose: () => void; onCopyAll: () => void; onNewChat: () => void }) {
  const items = [
    { icon: 'copy-outline',         label: 'Copy entire chat', action: onCopyAll },
    { icon: 'share-social-outline', label: 'Share chat',       action: onCopyAll },
    { icon: 'add-circle-outline',   label: 'New conversation', action: onNewChat },
  ];
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <Pressable style={mmS.backdrop} onPress={onClose}>
        <View style={mmS.menu}>
          {items.map((it, i) => (
            <TouchableOpacity key={i} style={[mmS.item, i < items.length - 1 && mmS.border]} onPress={() => { it.action(); onClose(); }}>
              <Ionicons name={it.icon as any} size={17} color={C.blue} />
              <Text style={mmS.txt}>{it.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </Pressable>
    </Modal>
  );
}
const mmS = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.28)' },
  menu:     { position: 'absolute', top: 62, right: 12, backgroundColor: C.white, borderRadius: 14, elevation: 14, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, minWidth: 196 },
  item:     { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 14 },
  border:   { borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  txt:      { fontSize: 14, color: C.text, fontWeight: '500' },
});

// ─── Main Screen ──────────────────────────────────────────────────────────────
export default function AgentScreen() {
  const navigation = useNavigation<any>();
  const insets     = useSafeAreaInsets();
  const listRef    = useRef<FlatList>(null);

  const [showEntry, setShowEntry] = useState(true);
  const [heroPlay,  setHeroPlay]  = useState(false);
  const revealHero = useCallback(() => setHeroPlay(true), []);
  const finishEntry = useCallback(() => setShowEntry(false), []);
  const [msgs,      setMsgs]      = useState<Msg[]>([WELCOME]);
  const [inputText, setInputText] = useState('');
  const [thinking,  setThinking]  = useState(false);
  const [orbMode,   setOrbMode]   = useState(true);
  const [micState,  setMicState]  = useState<MicState>('idle');
  const [speaking,  setSpeaking]  = useState(false);
  const [liveText,  setLiveText]  = useState('');
  const [isMuted,   setIsMuted]   = useState(false);
  const [showMore,  setShowMore]  = useState(false);
  const [propReqCount, setPropReqCount] = useState(0);

  const abortRef = useRef<AbortController | null>(null);

  // ── Fetch pending property requests count ─────────────────────────────────
  useFocusEffect(
    useCallback(() => {
      axiosInstance.get('/property-requests?status=pending')
        .then((res) => {
          const payload = res.data;
          const rows = Array.isArray(payload)
            ? payload
            : (payload?.data ?? payload?.requests ?? payload?.items ?? []);
          const pending = Array.isArray(rows)
            ? rows.filter((r: any) => String(r.status ?? '').toLowerCase() === 'pending').length
            : 0;
          setPropReqCount(pending);
        })
        .catch(() => setPropReqCount(0));
    }, [])
  );

  // ── Speech events ─────────────────────────────────────────────────────────
  useSpeechRecognitionEvent('result', (event) => {
    const text = event.results?.[0]?.transcript ?? '';
    if (event.isFinal) {
      if (text.trim()) { setInputText(text); setLiveText(''); setMicState('processing'); sendToWebhook(text); }
      else { setMicState('idle'); setLiveText(''); }
    } else { setLiveText(text); setInputText(text); }
  });
  useSpeechRecognitionEvent('error', (event) => {
    setMicState('idle'); setLiveText('');
    if (event.error !== 'aborted' && event.error !== 'no-speech')
      Toast.show({ type: 'error', text1: 'Voice error', text2: event.message ?? 'Please try again.', position: 'top' });
  });
  useSpeechRecognitionEvent('end', () => { setMicState(p => p === 'listening' ? 'idle' : p); });

  // ── Auto-mic restart after TTS ends (ChatGPT-style) ──────────────────────
  const autoRestartMic = useCallback(async () => {
    // Only auto-restart if we were in voice flow (not mid-typing / processing)
    try {
      const { granted } = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!granted) return;
      setLiveText(''); setInputText(''); setMicState('listening');
      Vibration.vibrate(20);
      ExpoSpeechRecognitionModule.start({ lang: 'en-US', interimResults: true, continuous: false });
    } catch { /* silent — user can tap mic manually */ }
  }, []);

  // ── TTS ───────────────────────────────────────────────────────────────────
  const speakText = useCallback(async (text: string) => {
    if (isMuted) return;
    const isSp = await Speech.isSpeakingAsync();
    if (isSp) { Speech.stop(); setSpeaking(false); return; }
    setSpeaking(true);
    Speech.speak(text, {
      language: 'hi-IN', pitch: 1.10, rate: 0.92,
      onDone: () => {
        setSpeaking(false);
        // Auto-reopen mic when speech finishes — like ChatGPT voice mode
        autoRestartMic();
      },
      onError: () => setSpeaking(false),
      onStopped: () => setSpeaking(false),
    });
  }, [isMuted, autoRestartMic]);

  // ── Stop ──────────────────────────────────────────────────────────────────
  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    Speech.stop(); setSpeaking(false); setThinking(false); setMicState('idle');
    ExpoSpeechRecognitionModule.abort(); setLiveText('');
    Toast.show({ type: 'info', text1: 'Stopped', text2: 'Request cancelled.', position: 'top' });
  }, []);

  // ── Webhook ───────────────────────────────────────────────────────────────
  const sendToWebhook = useCallback(async (text: string) => {
    if (!text.trim()) { setMicState('idle'); return; }
    if (orbMode) setOrbMode(false);
    Vibration.vibrate(22);
    const userMsg: Msg = { id: `u${Date.now()}`, role: 'user', text: text.trim(), ts: new Date(), status: 'sending' };
    setMsgs(prev => [...prev, userMsg]);
    setInputText(''); setThinking(true);
    abortRef.current = new AbortController();
    try {
      // axiosInstance automatically attaches the logged-in user's JWT.
      // Override its normal 10s timeout because AI responses can take longer;
      // the extra backend hop adds very little latency compared with model time.
      const response = await axiosInstance.post('/riva/chat', {
        sessionId: SESSION_ID,
        message: text.trim(),
      }, {
        timeout: 65000,
        signal: abortRef.current.signal,
      });
      const data = response.data;
      const reply = data?.reply || data?.output || data?.message || data?.text || 'No response received.';
      setMsgs(prev => prev.map(m => m.id === userMsg.id ? { ...m, status: 'sent' } : m));
      const rawList = data?.properties ?? data?.results ?? data?.listings;
      const properties: PropertyItem[] | undefined = Array.isArray(rawList) && rawList.length
        ? rawList.map(normalizeProperty) : undefined;
      const suggestions: string[] | undefined = Array.isArray(data?.suggestions) && data.suggestions.length
        ? data.suggestions : properties ? DEFAULT_SUGGESTIONS : undefined;
      const agentMsg: Msg = { id: `a${Date.now()}`, role: 'agent', text: reply, ts: new Date(), status: 'sent', property: data?.property ?? undefined, properties, suggestions };
      setMsgs(prev => [...prev, agentMsg]);
      speakText(reply);
    } catch (err: any) {
      if (err.name === 'AbortError') return;
      setMsgs(prev => prev.map(m => m.id === userMsg.id ? { ...m, status: 'error' } : m));
      Toast.show({ type: 'error', text1: 'Agent unavailable', text2: err.response?.data?.message || (err.code === 'ECONNABORTED' ? 'Riva is taking longer than usual. Please retry.' : err.message || 'Please try again.'), position: 'top' });
    } finally { setThinking(false); setMicState('idle'); }
  }, [orbMode, speakText]);

  const handleRetry = useCallback((msg: Msg) => { setMsgs(p => p.filter(m => m.id !== msg.id)); sendToWebhook(msg.text); }, [sendToWebhook]);
  const handleCopy  = useCallback((text: string) => { Clipboard.setString(text); Toast.show({ type: 'success', text1: 'Copied!', position: 'top' }); }, []);
  const handleCopyAll = useCallback(() => {
    Clipboard.setString(msgs.map(m => `[${m.role === 'user' ? 'You' : 'Riva Bot'}] ${m.text}`).join('\n\n'));
    Toast.show({ type: 'success', text1: 'Chat copied!', position: 'top' });
  }, [msgs]);
  const handleNewChat = useCallback(() => {
    abortRef.current?.abort(); Speech.stop(); setSpeaking(false); ExpoSpeechRecognitionModule.abort();
    setMsgs([WELCOME]); setOrbMode(true); setThinking(false); setMicState('idle'); setInputText(''); setLiveText('');
  }, []);

  const handleMic = useCallback(async () => {
    if (micState === 'listening') { ExpoSpeechRecognitionModule.stop(); return; }
    if (micState === 'processing' || thinking) return;
    const { granted } = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!granted) { Toast.show({ type: 'error', text1: 'Mic permission denied', position: 'top' }); return; }
    try {
      Speech.stop(); setSpeaking(false); setLiveText(''); setInputText(''); setMicState('listening');
      if (orbMode) setOrbMode(false);
      Vibration.vibrate(40);
      ExpoSpeechRecognitionModule.start({ lang: 'en-US', interimResults: true, continuous: false });
    } catch (err: any) { setMicState('idle'); Toast.show({ type: 'error', text1: 'Mic start failed', text2: err.message, position: 'top' }); }
  }, [micState, thinking, orbMode]);

  const handleOpenProperty = useCallback((p: PropertyItem) => {
    navigation.navigate(PROPERTY_DETAIL_ROUTE, { propertyId: p.id, id: p.id });
  }, [navigation]);


  const scrollBottom = useCallback(() => { setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80); }, []);
  useEffect(() => { scrollBottom(); }, [msgs, thinking]);

  const micIcon  = micState === 'listening' ? 'stop-circle'      : micState === 'processing' ? 'hourglass-outline' : 'mic';
  const micColor = micState === 'listening' ? C.red              : micState === 'processing' ? C.amber             : C.blue;
  const statusLabel =
    speaking                  ? 'Speaking…'   :
    micState === 'listening'  ? 'Listening…'  :
    micState === 'processing' ? 'Processing…' : 'Property Assistant';
  const statusColor = speaking ? C.amber : micState === 'listening' ? C.red : C.green;
  const isActive = thinking || micState !== 'idle';

  return (
    <View style={{ flex: 1 }}>
      <SafeAreaView style={s.safe} edges={['top', 'left', 'right']}>
        <StatusBar barStyle="dark-content" backgroundColor={C.white} />

        {/* ── Header ── */}
        <View style={hd.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn}>
            <Ionicons name="arrow-back" size={22} color={C.ink} />
          </TouchableOpacity>
          <View style={hd.av}><RivaPortrait size={38} /></View>
          <View style={s.hInfo}>
            <Text style={hd.name}>Riva AI</Text>
            <View style={s.hStatusRow}>
              <View style={[s.sDot, { backgroundColor: statusColor }]} />
              <Text style={hd.status} numberOfLines={1}>{statusLabel}</Text>
            </View>
          </View>
          <View style={s.hActions}>
            <TouchableOpacity style={s.hBtn} onPress={() => navigation.navigate('PropertyRequests')}>
              <Ionicons name="clipboard-outline" size={21} color={C.ink} />
              {propReqCount > 0 && (
                <View style={[s.badge, { borderColor: C.white }]}>
                  <Text style={s.badgeText}>{propReqCount > 99 ? '99+' : propReqCount}</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={s.hBtn} onPress={() => {
              setIsMuted(m => { const n = !m; if (n) Speech.stop(); Toast.show({ type: 'info', text1: n ? '🔇 Muted' : '🔊 Unmuted', position: 'top' }); return n; });
            }}>
              <Ionicons name={isMuted ? 'volume-mute' : 'volume-high-outline'} size={21} color={C.ink} />
            </TouchableOpacity>
            {isActive && (
              <TouchableOpacity style={[s.hBtn, s.stopBtn]} onPress={handleStop}>
                <Ionicons name="stop-circle-outline" size={21} color={C.red} />
              </TouchableOpacity>
            )}
            <TouchableOpacity style={s.hBtn} onPress={() => setShowMore(true)}>
              <Ionicons name="ellipsis-vertical" size={21} color={C.ink} />
            </TouchableOpacity>
          </View>
        </View>

        <KeyboardSafeView style={{ flex: 1 }}>

          {/* ── Orb hero or Chat list ── */}
          {orbMode ? (
            <HeroPlayCtx.Provider value={heroPlay}>
              <Hero onAction={sendToWebhook} disabled={thinking || micState !== "idle"} />
            </HeroPlayCtx.Provider>
          ) : (
            <FlatList removeClippedSubviews windowSize={7} initialNumToRender={10} maxToRenderPerBatch={8}
              ref={listRef}
              data={msgs}
              keyExtractor={m => m.id}
              renderItem={({ item }) => <Bubble msg={item} onSpeak={speakText} onRetry={handleRetry} onCopy={handleCopy} isMuted={isMuted} onReply={sendToWebhook} onOpen={handleOpenProperty} />}
              contentContainerStyle={{ paddingTop: 12, paddingBottom: 6 }}
              ListFooterComponent={(thinking || micState === 'processing') ? <TypingDots /> : null}
              showsVerticalScrollIndicator={false}
              onContentSizeChange={scrollBottom}
              style={{ backgroundColor: C.chatBg }}
            />
          )}

          {/* ── Input Bar ── */}
          <View style={[s.bar, { paddingBottom: insets.bottom + 6 }]}>
            {micState === 'listening' && (
              <View style={s.liveBanner}>
                <View style={s.liveDot} />
                <Text style={s.liveTxt} numberOfLines={2}>{liveText || 'Listening…'}</Text>
                <TouchableOpacity onPress={() => ExpoSpeechRecognitionModule.stop()} style={s.liveStop}>
                  <Ionicons name="stop" size={12} color={C.red} />
                </TouchableOpacity>
              </View>
            )}
            <View style={s.inputRow}>
              <TouchableOpacity style={[s.micBtn, { borderColor: micColor, backgroundColor: micColor + '18' }]} onPress={handleMic} disabled={micState === 'processing' || thinking} activeOpacity={0.75}>
                {micState === 'processing'
                  ? <ActivityIndicator size="small" color={micColor} />
                  : <Ionicons name={micIcon as any} size={21} color={micColor} />}
              </TouchableOpacity>
              <View style={s.inputWrap}>
                <TextInput
                  style={s.input} placeholder="Type a message…" placeholderTextColor="#9CA3AF"
                  value={inputText} onChangeText={setInputText} multiline maxLength={1000}
                  editable={micState === 'idle' && !thinking}
                />
                {thinking
                  ? <ActivityIndicator size="small" color={C.blue} style={{ marginRight: 8 }} />
                  : <TouchableOpacity style={[s.sendBtn, { backgroundColor: inputText.trim() ? C.blue : C.border }]} onPress={() => sendToWebhook(inputText)} disabled={!inputText.trim() || micState !== 'idle' || thinking} activeOpacity={0.8}>
                      <Ionicons name="send" size={15} color="#fff" />
                    </TouchableOpacity>
                }
              </View>
            </View>
            <Text style={s.powered}>Powered by Riva AI · Property Assistant</Text>
          </View>

        </KeyboardSafeView>
      </SafeAreaView>

      {/* Opening animation */}
      {showEntry && <EntryOverlay onReveal={revealHero} onDone={finishEntry} />}

      {/* More menu */}
      <MoreMenu visible={showMore} onClose={() => setShowMore(false)} onCopyAll={handleCopyAll} onNewChat={() => { handleNewChat(); setShowMore(false); }} />
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe:       { flex: 1, backgroundColor: C.white },
  header:     { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 11, gap: 9 },
  backBtn:    { padding: 5 },
  hAv:        { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 2, borderColor: 'rgba(255,255,255,0.38)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  hInfo:      { flex: 1, minWidth: 0 },
  hName:      { fontSize: 15, fontWeight: '700', color: '#fff' },
  hStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  sDot:       { width: 6, height: 6, borderRadius: 3 },
  sText:      { fontSize: 10, color: 'rgba(255,255,255,0.8)', flex: 1 },
  hActions:   { flexDirection: 'row', alignItems: 'center', gap: 2 },
  hBtn:       { padding: 7, position: 'relative' },
  badge:      { position: 'absolute', top: 3, right: 3, backgroundColor: '#EF4444', borderRadius: 9, minWidth: 16, height: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, borderWidth: 1.5, borderColor: C.gradA },
  badgeText:  { color: '#fff', fontSize: 9, fontWeight: '800', lineHeight: 12 },
  stopBtn:    { backgroundColor: 'rgba(239,68,68,0.25)', borderRadius: 16, paddingHorizontal: 7 },
  hero:       { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingBottom: 16, backgroundColor: C.chatBg },
  heroTitle:  { fontSize: 21, fontWeight: '800', color: C.text, marginTop: 20, letterSpacing: 0.2 },
  heroSub:    { fontSize: 14, color: '#6B7280', textAlign: 'center', marginTop: 7, lineHeight: 22 },
  chips:      { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 22, justifyContent: 'center' },
  chip:       { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.white, borderRadius: 22, paddingHorizontal: 13, paddingVertical: 8, borderWidth: 1, borderColor: C.cardBorder, elevation: 2, shadowColor: C.blue, shadowOpacity: 0.08, shadowRadius: 5, shadowOffset: { width: 0, height: 2 } },
  chipTxt:    { fontSize: 12.5, color: C.text, fontWeight: '500' },
  bar:        { backgroundColor: C.white, borderTopWidth: 1, borderTopColor: '#E8EEF9', paddingTop: 9, paddingHorizontal: 10, elevation: 8, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: -2 } },
  liveBanner: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#FEF2F2', borderRadius: 10, paddingHorizontal: 11, paddingVertical: 7, marginBottom: 8, borderWidth: 1, borderColor: '#FECACA' },
  liveDot:    { width: 7, height: 7, borderRadius: 4, backgroundColor: C.red },
  liveTxt:    { flex: 1, fontSize: 12.5, color: '#DC2626', fontWeight: '500' },
  liveStop:   { padding: 4, backgroundColor: '#FEE2E2', borderRadius: 7 },
  inputRow:   { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  micBtn:     { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  inputWrap:  { flex: 1, flexDirection: 'row', alignItems: 'flex-end', backgroundColor: '#F5F7FA', borderRadius: 24, borderWidth: 1, borderColor: '#E0F2FE', paddingLeft: 13, paddingRight: 6, paddingVertical: 5 },
  input:      { flex: 1, fontSize: 14.5, color: C.text, maxHeight: 100, paddingVertical: 4, paddingRight: 6 },
  sendBtn:    { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  powered:    { textAlign: 'center', fontSize: 9.5, color: '#9CA3AF', marginTop: 5, marginBottom: 1 },
});


// ─── Light header ─────────────────────────────────────────────────────────────
const hd = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 10, gap: 8, backgroundColor: C.white, borderBottomWidth: 1, borderBottomColor: '#E8EEF9' },
  av:     { width: 38, height: 38, borderRadius: 19, backgroundColor: '#EAF1FF', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  name:   { fontSize: 16, fontWeight: '800', color: C.ink },
  status: { fontSize: 11, color: '#6B7280', flex: 1 },
});