import React, { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, Label, Primary } from '../components/ui';
import * as authApi from '../api/client';
import { LEGAL_VERSION } from '../config/legalDocuments';

function validate({ mode, name, email, password, legalAccepted }) {
  if (mode === 'Register' && name.trim().length < 2) return 'Enter your name (at least 2 characters).';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a valid email address.';
  if (mode === 'Register' && password.length < 8) return 'Password must be at least 8 characters.';
  if (password.length === 0) return 'Enter your password.';
  if (password.length > 72) return 'Password must not exceed 72 characters.';
  if (mode === 'Register' && !legalAccepted) return 'Please read and accept the Privacy Policy and Terms & Conditions to create an account.';
  return '';
}

function errorMessage(error) {
  if (error.code === 'EMAIL_CONFIRMATION_REQUIRED') {
    return 'Check your email and open the verification link to finish creating your account.';
  }
  if (error.code === 'ACCOUNT_ALREADY_EXISTS') {
    return 'An account already exists for this email. Sign in or reset its password.';
  }
  if (error.code === 'EMAIL_NOT_CONFIRMED') {
    return 'Confirm your email before signing in.';
  }
  if (error.code === 'SUPABASE_NOT_CONFIGURED') {
    return 'Supabase is not configured in this build. You can continue using the app and your local designs as a guest.';
  }
  if (error.code === 'NETWORK_ERROR') {
    return 'Could not reach Supabase. Check your internet connection and try again. Your local designs remain available.';
  }
  if (error.code === 'AUTH_REQUIRED') {
    return 'The account service could not verify your sign-in. Check your email and password, then try again, or continue as a guest.';
  }
  if (error.code === 'GOOGLE_ACCOUNT_ALREADY_LINKED') {
    return error.message;
  }
  if (error.code === 'GOOGLE_TOKEN_INVALID') {
    return 'Google could not verify this sign-in. Choose your account and try again.';
  }
  if (error.code === 'GOOGLE_NATIVE_BUILD_REQUIRED') {
    return 'Google sign-in needs the installed Android app build. It is not available in Expo Go.';
  }
  if (error.code === 'GOOGLE_CLIENT_ID_MISSING') {
    return 'Google sign-in is not configured in this build. Contact support.';
  }
  if (error.code === 'GOOGLE_AUTH_NOT_CONFIGURED') {
    return 'Google sign-in is not enabled for this Supabase project. Contact support.';
  }
  const firstDetail = Array.isArray(error.details) ? error.details[0]?.message : null;
  return firstDetail || error.message || 'Please try again.';
}

