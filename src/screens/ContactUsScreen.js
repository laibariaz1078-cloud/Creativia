import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, Label, Primary, RADIUS, SPACE, TYPE } from '../components/ui';
import { InfoCard, InfoHero, InfoPage, InfoText } from '../components/InfoPage';
import * as api from '../api/client';
import { SUPPORT_EMAIL_PATTERN } from '../config/supportConfig';
import { useToast } from '../components/Toast';
const { supportErrorMessage } = require('../utils/supportMessages.cjs');

export default function ContactUsScreen({ navigation }) {
  const showToast = useToast();
  const [support, setSupport] = useState({ loading: true, configured: false, supportEmail: null, error: '' });
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let active = true;
    api.getSupportConfig()
      .then((config) => {
        if (active) setSupport({ loading: false, configured: config.configured === true, supportEmail: config.supportEmail || null, error: '' });
      })
      .catch((error) => {
        if (active) setSupport({ loading: false, configured: false, supportEmail: null, error: supportErrorMessage(error) });
      });
    return () => { active = false; };
  }, []);

  const sendMessage = async () => {
    if (sending) return;
    const cleanEmail = email.trim();
    const cleanMessage = message.trim();
    if (!SUPPORT_EMAIL_PATTERN.test(cleanEmail) || cleanEmail.length > 254) {
      setSendError('Enter a valid email address so support can reply.');
      return;
    }
    if (cleanMessage.length < 10 || cleanMessage.length > 4000) {
      setSendError('Your message must be between 10 and 4,000 characters.');
      return;
    }

    setSending(true);
    setSendError('');
    setSent(false);
    try {
      await api.sendSupportMessage({ email: cleanEmail, message: cleanMessage });
      setMessage('');
      setSent(true);
      showToast('Support email service accepted your message.');
    } catch (error) {
      setSendError(supportErrorMessage(error));
    } finally {
      setSending(false);
    }
  };

  const emailSupportAvailable = support.configured && SUPPORT_EMAIL_PATTERN.test(support.supportEmail || '');

  return (
    <InfoPage>
      <InfoHero
        eyebrow="WE’RE HERE TO HELP"
        title="Get in touch"
        description={emailSupportAvailable
          ? 'Send a message to the Custom App Studio support team.'
          : 'Browse the FAQ and step-by-step guide. Email support is not available until the server is configured.'}
        icon="chatbubble-ellipses-outline"
      />
      <InfoCard title="Email support" icon="mail-outline">
        <InfoText>Share a short description of the issue and the steps you took. Do not include passwords, payment details, or other sensitive information.</InfoText>
        {support.loading ? (
          <Text accessibilityRole="text" style={styles.status}>Checking support availability…</Text>
        ) : emailSupportAvailable ? (
          <>
            <Text selectable style={styles.email}>{support.supportEmail}</Text>
            <Label>Your email address</Label>
            <TextInput
              accessibilityLabel="Your email address"
              value={email}
              onChangeText={(value) => { setEmail(value); setSendError(''); setSent(false); }}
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
              onChangeText={(value) => { setMessage(value); setSendError(''); setSent(false); }}
              placeholder="Tell us how we can help (10–4,000 characters)"
              multiline
              maxLength={4000}
              textAlignVertical="top"
              style={[styles.input, styles.messageInput]}
            />
            <Text style={styles.hint}>Your message is sent to support through the app’s server. Your email address is used only so support can reply.</Text>
            {!!sendError && <Text accessibilityRole="alert" style={styles.error}>{sendError}</Text>}
            {sent && <Text accessibilityRole="text" style={styles.success}>The support email service accepted your message. Delivery to the inbox may take time.</Text>}
            <Primary
              title="Send message"
              icon="send-outline"
              style={styles.emailButton}
              onPress={sendMessage}
              loading={sending}
              disabled={sending}
            />
          </>
        ) : (
          <View style={styles.notice}>
            <Ionicons name="information-circle-outline" size={18} color={C.premium} />
            <Text style={styles.noticeText}>
              {support.error || 'Email support is not configured on the server yet. Please use the FAQ or How to Use guide in the meantime.'}
            </Text>
          </View>
        )}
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
  );
}

const styles = StyleSheet.create({
  email: { color: C.primary, fontSize: TYPE.bodyEmphasis, fontWeight: '700', marginTop: SPACE.md },
  input: { minHeight: 48, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: '#FFFFFF', paddingHorizontal: SPACE.md, color: C.text, marginTop: 4 },
  messageInput: { minHeight: 128, paddingTop: SPACE.sm },
  notice: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: '#F8F3E9', padding: SPACE.sm, borderRadius: RADIUS.md, marginTop: SPACE.md },
  noticeText: { flex: 1, color: C.text, fontSize: TYPE.caption, lineHeight: 18, marginLeft: SPACE.xs },
  status: { color: C.muted, fontSize: TYPE.caption, marginTop: SPACE.md },
  emailButton: { backgroundColor: C.accent, minHeight: 52, marginTop: SPACE.md },
  guideButton: { minHeight: 52, marginTop: SPACE.sm },
  hint: { color: C.muted, fontSize: TYPE.caption, lineHeight: 18, marginTop: SPACE.xs },
  error: { color: C.danger, fontSize: TYPE.caption, lineHeight: 19, marginTop: SPACE.sm },
  success: { color: C.ok, fontSize: TYPE.caption, fontWeight: '700', lineHeight: 19, marginTop: SPACE.sm },
  bulletRow: { minHeight: 37, flexDirection: 'row', alignItems: 'center' },
  bulletText: { color: C.text, fontSize: TYPE.body, marginLeft: SPACE.sm, flex: 1 },
});
