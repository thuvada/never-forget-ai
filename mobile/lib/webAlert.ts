// react-native-web ships Alert.alert as a no-op, so on the web every message
// (errors, confirmations, "check your email") was silently dropped.
// This shim routes it to the browser's alert/confirm. Native is untouched.
import { Alert, Platform } from 'react-native';

if (Platform.OS === 'web' && typeof window !== 'undefined') {
  (Alert as any).alert = (title: string, message?: string, buttons?: { text?: string; style?: string; onPress?: () => void }[]) => {
    const text = [title, message].filter(Boolean).join('\n\n');
    const list = buttons ?? [];
    const cancel = list.find((b) => b.style === 'cancel');
    const actions = list.filter((b) => b.style !== 'cancel');
    if (actions.length === 0) {
      window.alert(text);
      cancel?.onPress?.();
      return;
    }
    if (list.length <= 1) {
      window.alert(text);
      actions[0].onPress?.();
      return;
    }
    // Browsers only offer OK/Cancel; OK runs the last non-cancel action.
    if (window.confirm(text)) actions[actions.length - 1].onPress?.();
    else cancel?.onPress?.();
  };
}
