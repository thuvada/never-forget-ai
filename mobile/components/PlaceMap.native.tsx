import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';
import { radius as r } from '@/lib/theme';

export type MapMarker = { id: string; latitude: number; longitude: number; radius: number; label: string };

export function PlaceMap({ markers, picked, onPick, height = 220 }: {
  markers: MapMarker[]; picked?: { latitude: number; longitude: number; radius: number } | null; onPick?: (lat: number, lng: number) => void; height?: number;
}) {
  const ref = useRef<MapView>(null);
  const pts = [...markers, ...(picked ? [{ ...picked, id: 'picked', label: 'Selected' }] : [])];

  useEffect(() => {
    if (!pts.length) return;
    ref.current?.fitToCoordinates(pts.map((p) => ({ latitude: p.latitude, longitude: p.longitude })), { edgePadding: { top: 50, bottom: 50, left: 50, right: 50 }, animated: true });
  }, [pts.length, picked?.latitude, picked?.longitude]);

  return (
    <View style={{ height, borderRadius: r, overflow: 'hidden' }}>
      <MapView ref={ref} style={{ flex: 1 }} showsUserLocation onPress={(e) => onPick?.(e.nativeEvent.coordinate.latitude, e.nativeEvent.coordinate.longitude)}
        initialRegion={{ latitude: pts[0]?.latitude ?? 39.5, longitude: pts[0]?.longitude ?? -98.35, latitudeDelta: pts.length ? 0.05 : 40, longitudeDelta: pts.length ? 0.05 : 40 }}>
        {pts.map((p) => (
          <View key={p.id}>
            <Marker coordinate={p} title={p.label} />
            <Circle center={p} radius={p.radius} strokeColor="#3B82F6" fillColor="rgba(59,130,246,0.18)" />
          </View>
        ))}
      </MapView>
    </View>
  );
}
