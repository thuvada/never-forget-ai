import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';

export const WIDGETS = [
  ['summary', 'Daily summary'], ['ask', '"What should I remember?" box'], ['categories', 'Category counts'], ['modules', 'Vehicles, Bills, Documents shortcuts'],
  ['alerts', 'Needs attention'], ['overdue', 'Overdue'], ['today', 'Today'], ['upcoming', 'Upcoming'], ['completed', 'Completed'],
] as const;
export type WidgetKey = (typeof WIDGETS)[number][0];
export type WidgetPrefs = Record<WidgetKey, boolean>;

const KEY = 'dash:widgets';
export const ALL_ON = Object.fromEntries(WIDGETS.map(([k]) => [k, true])) as WidgetPrefs;

export async function loadWidgets(): Promise<WidgetPrefs> {
  try { return { ...ALL_ON, ...JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}') }; } catch { return ALL_ON; }
}
export const saveWidgets = (p: WidgetPrefs) => AsyncStorage.setItem(KEY, JSON.stringify(p)).catch(() => {});

export function useWidgets() {
  const [w, setW] = useState<WidgetPrefs>(ALL_ON);
  useFocusEffect(useCallback(() => { loadWidgets().then(setW); }, []));
  return w;
}
