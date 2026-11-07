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

export default function ChangePasswordScreen({ navigation }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const submit = async () => {
    if (busy) return;
    if (!currentPassword) {
      setError('Enter your current password.');
      return;
    }
    const validationError = validatePassword(newPassword);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      await authApi.changePassword({ currentPassword, newPassword, confirmPassword });
      setSuccess(true);
    } catch (requestError) {
      const messages = {
        CURRENT_PASSWORD_INVALID: 'The current password is incorrect.',
        PASSWORD_UNCHANGED: 'Choose a new password different from your current password.',
        AUTH_REQUIRED: 'Your sign-in has expired. Sign in again before changing your password.',
      };
      setError(messages[requestError.code] || requestError.message || 'Unable to change your password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PasswordFlowLayout
      title={success ? 'Password changed' : 'Change password'}
      subtitle={success
        ? 'For your security, your other sessions were signed out. Sign in again with your new password.'
        : 'Confirm your current password, then choose a new one.'}
    >
      {success ? (
        <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate('Login')} style={successButton}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>Sign in again</Text>
        </TouchableOpacity>
      ) : (
        <>
          <PasswordField
            label="Current password"
            value={currentPassword}
            onChangeText={(value) => { setCurrentPassword(value); setError(''); }}
            autoComplete="current-password"
            textContentType="password"
          />
          <PasswordField label="New password" value={newPassword} onChangeText={(value) => { setNewPassword(value); setError(''); }} />
          <PasswordStrength password={newPassword} />
          <PasswordField label="Confirm new password" value={confirmPassword} onChangeText={(value) => { setConfirmPassword(value); setError(''); }} />
          <PasswordError>{error}</PasswordError>
          <FlowPrimary title="Change password" icon="lock-closed-outline" loading={busy} disabled={busy} onPress={submit} />
        </>
      )}
    </PasswordFlowLayout>
  );
}

const successButton = {
  minHeight: 48, borderRadius: 12, backgroundColor: C.primary,
  alignItems: 'center', justifyContent: 'center', marginTop: 10,
};
