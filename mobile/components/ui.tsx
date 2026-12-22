import { ReactNode } from 'react';
import { Pressable, ScrollView, Text, TextInput, TextInputProps, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { font, palette, radius, space, useTheme } from '@/lib/theme';

export function Screen({ title, children, action }: { title: string; children: ReactNode; action?: { label: string; onPress: () => void } }) {
  const t = useTheme();
  const router = useRouter();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={['top']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: space.md, gap: space.sm }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} hitSlop={12}>
          <Ionicons name="chevron-back" size={30} color={t.accent} />
        </Pressable>
        <Text style={{ flex: 1, fontSize: font.title - 4, fontWeight: '800', color: t.text }} numberOfLines={1}>{title}</Text>
        {action && (
          <Pressable accessibilityRole="button" onPress={action.onPress} style={{ backgroundColor: palette.blue, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 999 }}>
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: font.body }}>{action.label}</Text>
          </Pressable>
        )}
      </View>
      <ScrollView contentContainerStyle={{ padding: space.md, paddingTop: 0, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
    </SafeAreaView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: object }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.card, borderRadius: radius, padding: space.md, marginBottom: space.sm, borderWidth: 1, borderColor: t.border }, style]}>{children}</View>;
}

export function Label({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={{ fontSize: font.small, color: t.sub, fontWeight: '600', marginTop: space.md, marginBottom: 6 }}>{children.toUpperCase()}</Text>;
}

export function Field({ label, ...p }: TextInputProps & { label: string }) {
  const t = useTheme();
  return (
    <View>
      <Label>{label}</Label>
      <TextInput accessibilityLabel={label} placeholderTextColor={t.sub} {...p}
        style={{ backgroundColor: t.card, color: t.text, borderRadius: radius, padding: space.md, fontSize: font.body, borderWidth: 1, borderColor: t.border }} />
    </View>
  );
}

export function Btn({ title, onPress, disabled, danger, secondary }: { title: string; onPress: () => void; disabled?: boolean; danger?: boolean; secondary?: boolean }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={{ backgroundColor: secondary ? t.soft : danger ? '#DC2626' : palette.blue, opacity: disabled ? 0.4 : 1, borderRadius: radius, padding: space.md, alignItems: 'center', marginTop: space.md }}>
      <Text style={{ color: secondary ? t.text : '#fff', fontSize: font.body + 1, fontWeight: '700' }}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ label, on, onPress, color }: { label: string; on: boolean; onPress: () => void; color?: string }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={onPress}
      style={{ minHeight: 44, justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 999, marginRight: 8, marginBottom: 8, backgroundColor: on ? color ?? t.accent : t.soft }}>
      <Text style={{ color: on ? '#fff' : t.text, fontSize: font.body }}>{label}</Text>
    </Pressable>
  );
}

export function Pill({ label, tone }: { label: string; tone: 'ok' | 'warn' | 'bad' | 'neutral' }) {
  const t = useTheme();
  const c = tone === 'ok' ? '#16A34A' : tone === 'warn' ? '#D97706' : tone === 'bad' ? '#DC2626' : t.sub;
  return <Text style={{ color: c, backgroundColor: c + '26', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, fontSize: 12, fontWeight: '700', overflow: 'hidden' }}>{label}</Text>;
}

export function Empty({ text }: { text: string }) {
  const t = useTheme();
  return <Text style={{ fontSize: font.body, color: t.sub, textAlign: 'center', marginTop: space.lg }}>{text}</Text>;
}

export const Row = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{children}</View>;
