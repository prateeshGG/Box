import React, { useState } from 'react';
import { Modal, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SpaceBackground } from '../components/SpaceBackground.js';
import { colors, components, radii, spacing, typography, raised } from '../../theme.js';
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

  return (
    <SpaceBackground variant="map" style={styles.root}
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Pressable onPress={onBack} style={styles.backButton} testID="settings-back">
            <Text style={styles.backText}>BACK</Text>
          </Pressable>
          <Text style={styles.title}>SETTINGS</Text>
          <View style={styles.spacer} />
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>SOUND</Text>
            <Pressable
              onPress={() => onToggleSound(!soundEnabled)}
              style={styles.secondaryButton}
              testID="settings-sound-toggle"
            >
              <Text style={styles.buttonText}>SOUND EFFECTS: {soundEnabled ? 'ON' : 'OFF'}</Text>
            </Pressable>
          </View>

          {/* H06 Privacy & Data */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>PRIVACY &amp; DATA</Text>
            <Pressable
              onPress={() => onToggleAnalytics(!analyticsConsent)}
              style={styles.secondaryButton}
              testID="settings-analytics-toggle"
            >
              <Text style={styles.buttonText}>
                ANALYTICS: {analyticsConsent ? 'ENABLED' : 'DISABLED'}
              </Text>
            </Pressable>
          </View>

          {/* F08 Restore Purchases & Account Linking */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>ACCOUNT &amp; PURCHASES</Text>
            <Pressable
              onPress={onRestorePurchases}
              style={styles.secondaryButton}
              testID="settings-restore-purchases"
            >
              <Text style={styles.buttonText}>RESTORE PURCHASES</Text>
            </Pressable>

            {isGuest ? (
              <Pressable
                onPress={onLinkAccount}
                style={styles.secondaryButton}
                testID="settings-link-account"
              >
                <Text style={styles.buttonText}>LINK APPLE / GOOGLE ACCOUNT</Text>
              </Pressable>
            ) : null}
          </View>

          {/* H07 Delete Account */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>DANGER ZONE</Text>
            <Pressable
              onPress={() => setDeleteModalOpen(true)}
              style={styles.destructiveButton}
              testID="settings-delete-open"
            >
              <Text style={styles.buttonText}>DELETE ACCOUNT</Text>
            </Pressable>
          </View>
        </ScrollView>

        <Modal
          visible={deleteModalOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setDeleteModalOpen(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard} testID="delete-account-modal">
              <Text style={styles.sectionTitle}>CONFIRM ACCOUNT DELETION</Text>
              <Text style={styles.bodyText}>
                This permanently deletes your profile, progress, coin ledger, and leaderboard scores.
                Confirm with &quot;DELETE&quot; to proceed.
              </Text>

              <Pressable
                onPress={() => setConfirmationToken(DELETE_CONFIRMATION_KEYWORD)}
                style={styles.secondaryButton}
                testID="delete-type-confirm"
              >
                <Text style={styles.buttonText}>
                  {canConfirmAccountDeletion(confirmationToken)
                    ? 'CONFIRMED: DELETE'
                    : 'TAP TO ENTER "DELETE"'}
                </Text>
              </Pressable>

              <Pressable
                onPress={handleDeletePress}
                disabled={!canConfirmAccountDeletion(confirmationToken)}
                style={[
                  styles.destructiveButton,
                  !canConfirmAccountDeletion(confirmationToken) && styles.disabledButton,
                ]}
                testID="delete-account-confirm"
              >
                <Text style={styles.buttonText}>PERMANENTLY DELETE</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setDeleteModalOpen(false);
                  setConfirmationToken('');
                }}
                style={styles.secondaryButton}
              >
                <Text style={styles.buttonText}>CANCEL</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </SpaceBackground>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    padding: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  backButton: {
    borderRadius: components.secondaryButton.borderRadius,
    backgroundColor: components.secondaryButton.backgroundColor,
    borderWidth: components.secondaryButton.borderWidth,
    borderColor: components.secondaryButton.borderColor,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  backText: {
    ...typography.caption,
  },
  title: {
    ...typography.subheading,
  },
  spacer: {
    width: 64,
  },
  content: {
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  card: {
    backgroundColor: components.glassPanel.backgroundColor,
    borderWidth: components.glassPanel.borderWidth,
    borderColor: components.glassPanel.borderColor,
    borderRadius: radii.glassPanel,
    padding: components.glassPanel.padding,
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.subheading,
  },
  bodyText: {
    ...typography.body,
    textAlign: 'center',
  },
  secondaryButton: {
    ...raised,
    width: '100%',
    borderRadius: components.secondaryButton.borderRadius,
    backgroundColor: components.secondaryButton.backgroundColor,
    borderWidth: components.secondaryButton.borderWidth,
    borderColor: components.secondaryButton.borderColor,
    paddingVertical: components.secondaryButton.paddingVertical,
    paddingHorizontal: components.secondaryButton.paddingHorizontal,
    alignItems: 'center',
  },
  destructiveButton: {
    ...raised,
    width: '100%',
    borderRadius: components.destructiveButton.borderRadius,
    backgroundColor: components.destructiveButton.backgroundColor,
    paddingVertical: components.destructiveButton.paddingVertical,
    paddingHorizontal: components.destructiveButton.paddingHorizontal,
    alignItems: 'center',
  },
  disabledButton: {
    opacity: 0.4,
  },
  buttonText: {
    ...typography.button,
    color: colors.textPrimary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    backgroundColor: colors.backgroundTop,
    borderWidth: components.glassPanel.borderWidth,
    borderColor: components.glassPanel.borderColor,
    borderRadius: radii.glassPanel,
    padding: components.glassPanel.padding,
    gap: spacing.md,
    alignItems: 'center',
  },
});
