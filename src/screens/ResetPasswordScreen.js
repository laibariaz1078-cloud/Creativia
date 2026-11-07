import React, { useState } from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { C } from '../components/ui';
import * as authApi from '../api/client';
import {
  FlowPrimary,
  PasswordError,
  PasswordField,
  PasswordFlowLayout,
  PasswordStrength,
  validatePassword,
} from './passwordFlowUi';

export default function ResetPasswordScreen({ route, navigation }) {
  const { email, resetAuthorization } = route.params || {};
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const submit = async () => {
    if (busy) return;
    if (!email || !resetAuthorization) {
      setError('Password reset authorization is missing or expired. Start again from Forgot password.');
      return;
    }
    const validationError = validatePassword(newPassword);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      await authApi.resetPassword({ email, resetAuthorization, newPassword, confirmPassword });
      setSuccess(true);
    } catch (requestError) {
      const messages = {
        PASSWORD_RESET_AUTHORIZATION_INVALID: 'Password reset authorization is invalid or expired. Request a new code.',
        PASSWORD_RESET_AUTHORIZATION_EXPIRED: 'Password reset authorization has expired. Request a new code.',
      };
      setError(messages[requestError.code] || requestError.message || 'Unable to reset your password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PasswordFlowLayout
      title={success ? 'Password updated' : 'Create a new password'}
      subtitle={success
        ? 'Your password has been reset. Sign in with your new password.'
        : 'Choose a strong password for your account.'}
    >
      {success ? (
        <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate('Login')} style={successButton}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>Back to sign in</Text>
        </TouchableOpacity>
      ) : (
        <>
          <PasswordField label="New password" value={newPassword} onChangeText={(value) => { setNewPassword(value); setError(''); }} />
          <PasswordStrength password={newPassword} />
          <PasswordField label="Confirm new password" value={confirmPassword} onChangeText={(value) => { setConfirmPassword(value); setError(''); }} />
          <PasswordError>{error}</PasswordError>
          <FlowPrimary title="Reset password" icon="lock-closed-outline" loading={busy} disabled={busy} onPress={submit} />
        </>
      )}
    </PasswordFlowLayout>
  );
}

const successButton = {
  minHeight: 48, borderRadius: 12, backgroundColor: C.primary,
  alignItems: 'center', justifyContent: 'center', marginTop: 10,
};
