import { useColorScheme } from 'react-native';

export const palette = {
  navy: '#0B1F3A',
  blue: '#3B82F6',
  softBlue: '#DCE9FB',
  white: '#FFFFFF',
  danger: '#DC2626',
  success: '#16A34A',
};

export const categoryColors: Record<string, string> = {
  General: '#3B82F6', Health: '#EF4444', Bills: '#F59E0B', Vehicle: '#6366F1', Family: '#EC4899',
  Home: '#10B981', Work: '#0EA5E9', Shopping: '#8B5CF6', Travel: '#14B8A6', Documents: '#64748B',
};

export function useTheme() {
  const dark = useColorScheme() === 'dark';
  return {
    dark,
    bg: dark ? '#071426' : '#F4F8FE',
    card: dark ? '#0F2A4A' : palette.white,
    text: dark ? '#F1F5F9' : palette.navy,
    sub: dark ? '#9FB3CC' : '#5B6B82',
    border: dark ? '#1E3A5F' : '#E2EAF5',
    accent: palette.blue,
    soft: dark ? '#14335A' : palette.softBlue,
  };
}

export const radius = 20;
export const space = { xs: 6, sm: 10, md: 16, lg: 24 };
export const font = { body: 17, small: 14, title: 28, h2: 20 }; // large readable type
