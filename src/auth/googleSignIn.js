import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';

export class GoogleSignInError extends Error {
  constructor(message, code = 'GOOGLE_SIGN_IN_FAILED') {
    super(message);
    this.name = 'GoogleSignInError';
    this.code = code;
  }
}

export async function getGoogleIdToken() {
  if (Platform.OS !== 'android') {
    throw new GoogleSignInError('Google sign-in is currently available on Android only.', 'GOOGLE_ANDROID_ONLY');
  }
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    throw new GoogleSignInError(
      'Google sign-in requires an Android development or production build; it is not available in Expo Go.',
      'GOOGLE_NATIVE_BUILD_REQUIRED',
    );
  }

  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
  if (!webClientId) {
    throw new GoogleSignInError(
      'Google sign-in is not configured in this build. Add the Web OAuth client ID and rebuild.',
      'GOOGLE_CLIENT_ID_MISSING',
    );
  }

  let google;
  try {
    google = require('@react-native-google-signin/google-signin');
  } catch (_error) {
    throw new GoogleSignInError(
      'The native Google sign-in module is unavailable. Install an Android development build.',
      'GOOGLE_NATIVE_BUILD_REQUIRED',
    );
  }

  google.GoogleSignin.configure({ webClientId, offlineAccess: false });
  try {
    await google.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const result = await google.GoogleSignin.signIn();
    if (result.type === 'cancelled') return null;
    if (!result.data?.idToken) {
      throw new GoogleSignInError('Google did not return an ID token. Check OAuth client configuration.');
    }
    return result.data.idToken;
  } catch (error) {
    if (error instanceof GoogleSignInError) throw error;
    if (error.code === google.statusCodes?.SIGN_IN_CANCELLED) return null;
    if (error.code === google.statusCodes?.PLAY_SERVICES_NOT_AVAILABLE) {
      throw new GoogleSignInError('Google Play Services is unavailable or needs updating.');
    }
    throw new GoogleSignInError('Google sign-in failed. Check your connection and try again.');
  }
}
