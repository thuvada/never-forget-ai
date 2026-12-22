import { useCallback, useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, Share, Switch, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionSheet } from '@/components/ActionSheet';
import { supabase } from '@/lib/supabase';
import { ensurePermission } from '@/lib/notifications';
import { listReminders } from '@/lib/reminders';
import { getAiConsent, setAiConsent } from '@/lib/consent';
import { currentSetting, setLang, useT } from '@/lib/i18n';
import { font, radius, space, useTheme } from '@/lib/theme';

export default function Profile() {
  const t = useTheme();
  const tr = useT();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [notif, setNotif] = useState<'granted' | 'denied' | 'unsupported'>('denied');
  const [ai, setAi] = useState(false);
  const [langMenu, setLangMenu] = useState(false);

  const checkNotif = async () => {
    if (Platform.OS === 'web') return setNotif('unsupported');
    setNotif((await Notifications.getPermissionsAsync()).granted ? 'granted' : 'denied');
  };
  useFocusEffect(useCallback(() => {
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ''));
    getAiConsent().then(setAi).catch(() => {});
    checkNotif();
  }, []));

  const enableNotif = async () => {
    if (await ensurePermission()) return checkNotif();
    Alert.alert('Notifications are off', 'Turn them on in Settings so reminders can reach you.', [{ text: 'Open Settings', onPress: () => Linking.openSettings() }, { text: 'Cancel', style: 'cancel' }]);
  };

  const toggleAi = async (v: boolean) => {
    try { await setAiConsent(v); setAi(v); } catch (e: any) { Alert.alert('Could not change this setting', e.message); }
  };

  const exportData = async () => {
    try {
      const rows = await listReminders();
      await Share.share({ title: 'Never Forget AI export', message: JSON.stringify({ exported_at: new Date().toISOString(), reminders: rows }, null, 2) });
    } catch (e: any) { Alert.alert('Export failed', e.message); }
  };

  const deleteAccount = () =>
    Alert.alert('Delete account?', 'This permanently deletes your account, every reminder and every uploaded file. It cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete everything', style: 'destructive', onPress: async () => {
        const { error } = await supabase.functions.invoke('delete-account');
        if (error) return Alert.alert('Could not delete', 'Please try again, or contact support.');
        await supabase.auth.signOut();
      } },
    ]);

  const langName = { auto: tr('auto'), en: 'English', es: 'Español' }[currentSetting()];

  const Row = ({ label, onPress, danger, value }: { label: string; onPress?: () => void; danger?: boolean; value?: string }) => (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ backgroundColor: t.card, padding: space.md + 2, borderRadius: radius, marginBottom: space.sm, flexDirection: 'row', justifyContent: 'space-between', borderWidth: 1, borderColor: t.border, minHeight: 56, alignItems: 'center', gap: 12 }}>
      <Text style={{ fontSize: font.body, color: danger ? '#DC2626' : t.text, fontWeight: '600', flexShrink: 1 }}>{label}</Text>
      {value ? <Text style={{ fontSize: font.small, color: t.sub, flexShrink: 1, textAlign: 'right' }}>{value}</Text> : null}
    </Pressable>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: space.md, paddingBottom: 120 }}>
        <Text accessibilityRole="header" style={{ fontSize: font.title, fontWeight: '800', color: t.text }}>{tr('profile')}</Text>
        <Text style={{ fontSize: font.body, color: t.sub, marginBottom: space.lg }}>{email}</Text>

        <Row label={tr('notifications')} value={notif === 'granted' ? tr('notifOn') : notif === 'unsupported' ? tr('notifWeb') : tr('notifOff')} onPress={enableNotif} />
        <Row label={tr('notifSettings')} onPress={() => router.push('/settings/notifications')} />
        <Row label={tr('dashboard')} onPress={() => router.push('/settings/dashboard')} />
        <Row label={tr('language')} value={langName} onPress={() => setLangMenu(true)} />

        <View style={{ backgroundColor: t.card, padding: space.md, borderRadius: radius, marginBottom: space.sm, borderWidth: 1, borderColor: t.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: font.body, color: t.text, fontWeight: '600' }}>{tr('assistantAi')}</Text>
            <Text style={{ fontSize: font.small, color: t.sub, marginTop: 2 }}>Sends what you type or say to an AI provider. Off means the assistant is not used.</Text>
          </View>
          <Switch accessibilityLabel={tr('assistantAi')} value={ai} onValueChange={toggleAi} />
        </View>

        <Row label={tr('exportData')} onPress={exportData} />
        <Row label={tr('signOut')} onPress={() => supabase.auth.signOut()} />
        <View style={{ height: space.lg }} />
        <Row label={tr('deleteAccount')} danger onPress={deleteAccount} />
      </ScrollView>
      <ActionSheet visible={langMenu} title={tr('language')} onClose={() => setLangMenu(false)}
        options={[{ label: tr('auto'), onPress: () => setLang('auto') }, { label: 'English', onPress: () => setLang('en') }, { label: 'Español', onPress: () => setLang('es') }]} />
    </SafeAreaView>
  );
}
