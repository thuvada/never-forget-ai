import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { font, palette, radius, space, useTheme } from '@/lib/theme';

export default function Login() {
  const t = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [busy, setBusy] = useState(false);

  const input = { backgroundColor: t.card, color: t.text, borderRadius: radius, padding: space.md, fontSize: font.body, borderWidth: 1, borderColor: t.border, marginBottom: space.sm } as const;

  const submit = async () => {
    setBusy(true);
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        if (!data.session) Alert.alert('Check your email', 'We sent a confirmation link. Open it, then sign in.');
      }
    } catch (e: any) {
      Alert.alert('Could not continue', e.message ?? 'Please try again');
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    if (!email.trim()) return Alert.alert('Enter your email first');
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    Alert.alert(error ? 'Could not send' : 'Check your email', error?.message ?? 'We sent a password reset link.');
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: t.bg, justifyContent: 'center', padding: space.lg }}>
      <Text style={{ fontSize: font.title, fontWeight: '800', color: t.text }}>Never Forget AI</Text>
      <Text style={{ fontSize: font.body, color: t.sub, marginBottom: space.lg }}>Remember Everything. Worry About Nothing.</Text>
      <TextInput accessibilityLabel="Email" autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="Email" placeholderTextColor={t.sub} value={email} onChangeText={setEmail} style={input} />
      <TextInput accessibilityLabel="Password" secureTextEntry autoComplete={mode === 'in' ? 'current-password' : 'new-password'} placeholder="Password (8+ characters)" placeholderTextColor={t.sub} value={password} onChangeText={setPassword} style={input} />
      <Pressable accessibilityRole="button" disabled={busy || !email || password.length < 8} onPress={submit} style={{ backgroundColor: palette.navy, opacity: busy || !email || password.length < 8 ? 0.5 : 1, padding: space.md, borderRadius: radius, alignItems: 'center', marginTop: space.sm }}>
        <Text style={{ color: '#fff', fontSize: font.body, fontWeight: '700' }}>{mode === 'in' ? 'Sign in' : 'Create account'}</Text>
      </Pressable>
      <Pressable onPress={() => setMode(mode === 'in' ? 'up' : 'in')} style={{ padding: space.md, alignItems: 'center' }}>
        <Text style={{ color: t.accent, fontSize: font.body }}>{mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'}</Text>
      </Pressable>
      {mode === 'in' && <Pressable onPress={forgot} style={{ alignItems: 'center' }}><Text style={{ color: t.sub, fontSize: font.small }}>Forgot password?</Text></Pressable>}
    </KeyboardAvoidingView>
  );
}
