import { Text, View } from 'react-native';
import { font, radius, space, useTheme } from '@/lib/theme';

export type MapMarker = { id: string; latitude: number; longitude: number; radius: number; label: string };

// Web fallback: the interactive map is native only. Search and "use my location" still work.
export function PlaceMap({ markers, picked }: { markers: MapMarker[]; picked?: { latitude: number; longitude: number; radius: number } | null; onPick?: (lat: number, lng: number) => void; height?: number }) {
  const t = useTheme();
  return (
    <View style={{ backgroundColor: t.soft, borderRadius: radius, padding: space.md }}>
      <Text style={{ color: t.text, fontSize: font.body }}>
        The interactive map is available in the iOS and Android apps.
        {picked ? `\nSelected: ${picked.latitude.toFixed(4)}, ${picked.longitude.toFixed(4)}` : ''}
        {markers.length ? `\n${markers.length} saved place${markers.length === 1 ? '' : 's'}` : ''}
      </Text>
    </View>
  );
}
