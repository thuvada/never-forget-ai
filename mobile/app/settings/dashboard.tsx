import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { Card, Screen } from '@/components/ui';
import { ALL_ON, loadWidgets, saveWidgets, WIDGETS, type WidgetPrefs } from '@/lib/dashboard';
import { font, space, useTheme } from '@/lib/theme';

export default function DashboardSettings() {
  const t = useTheme();
  const [w, setW] = useState<WidgetPrefs>(ALL_ON);
  useEffect(() => { loadWidgets().then(setW); }, []);
  const toggle = (k: keyof WidgetPrefs, v: boolean) => { const n = { ...w, [k]: v }; setW(n); saveWidgets(n); };
  return (
    <Screen title="Customize dashboard">
      <Text style={{ color: t.sub, fontSize: font.body, marginBottom: space.md }}>Choose what appears on your Home screen. Hiding a section does not delete anything.</Text>
      <Card>
        {WIDGETS.map(([k, label]) => (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 }}>
            <Text style={{ flex: 1, fontSize: font.body, color: t.text }}>{label}</Text>
            <Switch accessibilityLabel={label} value={w[k]} onValueChange={(v) => toggle(k, v)} />
          </View>
        ))}
      </Card>
    </Screen>
  );
}
