import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { font, radius, space, useTheme } from '@/lib/theme';

export type SheetOption = { label: string; onPress: () => void; danger?: boolean };

// Replaces Alert.alert for menus: Android shows at most three alert buttons, so longer menus lost options.
export function ActionSheet({ visible, title, options, onClose }: { visible: boolean; title?: string; options: SheetOption[]; onClose: () => void }) {
  const t = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close menu" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }} onPress={onClose}>
        <SafeAreaView edges={['bottom']} style={{ backgroundColor: t.card, borderTopLeftRadius: radius + 8, borderTopRightRadius: radius + 8 }}>
          <Pressable>
            <View style={{ padding: space.md }}>
              {title ? <Text numberOfLines={2} style={{ color: t.sub, fontSize: font.small, textAlign: 'center', marginBottom: space.sm }}>{title}</Text> : null}
              <ScrollView style={{ maxHeight: 420 }}>
                {options.map((o) => (
                  <Pressable key={o.label} accessibilityRole="button" onPress={() => { onClose(); o.onPress(); }} style={{ paddingVertical: 16, borderTopWidth: 1, borderTopColor: t.border, minHeight: 52, justifyContent: 'center' }}>
                    <Text style={{ fontSize: font.body + 1, textAlign: 'center', color: o.danger ? '#DC2626' : t.text, fontWeight: '600' }}>{o.label}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <Pressable accessibilityRole="button" onPress={onClose} style={{ paddingVertical: 16, marginTop: space.sm, backgroundColor: t.soft, borderRadius: radius, minHeight: 52, justifyContent: 'center' }}>
                <Text style={{ fontSize: font.body + 1, textAlign: 'center', color: t.text, fontWeight: '700' }}>Cancel</Text>
              </Pressable>
            </View>
          </Pressable>
        </SafeAreaView>
      </Pressable>
    </Modal>
  );
}