export default function AuthScreen({ route, navigation }) {
  const mode = route.name;
  const isRegister = mode === 'Register';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const busyRef = useRef(false);

  const navigateAfterLogin = () => {
    const returnToSubscription = route.params?.returnTo === 'Subscription';
    const selectedPlan = ['monthly', 'yearly'].includes(route.params?.selectedPlan)
      ? route.params.selectedPlan
      : undefined;
    navigation.navigate(
      returnToSubscription ? 'Subscription' : 'Profile',
      returnToSubscription && selectedPlan ? { selectedPlan } : undefined,
    );
  };

  const submit = async () => {
    if (busyRef.current) return;
    const validationError = validate({ mode, name, email, password, legalAccepted });
    if (validationError) {
      setError(validationError);
      return;
    }

    setError('');
    busyRef.current = true;
    setBusy(true);
    try {
      if (isRegister) {
        await authApi.register({ name: name.trim(), email: email.trim().toLowerCase(), password, legalVersion: LEGAL_VERSION });
      } else {
        await authApi.login({ email: email.trim().toLowerCase(), password });
      }
      navigateAfterLogin();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const continueWithGoogle = async () => {
    if (busyRef.current) return;
    if (!legalAccepted) {
      setError('Please read and accept the Privacy Policy and Terms & Conditions before continuing with Google.');
      return;
    }

    setError('');
    busyRef.current = true;
    setBusy(true);
    try {
      const result = await authApi.googleLogin({ legalVersion: LEGAL_VERSION });
      if (!result?.cancelled) navigateAfterLogin();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const setField = (setter) => (value) => {
    setter(value);
    if (error) setError('');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, padding: 22, justifyContent: 'center' }}>
        <View style={{ alignItems: 'center', marginBottom: 22 }}>
          <View style={{ width: 58, height: 58, borderRadius: 18, backgroundColor: '#E8E9FB', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
            <Ionicons name="person-circle-outline" size={34} color={C.primary} />
          </View>
          <Text style={{ color: C.text, fontSize: 24, fontWeight: '800' }}>{isRegister ? 'Create your account' : 'Welcome back'}</Text>
          <Text style={{ color: C.muted, textAlign: 'center', marginTop: 7, lineHeight: 20 }}>
            {isRegister ? 'Sign up to access your account. Your designs stay on this device.' : 'Sign in to your account, or continue using the app as a guest.'}
          </Text>
        </View>

        <View style={{ backgroundColor: C.card, borderRadius: 18, padding: 18, borderWidth: 1, borderColor: C.border }}>
          {isRegister && (
            <View>
              <Label>Name</Label>
              <TextInput
                accessibilityLabel="Name"
                value={name}
                onChangeText={setField(setName)}
                placeholder="Your name"
                autoCapitalize="words"
                autoComplete="name"
                returnKeyType="next"
                style={inputStyle}
              />
            </View>
          )}
          <View>
            <Label>Email</Label>
            <TextInput
              accessibilityLabel="Email"
              value={email}
              onChangeText={setField(setEmail)}
              placeholder="you@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="next"
              style={inputStyle}
            />
          </View>
          <View>
            <Label>Password</Label>
            <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: C.border, borderRadius: 11, backgroundColor: '#fff', marginTop: 3 }}>
              <TextInput
                accessibilityLabel="Password"
                value={password}
                onChangeText={setField(setPassword)}
                placeholder={isRegister ? 'At least 8 characters' : 'Your password'}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete={isRegister ? 'new-password' : 'password'}
                textContentType={isRegister ? 'newPassword' : 'password'}
                returnKeyType="done"
                onSubmitEditing={submit}
                style={{ flex: 1, minHeight: 48, paddingHorizontal: 13, color: C.text }}
              />
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                accessibilityState={{ selected: showPassword }}
                onPress={() => setShowPassword((visible) => !visible)}
                style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
              >
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={C.muted} />
              </TouchableOpacity>
            </View>
          </View>

          {(isRegister || Platform.OS === 'android') && (
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: 14 }}>
              <TouchableOpacity
                accessibilityRole="checkbox"
                accessibilityLabel="Accept Privacy Policy and Terms & Conditions"
                accessibilityState={{ checked: legalAccepted }}
                onPress={() => {
                  setLegalAccepted((accepted) => !accepted);
                  if (error) setError('');
                }}
                style={{ width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', marginLeft: -8 }}
              >
                <Ionicons name={legalAccepted ? 'checkbox' : 'square-outline'} size={22} color={legalAccepted ? C.primary : C.muted} />
              </TouchableOpacity>
              <Text style={{ flex: 1, color: C.muted, fontSize: 13, lineHeight: 20, paddingTop: 11 }}>
                I agree to the{' '}
                <Text accessibilityRole="link" onPress={() => navigation.navigate('PrivacyPolicy')} style={{ color: C.primary, fontWeight: '700' }}>Privacy Policy</Text>
                {' '}and{' '}
                <Text accessibilityRole="link" onPress={() => navigation.navigate('TermsConditions')} style={{ color: C.primary, fontWeight: '700' }}>Terms & Conditions</Text>.
                {' '}Version {LEGAL_VERSION}.
              </Text>
            </View>
          )}

          {!!error && (
            <View accessibilityRole="alert" style={{ backgroundColor: '#FCECEC', borderRadius: 9, padding: 11, marginTop: 14, flexDirection: 'row' }}>
              <Ionicons name="alert-circle-outline" size={18} color={C.danger} />
              <Text style={{ color: C.danger, flex: 1, marginLeft: 7, lineHeight: 20 }}>{error}</Text>
            </View>
          )}

          <Primary
            title={isRegister ? 'Create account' : 'Sign in'}
            icon={isRegister ? 'person-add-outline' : 'log-in-outline'}
            loading={busy}
            disabled={busy}
            onPress={submit}
            style={{ marginTop: 20 }}
          />
          {Platform.OS === 'android' && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Continue with Google"
              accessibilityState={{ disabled: busy, busy }}
              disabled={busy}
              onPress={continueWithGoogle}
              style={{
                minHeight: 48,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: C.border,
                backgroundColor: '#fff',
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'row',
                marginTop: isRegister ? 10 : 4,
                opacity: busy ? 0.7 : 1,
              }}
            >
              {busy
                ? <ActivityIndicator size="small" color={C.primary} />
                : <Ionicons name="logo-google" size={18} color="#4285F4" />}
              <Text style={{ color: C.text, fontWeight: '700', marginLeft: 9 }}>
                {busy ? 'Connecting to Google…' : 'Continue with Google'}
              </Text>
            </TouchableOpacity>
          )}
          {!isRegister && (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => navigation.navigate('ForgotPassword')}
              style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center', marginTop: 4 }}
            >
              <Text style={{ color: C.primary, fontWeight: '700' }}>Forgot password?</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => navigation.replace(isRegister ? 'Login' : 'Register', route.params)}
            style={{ minHeight: 48, justifyContent: 'center', alignItems: 'center', marginTop: 6 }}
          >
            <Text style={{ color: C.primary, fontWeight: '700' }}>
              {isRegister ? 'Already have an account? Sign in' : 'New here? Create an account'}
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => navigation.navigate('Home')}
          style={{ minHeight: 52, justifyContent: 'center', alignItems: 'center', marginTop: 14 }}
        >
          <Text style={{ color: C.muted, fontWeight: '600' }}>Continue as guest</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const inputStyle = {
  minHeight: 48,
  borderWidth: 1,
  borderColor: C.border,
  borderRadius: 11,
  backgroundColor: '#fff',
  marginTop: 3,
  paddingHorizontal: 13,
  color: C.text,
};
