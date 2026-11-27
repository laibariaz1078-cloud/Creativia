import React, { useState } from 'react';
import { Text, TextInput, TouchableOpacity } from 'react-native';
import { C, Label } from '../components/ui';
import * as authApi from '../api/client';
import { emailIsValid, FlowPrimary, PasswordError, PasswordFlowLayout } from './passwordFlowUi';

export default function ForgotPasswordScreen({ navigation }) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (busy) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (!emailIsValid(normalizedEmail)) {
      setError('Enter a valid email address.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const result = await authApi.requestPasswordReset(normalizedEmail);
      navigation.navigate('VerifyEmailOTP', {
        email: normalizedEmail,
        retryAfterSeconds: 60,
        message: result.message,
      });
    } catch (requestError) {
      setError(requestError.code === 'PASSWORD_RESET_EMAIL_NOT_CONFIGURED'
        ? 'Password reset email is temporarily unavailable. Please try again later.'
        : requestError.message || 'Unable to send a verification code. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PasswordFlowLayout
      title="Forgot password?"
      subtitle="Enter your account email. If an account exists, we’ll send a verification code."
    >
      <Label>Email</Label>
      <TextInput
        accessibilityLabel="Email"
        value={email}
        onChangeText={(value) => { setEmail(value); setError(''); }}
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="send"
        onSubmitEditing={submit}
        style={inputStyle}
      />
      <PasswordError>{error}</PasswordError>
      <FlowPrimary title="Send verification code" icon="mail-outline" loading={busy} disabled={busy} onPress={submit} />
      <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate('Login')} style={linkStyle}>
        <Text style={{ color: C.primary, fontWeight: '700' }}>Back to sign in</Text>
      </TouchableOpacity>
    </PasswordFlowLayout>
  );
}

const inputStyle = {
  minHeight: 48, borderWidth: 1, borderColor: C.border, borderRadius: 11,
  backgroundColor: '#fff', marginTop: 3, paddingHorizontal: 13, color: C.text,
};
const linkStyle = { minHeight: 48, justifyContent: 'center', alignItems: 'center', marginTop: 6 };
