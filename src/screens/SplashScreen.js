import React, { useEffect, useRef } from 'react';
import { Animated, Image, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { C } from '../components/ui';
import { LEGAL_VERSION } from '../config/legalDocuments';
import { getPrivacyLaunchRoute } from '../storage/privacyAcknowledgement.cjs';

export default function SplashScreen({ navigation }) {
  const a = useRef(new Animated.Value(0)).current;
  const [startupError, setStartupError] = React.useState('');
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const route = await getPrivacyLaunchRoute(AsyncStorage, LEGAL_VERSION);
        if (active) navigation.replace(route);
      } catch (_error) {
        if (active) setStartupError('We could not check your saved Privacy Policy acknowledgement. Please try again.');
      }
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [a, navigation]);

  const retryStartup = async () => {
    setStartupError('');
    try {
      navigation.replace(await getPrivacyLaunchRoute(AsyncStorage, LEGAL_VERSION));
    } catch (_error) {
      setStartupError('We could not check your saved Privacy Policy acknowledgement. Please try again.');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' }}>
      <StatusBar style="light" />
      <Animated.View style={{ opacity: a, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }], alignItems: 'center' }}>
        <Image
          accessibilityLabel="Custom App Studio document and pencil logo"
          source={require('../../assets/branding/brand-mark.png')}
          resizeMode="contain"
          style={{ width: 250, height: 250 }}
        />
        <Text style={{ color: '#FFFFFF', fontSize: 27, fontWeight: '800', marginTop: 4 }}>Custom App Studio</Text>
      </Animated.View>
      {!!startupError && (
        <View style={{ position: 'absolute', left: 24, right: 24, bottom: 40, alignItems: 'center' }}>
          <Text accessibilityRole="alert" style={{ color: '#FFFFFF', textAlign: 'center', lineHeight: 21 }}>{startupError}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Retry startup" onPress={retryStartup} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 20 }}>
            <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}
