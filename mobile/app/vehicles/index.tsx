import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Card, Empty, Pill, Screen } from '@/components/ui';
import { listVehicles, vehicleName, type Vehicle } from '@/lib/vehicles';
import { expiryStatus } from '@/lib/dates';
import { font, useTheme } from '@/lib/theme';

export default function Vehicles() {
  const t = useTheme();
  const router = useRouter();
  const [items, setItems] = useState<Vehicle[]>([]);
  const [err, setErr] = useState<string | null>(null);
  useFocusEffect(useCallback(() => { listVehicles().then(setItems).catch((e) => setErr(e.message)); }, []));

  return (
    <Screen title="Vehicles" action={{ label: 'Add', onPress: () => router.push('/vehicles/new') }}>
      {err && <Text style={{ color: '#DC2626' }}>{err}</Text>}
      {items.length === 0 && !err && <Empty text="No vehicles yet. Add your car to track service, mileage, registration and insurance." />}
      {items.map((v) => {
        const reg = expiryStatus(v.registration_expires);
        return (
          <Pressable key={v.id} accessibilityRole="button" onPress={() => router.push(`/vehicles/${v.id}`)}>
            <Card>
              <Text style={{ fontSize: font.h2, fontWeight: '700', color: t.text }}>{vehicleName(v)}</Text>
              <Text style={{ color: t.sub, fontSize: font.body, marginTop: 2 }}>{v.license_plate ?? 'No plate'} · {v.current_mileage != null ? `${v.current_mileage.toLocaleString()} mi` : 'Mileage not set'}</Text>
              {v.registration_expires && <View style={{ flexDirection: 'row', marginTop: 10, alignItems: 'center', gap: 8 }}><Text style={{ color: t.sub }}>Registration</Text><Pill label={reg.label} tone={reg.tone} /></View>}
            </Card>
          </Pressable>
        );
      })}
    </Screen>
  );
}
