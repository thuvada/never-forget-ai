import { useState } from 'react';
import { Alert, Text } from 'react-native';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { Btn, Chip, Field, Label, Row, Screen } from '@/components/ui';
import { DateField } from '@/components/DateField';
import { addDocument, DOC_KINDS } from '@/lib/documents';
import { useTheme } from '@/lib/theme';

const MAX_BYTES = 10 * 1024 * 1024;
const PRESETS: [number, string][] = [[180, '6 months'], [90, '3 months'], [30, '30 days'], [7, '7 days']];

export default function NewDocument() {
  const t = useTheme();
  const router = useRouter();
  const [kind, setKind] = useState(DOC_KINDS[0]);
  const [name, setName] = useState('');
  const [issued, setIssued] = useState<Date | null>(null);
  const [expires, setExpires] = useState<Date | null>(null);
  const [days, setDays] = useState<number[]>([180, 30, 7]);
  const [file, setFile] = useState<{ uri: string; name: string; mimeType?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const pick = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
    if (r.canceled) return;
    const a = r.assets[0];
    if (a.size && a.size > MAX_BYTES) return Alert.alert('File is too large', 'Choose a file under 10 MB.');
    setFile({ uri: a.uri, name: a.name, mimeType: a.mimeType });
  };

  const save = async () => {
    setBusy(true);
    try { await addDocument({ name: name || kind, kind, issued, expires, days, file }); router.back(); }
    catch (e: any) { Alert.alert('Could not save', e.message); } finally { setBusy(false); }
  };
  const toggle = (d: number) => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d]);

  return (
    <Screen title="Add document">
      <Label>Type</Label>
      <Row>{DOC_KINDS.map((k) => <Chip key={k} label={k} on={kind === k} onPress={() => setKind(k)} />)}</Row>
      <Field label="Name" placeholder={`${kind} (optional)`} value={name} onChangeText={setName} />
      <Label>Issue date (optional)</Label>
      <DateField value={issued} onChange={setIssued} allDay />
      <Label>Expiration date</Label>
      <DateField value={expires} onChange={setExpires} allDay />
      <Label>Remind me before it expires</Label>
      <Row>{PRESETS.map(([d, l]) => <Chip key={d} label={l} on={days.includes(d)} onPress={() => toggle(d)} />)}</Row>
      <Label>File (optional, PDF or image, up to 10 MB)</Label>
      <Btn secondary title={file ? `Change file: ${file.name}` : 'Choose a file'} onPress={pick} />
      <Text style={{ color: t.sub, marginTop: 8 }}>Stored privately and encrypted. Only you can open it.</Text>
      <Btn title={busy ? 'Saving…' : 'Save document'} onPress={save} disabled={busy || (!expires && !file)} />
    </Screen>
  );
}
