import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, Primary, RADIUS, SPACE, TYPE } from '../components/ui';
import { InfoHero, InfoPage } from '../components/InfoPage';

const FAQS = [
  {
    question: 'How do I create a design?',
    answer: 'Choose Create a new design on Home, select Resume Builder, Business Card Maker, or Invitations & Greetings, then choose a template to open the editor.',
  },
  {
    question: 'How do I choose and customize a template?',
    answer: 'Browse the gallery or search by name or category. Select a preview to open it. In the editor, select an element to edit its properties, or use Add Text, Add Image, Add Shape, and Add Sticker to add content.',
  },
  {
    question: 'How do I save and reopen a design?',
    answer: 'Tap Save in the editor. Your saved design opens in Preview. Later, open My Designs and tap a design to preview it, or choose Edit to continue working on it.',
  },
  {
    question: 'How do I export PDF, PNG, or JPEG?',
    answer: 'Open a saved design and choose Export PDF for a resume, or Export Image for a business card or invitation. Resume page size (A4 or US Letter) and image format (PNG or JPEG) are selected in Settings. The app creates the file on this device and shows its location after a successful export.',
  },
  {
    question: 'What are the Free plan limits?',
    answer: 'Free allows up to 5 distinct locally saved designs and 10 successful downloads per UTC calendar month. Existing designs are not removed when the limit is reached.',
  },
  {
    question: 'What does Pro offer?',
    answer: 'An active Pro entitlement allows unlimited saved designs and downloads. Checkout and payment are not available in this version; viewing a plan does not activate Pro.',
  },
  {
    question: 'Why are designs stored locally?',
    answer: 'Designs and selected media are stored on this device and are not synced to an account. This lets guest users create offline, but designs may not be available on another device.',
  },
  {
    question: 'What happens if I remove app data or uninstall?',
    answer: 'Android clearing the app’s storage or uninstalling it may remove local designs, profile details, media, settings, and exports. Export important work and keep a copy somewhere safe first.',
  },
  {
    question: 'How can I contact support?',
    answer: 'Open Settings > Help & Information > Contact Us. This build does not have a verified support email configured, so email contact is unavailable until the app operator configures one. The FAQ and How to Use guide remain available in the meantime.',
  },
  {
    question: 'How do account deletion and privacy work?',
    answer: 'Account deletion removes the signed-in account and associated server-side records after password confirmation. It does not delete local designs, media, profile information, or exports. Review Privacy Policy and Terms & Conditions in Settings for the current app disclosures.',
  },
];

export default function FAQScreen({ navigation }) {
  const [expanded, setExpanded] = useState(0);
  return (
    <InfoPage>
      <InfoHero
        eyebrow="QUICK ANSWERS"
        title="Frequently asked questions"
        description="Learn how to create, save, and export designs, and understand what stays on your device."
        icon="help-circle-outline"
      />
      {FAQS.map((item, index) => {
        const isExpanded = expanded === index;
        return (
          <View key={item.question} style={styles.card}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.question}
              accessibilityState={{ expanded: isExpanded }}
              onPress={() => setExpanded((current) => current === index ? null : index)}
              style={styles.question}
            >
              <Text style={styles.questionText}>{item.question}</Text>
              <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={19} color={C.accent} />
            </Pressable>
            {isExpanded ? <Text style={styles.answer}>{item.answer}</Text> : null}
          </View>
        );
      })}
      <Primary
        title="How to Use"
        icon="book-outline"
        style={styles.action}
        onPress={() => navigation.navigate('HowToUse')}
      />
      <Primary
        title="Contact Us"
        icon="mail-outline"
        style={[styles.action, { backgroundColor: C.accent }]}
        onPress={() => navigation.navigate('ContactUs')}
      />
    </InfoPage>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border, marginTop: SPACE.sm, overflow: 'hidden' },
  question: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm },
  questionText: { flex: 1, color: C.text, fontSize: TYPE.body, lineHeight: 21, fontWeight: '700', marginRight: SPACE.sm },
  answer: { color: C.muted, fontSize: TYPE.body, lineHeight: 22, paddingHorizontal: SPACE.md, paddingBottom: SPACE.md },
  action: { marginTop: SPACE.md },
});
