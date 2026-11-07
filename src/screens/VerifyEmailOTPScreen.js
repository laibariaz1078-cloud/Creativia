import React, { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity } from 'react-native';
import { C, Label } from '../components/ui';
import * as authApi from '../api/client';
import { FlowPrimary, PasswordError, PasswordFlowLayout } from './passwordFlowUi';

const RESEND_SECONDS = 60;

export default function VerifyEmailOTPScreen({ route, navigation }) {
  const email = route.params?.email || '';
  const [code, setCode] = useState('');
  const [countdown, setCountdown] = useState(Math.max(0, Number(route.params?.retryAfterSeconds) || RESEND_SECONDS));
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (countdown <= 0) return undefined;
    const timer = setInterval(() => setCountdown((remaining) => Math.max(0, remaining - 1)), 1000);
    return () => clearInterval(timer);
  }, [countdown > 0]);

  const verify = async () => {
    if (busy) return;
    if (!/^\d{4}$/.test(code)) {
      setError('Enter the four-digit verification code.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await authApi.verifyPasswordResetCode({ email, code });
      navigation.navigate('ResetPassword', {
        email,
        resetAuthorization: result.resetAuthorization,
      });
    } catch (requestError) {
      const messages = {
        PASSWORD_RESET_CODE_INVALID: 'That code is not valid. Check it and try again.',
        PASSWORD_RESET_CODE_EXPIRED: 'That code has expired. Request a new code.',
        PASSWORD_RESET_ATTEMPTS_EXCEEDED: 'Too many incorrect attempts. Request a new code.',
        RATE_LIMITED: 'Too many attempts. Please wait before trying again.',
      };
      setError(messages[requestError.code] || requestError.message || 'Unable to verify this code.');
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (resending || countdown > 0) return;
    setResending(true);
    setError('');
    try {
      const result = await authApi.requestPasswordReset(email);
      setCode('');
      setCountdown(Math.max(1, Number(result.retryAfterSeconds) || RESEND_SECONDS));
    } catch (requestError) {
      setError(requestError.message || 'Unable to send a new verification code.');
    } finally {
      setResending(false);
    }
  };

  return (
    <PasswordFlowLayout
      title="Verify your email"
      subtitle={`Enter the four-digit code sent to ${email}. The code expires in 5 minutes.`}
    >
      <Label>Verification code</Label>
      <TextInput
        accessibilityLabel="Four-digit verification code"
        value={code}
        onChangeText={(value) => { setCode(value.replace(/\D/g, '').slice(0, 4)); setError(''); }}
        placeholder="0000"
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={4}
        returnKeyType="done"
        onSubmitEditing={verify}
        style={codeStyle}
      />
      <PasswordError>{error}</PasswordError>
      <FlowPrimary title="Verify code" icon="checkmark-circle-outline" loading={busy} disabled={busy} onPress={verify} />
      <TouchableOpacity
        accessibilityRole="button"
        disabled={countdown > 0 || resending}
        onPress={resend}
        style={{ minHeight: 48, justifyContent: 'center', alignItems: 'center', marginTop: 6 }}
      >
        <Text style={{ color: countdown > 0 || resending ? C.muted : C.primary, fontWeight: '700' }}>
          {resending ? 'Sending code…' : countdown > 0 ? `Resend code in ${countdown}s` : 'Resend code'}
        </Text>
      </TouchableOpacity>
    </PasswordFlowLayout>
  );
}

const codeStyle = {
  minHeight: 56, borderWidth: 1, borderColor: C.border, borderRadius: 11,
  backgroundColor: '#fff', marginTop: 3, paddingHorizontal: 13, color: C.text,
  fontSize: 24, fontWeight: '700', letterSpacing: 10, textAlign: 'center',
};
