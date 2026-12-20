import React from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { playUi } from '../platform/uiSound.js';
import { StarField } from './StarField.js';

/** One visual language for every screen: deep-space #080b13, dark glass, rose primary, gold accents. */
export const ui = {
  bgDeep: '#080b13',
  bgMid: '#101626',
  gold: '#f4c462',
  goldDeep: '#ec2f6b',
  goldEdge: '#b3194c',
  pink: '#ff4f87',
  pinkDeep: '#b3194c',
  cyan: '#6fe3ff',
  cream: '#f6f8fd',
  dim: '#a5b1ca',
  muted: '#7886a3',
  danger: '#ff5c72',
  warn: '#ff8c6b',
  glass: 'rgba(16, 21, 35, 0.72)',
  glassSoft: 'rgba(16, 21, 35, 0.62)',
  glassStrong: 'rgba(14, 18, 31, 0.92)',
  line: 'rgba(255, 255, 255, 0.14)',
  lineSoft: 'rgba(255, 255, 255, 0.10)',
  ok: '#5ee6b8',
  star: '#ffd773',
} as const;

const raisedShadow = {
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.45,
  shadowRadius: 8,
  elevation: 8,
} as const;

export interface ScreenProps {
  readonly variant: 'home' | 'map' | 'play';
  readonly children: React.ReactNode;
}

export const Screen: React.FC<ScreenProps> = ({ variant, children }) => {
  const inset = useSafeAreaInsets();
  return (
    <Backdrop variant={variant}>
      <View
        style={[
          s.screen,
          {
            paddingTop: Math.max(inset.top, 12),
            paddingBottom: Math.max(inset.bottom, 12),
            paddingLeft: Math.max(inset.left, 18),
            paddingRight: Math.max(inset.right, 18),
          },
        ]}
      >
        {children}
      </View>
    </Backdrop>
  );
};

const Backdrop: React.FC<{ readonly variant: ScreenProps['variant']; readonly children: React.ReactNode }> = ({
  variant,
  children,
}) => (
  <View style={[s.flex, { backgroundColor: ui.bgDeep }]}>
    {variant !== 'play' ? <StarField seed={variant === 'home' ? 4219 : 7391} /> : null}
    {children}
  </View>
);

export interface PillProps {
  readonly glyph: string;
  readonly value: string;
  readonly suffix?: string;
  readonly color?: string;
  readonly testID?: string;
}

export const Pill: React.FC<PillProps> = ({ glyph, value, suffix, color = ui.gold, testID }) => (
  <View style={s.pill} testID={testID}>
    <Text style={[s.pillGlyph, { color }]}>{glyph}</Text>
    <Text style={s.pillText}>
      {value}
      {suffix ? <Text style={s.pillSuffix}>{suffix}</Text> : null}
    </Text>
  </View>
);

export interface TopBarProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly onBack?: () => void;
  readonly backTestID?: string;
  readonly right?: React.ReactNode;
}

export const TopBar: React.FC<TopBarProps> = ({ title, subtitle, onBack, backTestID, right }) => (
  <View style={s.topBar}>
    {onBack ? (
      <Pressable
        onPress={() => {
          playUi('ui_tap');
          onBack();
        }}
        style={({ pressed }) => [s.roundBack, pressed && s.pressed]}
        testID={backTestID}
        hitSlop={8}
      >
        <Text style={s.backGlyph}>{'\u2039'}</Text>
      </Pressable>
    ) : null}
    <View style={s.titleWrap}>
      <Text style={s.topTitle} numberOfLines={1}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={s.topSub} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
    </View>
    <View style={s.topRight}>{right}</View>
  </View>
);

export interface ButtonProps {
  readonly label: string;
  readonly onPress: () => void;
  readonly sub?: string;
  readonly glyph?: string;
  readonly testID?: string;
  readonly disabled?: boolean;
  readonly style?: StyleProp<ViewStyle>;
}

