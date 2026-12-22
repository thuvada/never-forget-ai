import { Alert } from 'react-native';
import { supabase } from './supabase';

export async function getAiConsent(): Promise<boolean> {
  const { data } = await supabase.from('profiles').select('ai_consent').maybeSingle();
  return !!data?.ai_consent;
}

export async function setAiConsent(v: boolean) {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error('Not signed in');
  const { error } = await supabase.from('profiles').update({ ai_consent: v }).eq('id', u.user.id);
  if (error) throw error;
}

// Asks once, in plain words, before any text is sent to the AI provider. Returns true if the assistant may be used.
export async function ensureAiConsent(): Promise<boolean> {
  try { if (await getAiConsent()) return true; } catch { return false; }
  return new Promise((resolve) => {
    Alert.alert(
      'Use AI to understand your reminder?',
      'To turn what you type or say into a reminder, the text is sent over the internet to an AI provider (Anthropic) so it can read that request. If you use voice, your phone\'s speech recognition (Apple or Google) turns speech into text first.\n\nYou can still add reminders by hand, and you can change this any time in Profile.',
      [
        { text: 'Not now', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Allow', onPress: async () => { try { await setAiConsent(true); resolve(true); } catch { resolve(false); } } },
      ],
      { cancelable: false },
    );
  });
}
