import { Platform, Pressable, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { font, radius, space, useTheme } from '@/lib/theme';

// iOS: native inline picker. Android: native dialogs (date then time). Web: native datetime-local input.
export function DateField({ value, onChange, allDay }: { value: Date | null; onChange: (d: Date) => void; allDay?: boolean }) {
  const t = useTheme();
  const label = value ? (allDay ? value.toLocaleDateString() : value.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })) : 'Choose date and time';

  if (Platform.OS === 'web') {
    const p = (n: number) => String(n).padStart(2, '0');
    const v = value ? `${value.getFullYear()}-${p(value.getMonth() + 1)}-${p(value.getDate())}T${p(value.getHours())}:${p(value.getMinutes())}` : '';
    return (
      // @ts-ignore react-native-web renders DOM elements
      <input type="datetime-local" value={v} onChange={(e: any) => e.target.value && onChange(new Date(e.target.value))} style={{ fontSize: font.body, padding: 12, borderRadius: radius, border: `1px solid ${t.border}` }} />
    );
  }
  if (Platform.OS === 'android') {
    const open = () => {
      const base = value ?? new Date();
      DateTimePickerAndroid.open({ value: base, mode: 'date', onChange: (_e, d) => {
        if (!d) return;
        if (allDay) return onChange(d);
        DateTimePickerAndroid.open({ value: d, mode: 'time', onChange: (_e2, t2) => { if (t2) { const x = new Date(d); x.setHours(t2.getHours(), t2.getMinutes(), 0, 0); onChange(x); } } });
      } });
    };
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`Date and time: ${label}. Tap to change.`} onPress={open} style={{ backgroundColor: t.soft, padding: space.md, borderRadius: radius, minHeight: 48 }}>
        <Text style={{ fontSize: font.body, color: t.text }}>{label}</Text>
      </Pressable>
    );
  }
  if (!value) {
    // Never commit a date the user has not chosen: start from an explicit tap.
    const seed = () => { const d = new Date(); d.setHours(d.getHours() + 1, 0, 0, 0); onChange(d); };
    return (
      <Pressable accessibilityRole="button" accessibilityLabel="Choose date and time" onPress={seed} style={{ backgroundColor: t.soft, padding: space.md, borderRadius: radius, minHeight: 48 }}>
        <Text style={{ fontSize: font.body, color: t.text }}>{label}</Text>
      </Pressable>
    );
  }
  return (
    <View style={{ alignItems: 'flex-start' }}>
      <DateTimePicker value={value} mode={allDay ? 'date' : 'datetime'} onChange={(_e, d) => d && onChange(d)} />
    </View>
  );
}