export const GoldButton: React.FC<ButtonProps> = ({ label, sub, glyph, onPress, testID, disabled, style }) => (
  <Pressable
    onPress={() => {
      playUi('ui_tap');
      onPress();
    }}
    disabled={disabled}
    testID={testID}
    style={({ pressed }) => [s.goldWrap, pressed && s.pressed, disabled && s.disabled, style]}
  >
    <LinearGradient colors={['#ff4f87', '#ec2f6b', '#c91d56']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.gold}>
      {glyph ? <Text style={s.goldGlyph}>{glyph}</Text> : null}
      <View>
        <Text style={s.goldText}>{label}</Text>
        {sub ? <Text style={s.goldSub}>{sub}</Text> : null}
      </View>
    </LinearGradient>
  </Pressable>
);

export const GlassButton: React.FC<ButtonProps & { readonly tone?: 'normal' | 'danger' }> = ({
  label,
  glyph,
  onPress,
  testID,
  disabled,
  style,
  tone = 'normal',
}) => (
  <Pressable
    onPress={() => {
      playUi('ui_tap');
      onPress();
    }}
    disabled={disabled}
    testID={testID}
    style={({ pressed }) => [s.glassBtn, tone === 'danger' && s.glassDanger, pressed && s.pressed, disabled && s.disabled, style]}
  >
    {glyph ? <Text style={[s.glassGlyph, tone === 'danger' && { color: ui.danger }]}>{glyph}</Text> : null}
    <Text style={[s.glassText, tone === 'danger' && { color: ui.danger }]}>{label}</Text>
  </Pressable>
);

export interface IconBtnProps {
  readonly glyph: string;
  readonly label: string;
  readonly onPress: () => void;
  readonly testID?: string;
  readonly disabled?: boolean;
  readonly accent?: boolean;
  readonly size?: number;
}

/** Square raised button with a big glyph and a small caption underneath. */
export const IconBtn: React.FC<IconBtnProps> = ({ glyph, label, onPress, testID, disabled, accent, size = 64 }) => (
  <Pressable
    onPress={() => {
      playUi('ui_tap');
      onPress();
    }}
    disabled={disabled}
    testID={testID}
    style={({ pressed }) => [
      s.iconBtn,
      { width: size, height: size },
      accent && s.iconAccent,
      pressed && s.pressed,
      disabled && s.disabled,
    ]}
  >
    <Text style={[s.iconGlyph, accent && { color: '#ffffff' }]}>{glyph}</Text>
    <Text style={[s.iconLabel, accent && { color: '#ffffff' }]}>{label}</Text>
  </Pressable>
);

export const Stars: React.FC<{ readonly count: number; readonly size?: number; readonly elevatedCenter?: boolean }> = ({
  count,
  size = 16,
  elevatedCenter = false,
}) => (
  <View style={s.starRow}>
    {[1, 2, 3].map((i) => (
      <Text
        key={i}
        style={[
          { fontSize: size, color: i <= count ? ui.star : 'rgba(255,255,255,0.18)' },
          elevatedCenter && i === 2 ? { marginTop: -Math.round(size * 0.18) } : null,
        ]}
      >
        {'\u2605'}
      </Text>
    ))}
  </View>
);

export const Panel: React.FC<{ readonly style?: StyleProp<ViewStyle>; readonly children: React.ReactNode }> = ({
  style,
  children,
}) => <View style={[s.panel, style]}>{children}</View>;

export interface DialogProps {
  readonly visible: boolean;
  readonly title: string;
  readonly kicker?: string;
  readonly testID?: string;
  readonly maxWidth?: number;
  readonly onRequestClose?: () => void;
  readonly children: React.ReactNode;
}

export const Dialog: React.FC<DialogProps> = ({ visible, title, kicker, testID, maxWidth = 440, onRequestClose, children }) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onRequestClose} supportedOrientations={['landscape']}>
    <View style={s.backdrop}>
      <View style={[s.dialog, { maxWidth }]} testID={testID}>
        {kicker ? <Text style={s.dialogKicker}>{kicker}</Text> : null}
        {title ? <Text style={s.dialogTitle}>{title}</Text> : null}
        {children}
      </View>
    </View>
  </Modal>
);

