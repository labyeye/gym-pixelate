import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Search, X } from 'lucide-react-native';
import { C } from '../../theme';

/** Header-search popup (same as NestHR). Typing filters the page live; the parent applies `value`. */
export default function SearchModal({
  visible,
  onClose,
  value,
  onChange,
  placeholder = 'Search…',
}: {
  visible: boolean;
  onClose: () => void;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={s.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={s.backdrop} onPress={onClose} />
        <View style={s.card}>
          <Search size={20} color={C.textMuted} />
          <TextInput
            style={s.input}
            value={value}
            onChangeText={onChange}
            placeholder={placeholder}
            placeholderTextColor="#9CA3AF"
            autoFocus
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            onSubmitEditing={onClose}
          />
          {value.length > 0 && (
            <TouchableOpacity onPress={() => onChange('')} hitSlop={8}>
              <X size={16} color={C.textMuted} />
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={onClose} hitSlop={8}>
            <Text style={s.done}>Done</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.45)' },
  card: {
    marginTop: 60,
    marginHorizontal: 16,
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: '#000',
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
  },
  input: { flex: 1, fontSize: 15, color: '#000', paddingVertical: 4 },
  done: { color: C.primary, fontSize: 13 },
});
