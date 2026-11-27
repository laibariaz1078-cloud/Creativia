import React, { useEffect } from 'react';
import { Alert, Linking } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createNavigationContainerRef, NavigationContainer } from '@react-navigation/native';
import AppNavigator from './src/navigation/AppNavigator';
import { ToastProvider } from './src/components/Toast';
import * as authApi from './src/api/client';

const navigationRef = createNavigationContainerRef();

export default function App() {
  useEffect(() => {
    let active = true;
    let lastHandledUrl = '';
    authApi.testConnection().catch((error) => {
      console.warn('[CustomStudio API] Startup health check failed.', error?.message || 'Unknown error');
    });
    const handleAuthUrl = async (url) => {
      if (!active || typeof url !== 'string' || !url.startsWith('customstudio://auth/callback')) return;
      if (url === lastHandledUrl) return;
      lastHandledUrl = url;
      try {
        const result = await authApi.handleAuthCallback(url);
        if (!active || !navigationRef.isReady()) return;
        if (result.flow === 'recovery') {
          navigationRef.navigate('ResetPassword', { recovery: true });
        } else {
          navigationRef.navigate('Profile');
        }
      } catch (error) {
        if (active) Alert.alert('Authentication link could not be verified', error.message || 'Request a new link and try again.');
      }
    };

    const subscription = Linking.addEventListener('url', ({ url }) => {
      handleAuthUrl(url);
    });
    Linking.getInitialURL().then(handleAuthUrl).catch((error) => {
      if (active) Alert.alert('Authentication link could not be opened', error.message || 'Try opening the link again.');
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <ToastProvider>
        <NavigationContainer ref={navigationRef}><AppNavigator /></NavigationContainer>
      </ToastProvider>
    </SafeAreaProvider>
  );
}