export const ProgressBar: React.FC<{ readonly ratio: number; readonly color?: string; readonly height?: number }> = ({
  ratio,
  color = '#ec2f6b',
  height = 5,
}) => (
  <View style={[s.barTrack, { height, borderRadius: height / 2 }]}>
    <View
      style={[
        s.barFill,
        {
          height,
          borderRadius: height / 2,
          width: `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%`,
          backgroundColor: color,
        },
      ]}
    />
  </View>
);

const s = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1 },
  pressed: { transform: [{ translateY: 1 }], opacity: 0.92 },
  disabled: { opacity: 0.4 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 21, 35, 0.66)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.11)',
    minHeight: 38,
    paddingVertical: 5,
    paddingHorizontal: 13,
    ...raisedShadow,
  },
  pillGlyph: { fontSize: 14, fontWeight: '900' },
  pillText: { color: ui.cream, fontSize: 13.5, fontWeight: '700' },
  pillSuffix: { color: ui.muted, fontSize: 12.5, fontWeight: '600' },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  roundBack: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: ui.glass,
    borderWidth: 1,
    borderColor: ui.line,
    alignItems: 'center',
    justifyContent: 'center',
    ...raisedShadow,
  },
  backGlyph: { color: ui.dim, fontSize: 28, fontWeight: '900', marginTop: -4 },
  titleWrap: { flex: 1 },
  topTitle: { color: ui.cream, fontSize: 21, fontWeight: '700', letterSpacing: -0.4 },
  topSub: { color: ui.muted, fontSize: 12, fontWeight: '600', letterSpacing: 0.3 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  goldWrap: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 178, 204, 0.48)',
    shadowColor: '#ec2f6b',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.42,
    shadowRadius: 14,
    elevation: 8,
  },
  gold: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 999,
    minHeight: 44,
    paddingVertical: 9,
    paddingHorizontal: 22,
  },
  goldGlyph: { color: '#ffffff', fontSize: 16, fontWeight: '900' },
  goldText: { color: '#ffffff', fontSize: 15, fontWeight: '800', letterSpacing: 0.3, textAlign: 'center' },
  goldSub: { color: 'rgba(255,255,255,0.82)', fontSize: 11.5, fontWeight: '600', letterSpacing: 0.2, textAlign: 'center' },
  glassBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: 'rgba(16, 21, 35, 0.72)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    minHeight: 42,
    paddingVertical: 8,
    paddingHorizontal: 16,
    ...raisedShadow,
  },
  glassDanger: { borderColor: 'rgba(255,84,112,0.5)' },
  glassGlyph: { color: ui.dim, fontSize: 14, fontWeight: '700' },
  glassText: { color: ui.cream, fontSize: 13, fontWeight: '700', letterSpacing: 0.2 },
  iconBtn: {
    backgroundColor: ui.glass,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ui.line,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    ...raisedShadow,
  },
  iconAccent: { backgroundColor: '#ec2f6b', borderColor: 'rgba(255,178,204,0.55)' },
  iconGlyph: { color: ui.cream, fontSize: 24, fontWeight: '900' },
  iconLabel: { color: ui.dim, fontSize: 10, fontWeight: '700', letterSpacing: 0.3 },
  starRow: { flexDirection: 'row', gap: 3, alignItems: 'center' },
  panel: {
    backgroundColor: ui.glass,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: ui.lineSoft,
    padding: 14,
    ...raisedShadow,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(6, 9, 16, 0.72)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  dialog: {
    width: '100%',
    backgroundColor: 'rgba(14, 18, 31, 0.94)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    padding: 18,
    gap: 12,
    ...raisedShadow,
  },
  dialogKicker: { color: ui.pink, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.1, textAlign: 'center' },
  dialogTitle: { color: ui.cream, fontSize: 20, fontWeight: '700', letterSpacing: -0.3, textAlign: 'center' },
  barTrack: { height: 5, borderRadius: 2.5, backgroundColor: 'rgba(255,255,255,0.09)', overflow: 'hidden' },
  barFill: { height: 5, borderRadius: 2.5 },
});
