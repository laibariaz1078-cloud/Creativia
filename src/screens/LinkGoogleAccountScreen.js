import React from 'react';
import { Text } from 'react-native';
import { C } from '../components/ui';
import { PasswordFlowLayout } from './passwordFlowUi';

export default function LinkGoogleAccountScreen() {
  return (
    <PasswordFlowLayout
      title="Google sign-in unavailable"
      subtitle="Google OAuth is not configured for Supabase. Use email and password to access your account."
    >
      <Text accessibilityRole="text" style={{ color: C.muted, lineHeight: 21, textAlign: 'center', marginTop: 10 }}>
        No Google sign-in or account-linking request was made.
      </Text>
    </PasswordFlowLayout>
  );
}
