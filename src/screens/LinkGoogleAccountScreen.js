import React, { useState } from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { C } from '../components/ui';
import * as authApi from '../api/client';
import { getGoogleIdToken } from '../auth/googleSignIn';
import {
  FlowPrimary,
  PasswordError,
  PasswordField,
  PasswordFlowLayout,
} from './passwordFlowUi';

export default function LinkGoogleAccountScreen({ navigation }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const submit = async () => {
    if (busy) return;
    if (!currentPassword) {
      setError('Enter your current account password to confirm linking.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const idToken = await getGoogleIdToken();
      if (!idToken) return;
      await authApi.linkGoogleAccount({ idToken, currentPassword });
      setSuccess(true);
    } catch (requestError) {
      const messages = {
        AUTH_REQUIRED: 'Your sign-in has expired. Sign in again before linking Google.',
        CURRENT_PASSWORD_INVALID: 'The current account password is incorrect.',
        GOOGLE_EMAIL_MISMATCH: 'Use the Google account with the same verified email as this account.',
        GOOGLE_ACCOUNT_ALREADY_LINKED: 'This Google account is already linked to another account.',
        GOOGLE_AUTH_NOT_CONFIGURED: 'Google sign-in is not configured on the account service yet.',
      };
      setError(messages[requestError.code] || requestError.message || 'Unable to link Google sign-in.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PasswordFlowLayout
      title={success ? 'Google account linked' : 'Link Google sign-in'}
      subtitle={success
        ? 'Google sign-in is now linked to your existing account. Your profile and designs are unchanged.'
        : 'Confirm your password, then choose the Google account whose verified email matches your account email.'}
    >
      {success ? (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => navigation.goBack()}
          style={successButton}
        >
          <Text style={{ color: '#fff', fontWeight: '700' }}>Back to profile</Text>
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
          <PasswordError>{error}</PasswordError>
          <FlowPrimary
            title="Verify and link Google"
            icon="logo-google"
            loading={busy}
            disabled={busy}
            onPress={submit}
          />
        </>
      )}
    </PasswordFlowLayout>
  );
}

const successButton = {
  minHeight: 48,
  borderRadius: 12,
  backgroundColor: C.primary,
  alignItems: 'center',
  justifyContent: 'center',
  marginTop: 10,
};
