import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Linking, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { C, Label, Primary, RADIUS, SPACE, TYPE } from '../components/ui';
import { InfoCard, InfoHero, InfoPage, InfoText } from '../components/InfoPage';

const SUPPORT_EMAIL = 'laibariaz1078@gmail.com';

export default function ContactUsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState('info');
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastOffset = useRef(new Animated.Value(12)).current;
  const toastTimer = useRef(null);

  const showAnimatedToast = useCallback((text, type = 'info') => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToastMessage(text);
    setToastType(type);
    toastOpacity.setValue(0);
    toastOffset.setValue(12);
    Animated.parallel([
      Animated.timing(toastOpacity, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.timing(toastOffset, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start();
    toastTimer.current = setTimeout(() => {
      Animated.parallel([
        Animated.timing(toastOpacity, { toValue: 0, duration: 180, useNativeDriver: true }),
        Animated.timing(toastOffset, { toValue: 12, duration: 180, useNativeDriver: true }),
      ]).start(({ finished }) => {
        if (finished) setToastMessage('');
      });
    }, 2600);
  }, [toastOffset, toastOpacity]);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  const sendMessage = async () => {
    const cleanEmail = email.trim();
    const cleanMessage = message.trim();
    if (!cleanEmail || !cleanMessage) return;

    const subject = encodeURIComponent('CustomApp Studio Support');
    const body = encodeURIComponent(`${cleanMessage}\n\nReply to: ${cleanEmail}`);
    const mailtoUrl = `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`;

    try {
      const canOpen = await Linking.canOpenURL(mailtoUrl);
      if (!canOpen) {
        showAnimatedToast('No email app found on this device', 'error');
        return;
      }
      await Linking.openURL(mailtoUrl);
      showAnimatedToast('Opening your email app');
    } catch (_error) {
      showAnimatedToast('Could not open your email app', 'error');
    }
  };

  return (
    <View style={styles.screen}>
      <InfoPage>
        <InfoHero
          eyebrow="WE’RE HERE TO HELP"
          title="Get in touch"
          description="Prepare a support email using the email app on your device."
          icon="chatbubble-ellipses-outline"
        />
        <InfoCard title="Email support" icon="mail-outline">
          <InfoText>Your email app will open with your message ready. Review it and tap Send to deliver it.</InfoText>
          <Label>Your email address</Label>
          <TextInput
            accessibilityLabel="Your email address"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={254}
            style={styles.input}
          />
          <Label>Message</Label>
          <TextInput
            accessibilityLabel="Support message"
            value={message}
            onChangeText={setMessage}
            placeholder="Tell us how we can help"
            multiline
            maxLength={4000}
            textAlignVertical="top"
            style={[styles.input, styles.messageInput]}
          />
          <Primary
            title="Send message"
            icon="send-outline"
            style={styles.emailButton}
            onPress={sendMessage}
            disabled={!email.trim() || !message.trim()}
          />
        </InfoCard>
        <InfoCard title="What can I ask about?" icon="help-circle-outline">
          {['Using a template or editor tool', 'Saving, reopening or exporting a design', 'Reporting an issue or sharing feedback'].map((item) => (
            <View key={item} style={styles.bulletRow}>
              <Ionicons name="checkmark-circle-outline" size={17} color={C.accent} />
              <Text style={styles.bulletText}>{item}</Text>
            </View>
          ))}
        </InfoCard>
        <Primary title="Read the FAQ" icon="help-circle-outline" style={styles.emailButton} onPress={() => navigation.navigate('FAQ')} />
        <Primary title="Open How to Use" icon="book-outline" style={styles.guideButton} onPress={() => navigation.navigate('HowToUse')} />
      </InfoPage>
      {toastMessage ? (
        <Animated.View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          pointerEvents="none"
          style={[
            styles.toast,
            {
              bottom: Math.max(16, insets.bottom + 12),
              opacity: toastOpacity,
              transform: [{ translateY: toastOffset }],
            },
          ]}
        >
          <Ionicons
            name={toastType === 'error' ? 'alert-circle' : 'information-circle'}
            size={21}
            color={toastType === 'error' ? C.danger : C.accent}
          />
          <Text style={styles.toastText}>{toastMessage}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  input: { minHeight: 48, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: '#FFFFFF', paddingHorizontal: SPACE.md, color: C.text, marginTop: 4 },
  messageInput: { minHeight: 128, paddingTop: SPACE.sm },
  emailButton: { backgroundColor: C.accent, minHeight: 52, marginTop: SPACE.md },
  guideButton: { minHeight: 52, marginTop: SPACE.sm },
  bulletRow: { minHeight: 37, flexDirection: 'row', alignItems: 'center' },
  bulletText: { color: C.text, fontSize: TYPE.body, marginLeft: SPACE.sm, flex: 1 },
  toast: { position: 'absolute', zIndex: 10000, elevation: 10000, alignSelf: 'center', left: SPACE.md, right: SPACE.md, maxWidth: 560, minHeight: 48, borderRadius: RADIUS.md, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.border, paddingHorizontal: SPACE.md, paddingVertical: SPACE.xs, flexDirection: 'row', alignItems: 'center', shadowColor: '#000000', shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  toastText: { flex: 1, color: C.text, fontSize: TYPE.body, fontWeight: '700', marginLeft: SPACE.sm },
});
