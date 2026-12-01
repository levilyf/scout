import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { colors, spacing, typography } from '../design/tokens';
import { getAutoShareConfirmedPurchases, setAutoShareConfirmedPurchases } from '../database/transactions';
import { openDatabase } from '../database/client';
import { CenteredState, Screen } from '../ui/primitives';
import { AppIcon } from '../ui/Icon';

export function PurchaseSharingSettingsScreen({ ownerUserId, onBack }: { ownerUserId: string; onBack?: () => void }) {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void openDatabase().then((db) => getAutoShareConfirmedPurchases(db, ownerUserId)).then((value) => {
      if (active) setEnabled(value);
    }).catch(() => {
      if (active) setError('Could not load your sharing preference.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [ownerUserId]);

  async function changeEnabled(value: boolean) {
    setSaving(true);
    setError(null);
    try {
      const db = await openDatabase();
      await setAutoShareConfirmedPurchases(db, ownerUserId, value);
      setEnabled(value);
    } catch {
      setError('Your setting could not be saved. Try again.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Screen><CenteredState loading title="Loading privacy settings" /></Screen>;

  return <Screen style={styles.screen}>
    <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={onBack} style={styles.back}>
      <AppIcon name="chevron-left" size={22} color={colors.primaryText} />
    </Pressable>
    <Text style={styles.title}>Purchase sharing</Text>
    <Text style={styles.description}>Scout can share eligible purchases with your mutual friends after you approve them as expenses.</Text>
    <View style={styles.card}>
      <View style={styles.copy}>
        <Text style={styles.label}>Automatically share approved purchases</Text>
        <Text style={styles.help}>Only detected expenses you approve. Manual entries, income, transfers, pending items and ignored items are never shared.</Text>
      </View>
      <Switch
        accessibilityLabel="Automatically share approved purchases"
        disabled={saving}
        value={enabled}
        onValueChange={(value) => void changeEnabled(value)}
        trackColor={{ false: colors.border, true: colors.primaryText }}
        thumbColor={colors.background}
      />
    </View>
    <View style={styles.note}>
      <AppIcon name="shield" size={18} color={colors.secondaryText} />
      <Text style={styles.noteText}>Your balance, income, account details and original messages stay private. Turning this off stops future automatic sharing; it does not erase posts friends have already seen.</Text>
    </View>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <Text style={styles.footer}>This preference is off until you enable it. Per-purchase exclusions and audience controls will be added before social publishing launches.</Text>
  </Screen>;
}

const styles = StyleSheet.create({
  screen: { padding: 20, paddingTop: 10 },
  back: { height: 42, justifyContent: 'center' },
  title: { color: colors.primaryText, ...typography.section, marginTop: spacing.md },
  description: { color: colors.secondaryText, ...typography.body, marginTop: spacing.xs, marginBottom: spacing.lg },
  card: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.border, borderRadius: 14, borderWidth: 1, flexDirection: 'row', gap: 12, padding: 15 },
  copy: { flex: 1 },
  label: { color: colors.primaryText, ...typography.body, fontWeight: '600' },
  help: { color: colors.secondaryText, ...typography.metadata, lineHeight: 18, marginTop: 6 },
  note: { alignItems: 'flex-start', flexDirection: 'row', gap: 10, marginTop: 18 },
  noteText: { color: colors.secondaryText, ...typography.metadata, flex: 1, lineHeight: 19 },
  error: { color: colors.danger, ...typography.metadata, marginTop: 12 },
  footer: { color: colors.mutedText, ...typography.metadata, lineHeight: 18, marginTop: 20 },
});
