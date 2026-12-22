import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

// Light translation layer. English and Spanish cover the tabs, Home, My Tasks and Profile. Other screens fall back to English
// and are the next to translate. Add a language by adding a dictionary here and a chip in Profile.
export type Lang = 'en' | 'es';
export type LangSetting = Lang | 'auto';

const en = {
  tabHome: 'Home', tabTasks: 'My Tasks', tabAdd: 'Add', tabPlaces: 'Places', tabProfile: 'Profile',
  goodNight: 'Good night', goodMorning: 'Good morning', goodAfternoon: 'Good afternoon', goodEvening: 'Good evening',
  dueToday: '{n} due today', overdueCount: '{n} overdue', nothingToday: 'Nothing due today. Enjoy the calm.',
  whatRemember: 'What should I remember?', needsAttention: 'Needs attention',
  overdue: 'Overdue', today: 'Today', upcoming: 'Upcoming', noDate: 'No date', completed: 'Completed', seeAll: 'See all {n}',
  emptyHome: 'No reminders yet. Tap the + button or type above to add your first one.',
  waiting: '{n} saved on this phone, waiting to sync', vehicles: 'Vehicles', bills: 'Bills', documents: 'Documents',
  open: 'Open', done: 'Done', allClear: 'All clear.', nothingDone: 'Nothing completed yet.',
  profile: 'Profile', notifications: 'Notifications', notifOn: 'On', notifOff: 'Off · tap to enable', notifWeb: 'Not on web', notifSettings: 'Notification settings',
  dashboard: 'Customize dashboard', language: 'Language', assistantAi: 'Use AI to understand my reminders', exportData: 'Export my data', signOut: 'Sign out', deleteAccount: 'Delete account',
  auto: 'Automatic',
};
export type Key = keyof typeof en;

const es: Record<Key, string> = {
  tabHome: 'Inicio', tabTasks: 'Mis tareas', tabAdd: 'Añadir', tabPlaces: 'Lugares', tabProfile: 'Perfil',
  goodNight: 'Buenas noches', goodMorning: 'Buenos días', goodAfternoon: 'Buenas tardes', goodEvening: 'Buenas noches',
  dueToday: '{n} para hoy', overdueCount: '{n} atrasados', nothingToday: 'Nada para hoy. Disfruta la calma.',
  whatRemember: '¿Qué debo recordar?', needsAttention: 'Requiere atención',
  overdue: 'Atrasados', today: 'Hoy', upcoming: 'Próximos', noDate: 'Sin fecha', completed: 'Completados', seeAll: 'Ver los {n}',
  emptyHome: 'Aún no hay recordatorios. Toca el botón + o escribe arriba para añadir el primero.',
  waiting: '{n} guardados en este teléfono, esperando sincronizar', vehicles: 'Vehículos', bills: 'Facturas', documents: 'Documentos',
  open: 'Abiertos', done: 'Hechos', allClear: 'Todo al día.', nothingDone: 'Aún no has completado nada.',
  profile: 'Perfil', notifications: 'Notificaciones', notifOn: 'Activadas', notifOff: 'Desactivadas · toca para activar', notifWeb: 'No disponible en web', notifSettings: 'Ajustes de notificaciones',
  dashboard: 'Personalizar panel', language: 'Idioma', assistantAi: 'Usar IA para entender mis recordatorios', exportData: 'Exportar mis datos', signOut: 'Cerrar sesión', deleteAccount: 'Eliminar cuenta',
  auto: 'Automático',
};

const DICT: Record<Lang, Record<Key, string>> = { en, es };
const STORE = 'lang:setting';
let setting: LangSetting = 'auto';
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const device = (): Lang => (Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase().startsWith('es') ? 'es' : 'en');
export const currentLang = (): Lang => (setting === 'auto' ? device() : setting);
export const currentSetting = () => setting;
export const dateLocale = () => (currentLang() === 'es' ? 'es' : undefined);

export async function initLang() {
  try { const v = await AsyncStorage.getItem(STORE); if (v === 'en' || v === 'es' || v === 'auto') { setting = v; emit(); } } catch {}
}
export async function setLang(v: LangSetting) { setting = v; emit(); try { await AsyncStorage.setItem(STORE, v); } catch {} }

export function tr(key: Key, vars?: Record<string, string | number>): string {
  let s = DICT[currentLang()][key] ?? en[key];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}

// Re-renders the component when the language changes.
export function useT() {
  useSyncExternalStore((cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => setting);
  return tr;
}
