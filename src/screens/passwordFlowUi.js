import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, Label, Primary } from '../components/ui';

export function PasswordFlowLayout({ title, subtitle, children }) {
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, padding: 22, justifyContent: 'center' }}>
        <View style={{ marginBottom: 20 }}>
          <Text style={{ color: C.text, fontSize: 24, fontWeight: '800' }}>{title}</Text>
          <Text style={{ color: C.muted, marginTop: 7, lineHeight: 20 }}>{subtitle}</Text>
        </View>
        <View style={{ backgroundColor: C.card, borderRadius: 18, padding: 18, borderWidth: 1, borderColor: C.border }}>
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function PasswordError({ children }) {
  if (!children) return null;
  return (
    <View accessibilityRole="alert" style={{ backgroundColor: '#FCECEC', borderRadius: 9, padding: 11, marginTop: 14, flexDirection: 'row' }}>
      <Ionicons name="alert-circle-outline" size={18} color={C.danger} />
      <Text style={{ color: C.danger, flex: 1, marginLeft: 7, lineHeight: 20 }}>{children}</Text>
    </View>
  );
}

export function PasswordField({
  label,
  value,
  onChangeText,
  placeholder,
  autoComplete = 'new-password',
  textContentType = 'newPassword',
}) {
  const [visible, setVisible] = useState(false);
  return (
    <View>
      <Label>{label}</Label>
      <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: C.border, borderRadius: 11, backgroundColor: '#fff', marginTop: 3 }}>
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder || label}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={autoComplete}
          textContentType={textContentType}
          style={{ flex: 1, minHeight: 48, paddingHorizontal: 13, color: C.text }}
        />
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          accessibilityState={{ selected: visible }}
          onPress={() => setVisible((current) => !current)}
          style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={20} color={C.muted} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function validatePassword(password) {
  if (password.length < 8) return 'Use at least 8 characters.';
  if (password.length > 72) return 'Password must not exceed 72 characters.';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'For a stronger password, include letters and numbers.';
  return '';
}

export function PasswordStrength({ password }) {
  if (!password) return null;
  const valid = password.length >= 8 && password.length <= 72;
  const strong = valid && /[A-Za-z]/.test(password) && /\d/.test(password)
    && /[^A-Za-z0-9]/.test(password) && password.length >= 12;
  const label = strong ? 'Strong password' : valid && /[A-Za-z]/.test(password) && /\d/.test(password)
    ? 'Good password' : 'Add 8+ characters, letters and numbers';
  return <Text accessibilityRole="text" style={{ color: strong ? C.ok : C.muted, fontSize: 12, marginTop: 7 }}>{label}</Text>;
}

export function emailIsValid(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function FlowPrimary({ title, onPress, loading, disabled, icon }) {
  return <Primary title={title} onPress={onPress} loading={loading} disabled={disabled} icon={icon} style={{ marginTop: 20 }} />;
}
