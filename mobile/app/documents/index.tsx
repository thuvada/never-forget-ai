import { useCallback, useState } from 'react';
import { Alert, Linking, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Card, Empty, Pill, Screen } from '@/components/ui';
import { deleteDocument, expiryOf, listDocuments, openFile, type Doc } from '@/lib/documents';
import { expiryStatus, fmtDate } from '@/lib/dates';
import { font, space, useTheme } from '@/lib/theme';

export default function Documents() {
  const t = useTheme();
  const router = useRouter();
  const [docs, setDocs] = useState<Doc[]>([]);
  const load = useCallback(() => listDocuments().then(setDocs).catch((e) => Alert.alert('Could not load documents', e.message)), []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const sorted = [...docs].sort((a, b) => (expiryOf(a) ?? '9999').localeCompare(expiryOf(b) ?? '9999'));

  return (
    <Screen title="Documents" action={{ label: 'Add', onPress: () => router.push('/documents/new') }}>
      {docs.length === 0 && <Empty text="No documents yet. Track passports, licenses, insurance and warranties, and get reminded before they expire." />}
      {sorted.map((d) => {
        const exp = expiryOf(d);
        const s = expiryStatus(exp, 90);
        return (
          <Card key={d.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: font.body, fontWeight: '700', color: t.text }}>{d.name}</Text>
                <Text style={{ color: t.sub }}>{d.kind}{exp ? ` · expires ${fmtDate(exp)}` : ''}</Text>
              </View>
              {exp && <Pill label={s.label} tone={s.tone} />}
            </View>
            <View style={{ flexDirection: 'row', gap: 16, marginTop: space.sm }}>
              {d.storage_path && <Pressable onPress={() => openFile(d).then((u) => Linking.openURL(u)).catch((e) => Alert.alert('Could not open', e.message))}><Text style={{ color: t.accent, fontSize: font.body, fontWeight: '600' }}>View file</Text></Pressable>}
              <Pressable onPress={() => Alert.alert('Delete this document?', 'The file and its reminders are removed.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => deleteDocument(d).then(load).catch((e) => Alert.alert('Could not delete', e.message)) }])}><Text style={{ color: '#DC2626', fontSize: font.body }}>Delete</Text></Pressable>
            </View>
          </Card>
        );
      })}
      {docs.length > 0 && <Text style={{ color: t.sub, fontSize: font.small, marginTop: space.md }}>Files are stored privately and encrypted. Only you can open them.</Text>}
    </Screen>
  );
}
