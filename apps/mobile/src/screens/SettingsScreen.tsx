import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { GlassButton, Panel, Screen, ui } from '../ui/kit.js';
import { playUi } from '../platform/uiSound.js';
import { DELETE_CONFIRMATION_KEYWORD, canConfirmAccountDeletion } from '../telemetry/accountDeletion.js';
import type { Prefs } from '../storage/prefs.js';

export { DELETE_CONFIRMATION_KEYWORD, canConfirmAccountDeletion };

export interface SettingsScreenProps {
  readonly analyticsConsent: boolean;
  readonly isGuest: boolean;
  readonly soundEnabled: boolean;
  readonly prefs?: Prefs;
  readonly version?: string;
  readonly onToggleSound: (enabled: boolean) => void;
  readonly onTogglePref?: (key: keyof Prefs, value: boolean) => void;
  readonly onToggleAnalytics: (enabled: boolean) => void;
  readonly onRestorePurchases: () => void;
  readonly onLinkAccount: () => void;
  readonly onOpenPrivacy?: () => void;
  readonly onOpenTerms?: () => void;
  readonly onConfirmDeleteAccount: (confirmation: typeof DELETE_CONFIRMATION_KEYWORD) => void;
  readonly onBack: () => void;
}

const Switch: React.FC<{ readonly on: boolean }> = ({ on }) => (
  <View style={[s.track, on && s.trackOn]}>
    <View style={[s.thumb, on && s.thumbOn]} />
  </View>
);

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  analyticsConsent,
  isGuest,
  soundEnabled,
  prefs = { music: true, haptics: true, reducedMotion: false },
  version = '1.0.0',
  onToggleSound,
  onTogglePref,
  onToggleAnalytics,
  onRestorePurchases,
  onLinkAccount,
  onOpenPrivacy,
  onOpenTerms,
  onConfirmDeleteAccount,
  onBack,
}) => {
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const canDelete = canConfirmAccountDeletion(typed);

  const close = (): void => {
    setDeleteOpen(false);
    setTyped('');
  };

  const toggle = (on: boolean, set: (v: boolean) => void): void => {
    playUi(on ? 'toggle_off' : 'toggle_on');
    set(!on);
  };

  const Row: React.FC<{ glyph: string; title: string; hint: string; on: boolean; onPress: () => void; testID: string }> = ({
    glyph,
    title,
    hint,
    on,
    onPress,
    testID,
  }) => (
    <Pressable onPress={onPress} testID={testID} style={s.row} accessibilityRole="switch" accessibilityState={{ checked: on }}>
      <View style={s.icon}><Text style={s.iconGlyph}>{glyph}</Text></View>
      <View style={s.flex}>
        <Text style={s.rowTitle} numberOfLines={1}>{title}</Text>
        <Text style={s.rowHint} numberOfLines={1}>{hint}</Text>
      </View>
      <Switch on={on} />
    </Pressable>
  );

  return (
    <Screen variant="map">
      <View style={s.top}>
        <Pressable onPress={() => { playUi('ui_tap'); onBack(); }} style={s.back} testID="settings-back">
          <Text style={s.backGlyph}>{'\u2039'}</Text>
          <Text style={s.backText}>Back</Text>
        </Pressable>
        <Text style={s.title}>Settings</Text>
        <View style={s.flex} />
        <View style={s.meta}>
          <Pressable onPress={onOpenPrivacy} testID="settings-privacy"><Text style={s.link}>Privacy policy</Text></Pressable>
          <Text style={s.dot}>{'\u00b7'}</Text>
          <Pressable onPress={onOpenTerms} testID="settings-terms"><Text style={s.link}>Terms of use</Text></Pressable>
          <Text style={s.dot}>{'\u00b7'}</Text>
          <Text style={s.ver}>Version {version}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={s.cols} showsVerticalScrollIndicator={false}>
        <Panel style={s.left}>
          <Row glyph={'\u{1F50A}'} title="Sound effects" hint="Subtle tile rolls and chimes" on={soundEnabled} onPress={() => toggle(soundEnabled, onToggleSound)} testID="settings-sound-toggle" />
          <Row glyph={'\u266B'} title="Music" hint="Calm ambient soundtrack" on={prefs.music} onPress={() => toggle(prefs.music, (v) => onTogglePref?.('music', v))} testID="settings-music-toggle" />
          <Row glyph={'\u{1F4F3}'} title="Haptics" hint="Gentle vibration on moves" on={prefs.haptics} onPress={() => toggle(prefs.haptics, (v) => onTogglePref?.('haptics', v))} testID="settings-haptics-toggle" />
          <Row glyph={'\u25CE'} title="Reduced motion" hint="Calmer transitions and static sky" on={prefs.reducedMotion} onPress={() => toggle(prefs.reducedMotion, (v) => onTogglePref?.('reducedMotion', v))} testID="settings-motion-toggle" />
          <Row glyph={'\u2581'} title="Share anonymous analytics" hint="Improves levels · No personal data" on={analyticsConsent} onPress={() => toggle(analyticsConsent, onToggleAnalytics)} testID="settings-analytics-toggle" />
        </Panel>

        <View style={s.right}>
          <Panel style={s.account}>
            {isGuest ? (
              <View style={s.block}>
                <Text style={s.rowTitle}>Link account</Text>
                <Text style={s.rowHint}>Keep your progress on a new phone</Text>
                <View style={s.providers}>
                  {Platform.OS === 'ios' ? <GlassButton label="Apple" onPress={onLinkAccount} testID="settings-link-account" style={s.flex} /> : null}
                  {Platform.OS !== 'ios' ? <GlassButton label="Google" onPress={onLinkAccount} testID="settings-link-account" style={s.flex} /> : null}
                </View>
              </View>
            ) : null}
            <View style={s.restore}>
              <View style={s.flex}>
                <Text style={s.rowTitle}>Restore purchases</Text>
                <Text style={s.rowHint}>Recover themes or packs</Text>
              </View>
              <GlassButton label="Restore" onPress={onRestorePurchases} testID="settings-restore-purchases" />
            </View>
          </Panel>

          <View style={s.danger}>
            <View style={s.dangerIcon}><Text style={{ color: ui.danger, fontSize: 16, fontWeight: '800' }}>!</Text></View>
            <View style={s.flex}>
              <Text style={s.dangerTitle}>Delete account and data</Text>
              <Text style={s.dangerSub}>Permanently erases all data</Text>
            </View>
            <Pressable onPress={() => { playUi('ui_tap'); setDeleteOpen(true); }} style={s.dangerBtn} testID="settings-delete-open">
              <Text style={s.dangerBtnText}>Delete{'\u2026'}</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      {deleteOpen ? (
        <View style={s.backdrop} testID="delete-account-modal">
          <View style={s.modal}>
            <View style={s.mHead}>
              <View style={s.dangerIcon}><Text style={{ color: ui.danger, fontSize: 16, fontWeight: '800' }}>!</Text></View>
              <Text style={s.mTitle}>Delete account and data?</Text>
            </View>
            <Text style={s.mDesc}>This permanently erases your levels, stars, coins, and linked cloud account. This action cannot be undone.</Text>
            <View style={{ gap: 6 }}>
              <Text style={s.mLabel}>Type <Text style={s.code}>DELETE</Text> to confirm</Text>
              <TextInput
                value={typed}
                onChangeText={setTyped}
                placeholder="DELETE"
                placeholderTextColor={ui.muted}
                autoCapitalize="characters"
                autoCorrect={false}
                testID="delete-type-input"
                style={[s.input, canDelete && s.inputOk]}
              />
            </View>
            <View style={s.mActions}>
              <GlassButton label="Cancel" onPress={close} testID="delete-cancel" />
              <Pressable
                disabled={!canDelete}
                onPress={() => {
                  if (!canDelete) return;
                  playUi('delete_confirm');
                  close();
                  onConfirmDeleteAccount(DELETE_CONFIRMATION_KEYWORD);
                }}
                style={[s.solid, !canDelete && { opacity: 0.3 }]}
                testID="delete-account-confirm"
              >
                <Text style={s.solidText}>Delete Permanently</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}
    </Screen>
  );
};

const s = StyleSheet.create({
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 14, borderRadius: 999, backgroundColor: ui.glass, borderWidth: 1, borderColor: ui.line },
  backGlyph: { color: ui.dim, fontSize: 24, marginTop: -3 },
  backText: { color: ui.cream, fontSize: 13.5, fontWeight: '600' },
  title: { color: ui.cream, fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  link: { color: ui.dim, fontSize: 12, fontWeight: '500', paddingVertical: 8 },
  dot: { color: ui.muted, fontSize: 12 },
  ver: { color: ui.muted, fontSize: 12, fontWeight: '500' },
  cols: { flexDirection: 'row', gap: 14, alignItems: 'stretch', flexGrow: 1 },
  left: { flex: 1.08, paddingVertical: 4 },
  right: { flex: 1, gap: 12 },
  account: { flex: 1, justifyContent: 'center', gap: 10 },
  block: { gap: 4, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: ui.lineSoft },
  providers: { flexDirection: 'row', gap: 9, marginTop: 6 },
  restore: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 52, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.065)' },
  icon: { width: 32, height: 32, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.055)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  iconGlyph: { color: ui.dim, fontSize: 14 },
  rowTitle: { color: ui.cream, fontSize: 14, fontWeight: '600' },
  rowHint: { color: ui.muted, fontSize: 11 },
  track: { width: 48, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', padding: 3 },
  trackOn: { backgroundColor: '#ec2f6b', borderColor: 'rgba(255,168,198,0.55)' },
  thumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#c8d2e6' },
  thumbOn: { backgroundColor: '#fff', transform: [{ translateX: 20 }] },
  danger: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 22, backgroundColor: 'rgba(52,14,24,0.7)', borderWidth: 1, borderColor: 'rgba(255,92,114,0.34)' },
  dangerIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(255,92,114,0.16)', borderWidth: 1, borderColor: 'rgba(255,92,114,0.34)', alignItems: 'center', justifyContent: 'center' },
  dangerTitle: { color: '#ffd5dc', fontSize: 14, fontWeight: '700' },
  dangerSub: { color: 'rgba(255,196,206,0.72)', fontSize: 11 },
  dangerBtn: { minHeight: 44, paddingHorizontal: 15, borderRadius: 999, backgroundColor: 'rgba(255,92,114,0.14)', borderWidth: 1, borderColor: 'rgba(255,92,114,0.48)', alignItems: 'center', justifyContent: 'center' },
  dangerBtnText: { color: '#ff99a8', fontSize: 13, fontWeight: '700' },
  backdrop: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(6,9,16,0.78)', alignItems: 'center', justifyContent: 'center' },
  modal: { width: 468, maxWidth: '94%', borderRadius: 24, backgroundColor: 'rgba(20,16,28,0.98)', borderWidth: 1, borderColor: 'rgba(255,92,114,0.42)', padding: 20, gap: 14 },
  mHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mTitle: { color: ui.cream, fontSize: 19, fontWeight: '700' },
  mDesc: { color: ui.dim, fontSize: 13, lineHeight: 19 },
  mLabel: { color: ui.dim, fontSize: 12, fontWeight: '600' },
  code: { color: '#ff99a8', fontWeight: '800', letterSpacing: 1 },
  input: { height: 44, paddingHorizontal: 14, borderRadius: 14, backgroundColor: 'rgba(8,11,19,0.84)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', color: ui.cream, fontSize: 14, fontWeight: '700', letterSpacing: 1.5 },
  inputOk: { borderColor: 'rgba(255,92,114,0.72)' },
  mActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  solid: { minHeight: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: '#e8344f', borderWidth: 1, borderColor: 'rgba(255,165,178,0.56)', alignItems: 'center', justifyContent: 'center' },
  solidText: { color: '#fff', fontSize: 13.5, fontWeight: '700' },
});
