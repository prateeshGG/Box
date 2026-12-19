import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Dialog, GlassButton, GoldButton, Panel, Screen, TopBar, ui } from '../ui/kit.js';
import {
  DELETE_CONFIRMATION_KEYWORD,
  canConfirmAccountDeletion,
} from '../telemetry/accountDeletion.js';

export { DELETE_CONFIRMATION_KEYWORD, canConfirmAccountDeletion };

export interface SettingsScreenProps {
  readonly analyticsConsent: boolean;
  readonly isGuest: boolean;
  readonly soundEnabled: boolean;
  readonly onToggleSound: (enabled: boolean) => void;
  readonly onToggleAnalytics: (enabled: boolean) => void;
  readonly onRestorePurchases: () => void;
  readonly onLinkAccount: () => void;
  readonly onConfirmDeleteAccount: (confirmation: typeof DELETE_CONFIRMATION_KEYWORD) => void;
  readonly onBack: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  analyticsConsent,
  isGuest,
  soundEnabled,
  onToggleSound,
  onToggleAnalytics,
  onRestorePurchases,
  onLinkAccount,
  onConfirmDeleteAccount,
  onBack,
}) => {
  const [deleteModalOpen, setDeleteModalOpen] = useState<boolean>(false);
  const [confirmationToken, setConfirmationToken] = useState<string>('');

  const handleDeletePress = (): void => {
    if (!canConfirmAccountDeletion(confirmationToken)) {
      return;
    }
    setDeleteModalOpen(false);
    setConfirmationToken('');
    onConfirmDeleteAccount(DELETE_CONFIRMATION_KEYWORD);
  };

  const Row: React.FC<{ title: string; hint?: string; on?: boolean; onPress: () => void; testID: string }> = ({
    title,
    hint,
    on,
    onPress,
    testID,
  }) => (
    <Pressable onPress={onPress} testID={testID} style={s.row}>
      <View style={s.flex}>
        <Text style={s.rowTitle}>{title}</Text>
        {hint ? <Text style={s.rowHint}>{hint}</Text> : null}
      </View>
      {on !== undefined ? (
        <View style={[s.switch, on && s.switchOn]}>
          <View style={[s.knob, on && s.knobOn]} />
        </View>
      ) : (
        <Text style={s.chev}>{'\u203A'}</Text>
      )}
    </Pressable>
  );

  return (
    <Screen variant="map">
      <TopBar title="SETTINGS" onBack={onBack} backTestID="settings-back" />
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <View style={s.cols}>
          <View style={s.col}>
            <Panel style={s.group}>
              <Text style={s.section}>GAME</Text>
              <Row title="Sound effects" on={soundEnabled} onPress={() => onToggleSound(!soundEnabled)} testID="settings-sound-toggle" />
              <Row
                title="Share anonymous analytics"
                hint="Helps improve levels. No personal data."
                on={analyticsConsent}
                onPress={() => onToggleAnalytics(!analyticsConsent)}
                testID="settings-analytics-toggle"
              />
            </Panel>
          </View>
          <View style={s.col}>
            <Panel style={s.group}>
              <Text style={s.section}>ACCOUNT</Text>
              <Row title="Restore purchases" onPress={onRestorePurchases} testID="settings-restore-purchases" />
              {isGuest ? (
                <Row title="Link Apple / Google account" hint="Keep your progress on a new phone." onPress={onLinkAccount} testID="settings-link-account" />
              ) : null}
            </Panel>
            <Panel style={s.group}>
              <Text style={[s.section, { color: ui.danger }]}>DANGER ZONE</Text>
              <GlassButton label="DELETE ACCOUNT & DATA" tone="danger" onPress={() => setDeleteModalOpen(true)} testID="settings-delete-open" />
            </Panel>
          </View>
        </View>
      </ScrollView>

      <Dialog
        visible={deleteModalOpen}
        title="DELETE EVERYTHING?"
        testID="delete-account-modal"
        onRequestClose={() => setDeleteModalOpen(false)}
      >
        <Text style={s.body}>
          This permanently deletes your profile, progress, coin ledger, and leaderboard scores. Confirm with
          &quot;DELETE&quot; to proceed.
        </Text>
        <GlassButton
          label={canConfirmAccountDeletion(confirmationToken) ? 'CONFIRMED: DELETE' : 'TAP TO ENTER "DELETE"'}
          onPress={() => setConfirmationToken(DELETE_CONFIRMATION_KEYWORD)}
          testID="delete-type-confirm"
        />
        <GoldButton
          label="PERMANENTLY DELETE"
          onPress={handleDeletePress}
          disabled={!canConfirmAccountDeletion(confirmationToken)}
          testID="delete-account-confirm"
        />
        <GlassButton
          label="CANCEL"
          onPress={() => {
            setDeleteModalOpen(false);
            setConfirmationToken('');
          }}
        />
      </Dialog>
    </Screen>
  );
};

const s = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: 12 },
  cols: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  col: { flex: 1, gap: 14 },
  group: { gap: 6 },
  section: { color: ui.gold, fontSize: 12, fontWeight: '900', letterSpacing: 2, marginBottom: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: ui.lineSoft,
  },
  rowTitle: { color: ui.cream, fontSize: 15, fontWeight: '800' },
  rowHint: { color: ui.dim, fontSize: 11, marginTop: 2 },
  chev: { color: ui.gold, fontSize: 26, fontWeight: '900' },
  switch: { width: 50, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.18)', padding: 3 },
  switchOn: { backgroundColor: ui.gold },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' },
  knobOn: { transform: [{ translateX: 22 }], backgroundColor: '#2a1500' },
  body: { color: ui.cream, fontSize: 13, lineHeight: 19, textAlign: 'center' },
});
