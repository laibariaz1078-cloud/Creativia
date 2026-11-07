import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, Primary, RADIUS, SPACE, TYPE } from '../components/ui';
import { InfoCard, InfoHero, InfoPage, InfoText } from '../components/InfoPage';

const GUIDES = [
  {
    key: 'resume',
    title: 'Resume Builder',
    icon: 'document-text-outline',
    steps: [
      'Open Resume Builder.',
      'Search or filter the gallery, then tap a resume preview.',
      'In the editor, select text to edit its content and style. Use Autofill to add details from your Profile.',
      'Use Resume Sections to add, reorder, or remove sections such as education, experience, skills, and projects.',
      'Use the editor tools to add images, shapes, stickers, or other text. Drag an element to move it; drag its corner handle to resize it.',
      'Save the design, then open its preview.',
      'Export the resume as a PDF. Choose A4 or US Letter in Settings.',
    ],
  },
  {
    key: 'card',
    title: 'Business Card Maker',
    icon: 'card-outline',
    steps: [
      'Open Business Card Maker, search or filter the gallery, then tap a template preview.',
      'Add your name, designation and contact details.',
      'Select text to edit its content and style. Use Add Image for a logo or photo, and add shapes or stickers as needed.',
      'Drag elements to move them and use a selected element’s corner handle to resize it.',
      'Save your work and preview the card.',
      'Export it as PNG or JPEG using the image format selected in Settings.',
    ],
  },
  {
    key: 'invite',
    title: 'Invitation Maker',
    icon: 'gift-outline',
    steps: [
      'Open Invitations & Greetings, search or filter by occasion, then tap a template preview.',
      'Select text to add event details and customize its style.',
      'Use Add Image, Add Shape, or Add Sticker to personalize the invitation. Drag elements to move them and use the corner handle to resize.',
      'Save the design and preview the final invitation.',
      'Export it as PNG or JPEG using the image format selected in Settings.',
    ],
  },
  {
    key: 'editor',
    title: 'Editing text, images, shapes and stickers',
    icon: 'color-palette-outline',
    steps: [
      'Tap an existing element on the canvas to select it and show its properties.',
      'Use the text property controls to edit text and its appearance.',
      'Choose Add Text to create text, Add Image to pick an image, or Add Shape to add a shape.',
      'Choose Add Sticker, then select a sticker to place it on the canvas.',
      'Drag a selected element to move it; drag its corner handle to resize it. Locked elements cannot be moved.',
      'Use Layers to show, hide, lock, unlock, or reorder elements. Undo and Redo are in the editor header.',
    ],
  },
  {
    key: 'designs',
    title: 'My Designs',
    icon: 'albums-outline',
    steps: [
      'Save a design from the editor using Save.',
      'Open My Designs to preview a saved design.',
      'Choose Edit to reopen it in the editor.',
      'Use Duplicate, Rename or Delete from the design actions.',
      'Designs and picked image references are stored on this device, not synced to an account.',
      'Clearing app data or uninstalling the app may remove local designs and files; keep your own exported copies.',
    ],
  },
  {
    key: 'plans',
    title: 'Free and Pro plans',
    icon: 'sparkles-outline',
    steps: [
      'Free supports up to 5 distinct locally saved designs.',
      'Free includes 10 downloads per UTC calendar month.',
      'Pro entitlements, when active on your account, allow unlimited saved designs and downloads.',
      'All templates and editing tools are included for Free and Pro.',
      'Plan selection alone does not grant Pro. Payments are not available yet.',
    ],
  },
];

function GuideCard({ guide, expanded, onPress }) {
  return (
    <View style={styles.guideCard}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={onPress}
        style={styles.guideHeader}
      >
        <View style={styles.guideIcon}><Ionicons name={guide.icon} size={19} color={C.accent} /></View>
        <Text style={styles.guideTitle}>{guide.title}</Text>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={19} color={C.muted} />
      </Pressable>
      {expanded ? (
        <View style={styles.steps}>
          {guide.steps.map((step, index) => (
            <View key={step} style={styles.stepRow}>
              <View style={styles.stepNumber}><Text style={styles.stepNumberText}>{index + 1}</Text></View>
              <Text style={styles.stepText}>{step}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export default function HowToUseScreen({ navigation }) {
  const [expanded, setExpanded] = useState('resume');
  return (
    <InfoPage>
      <InfoHero
        eyebrow="A FRIENDLY START"
        title="Create with confidence"
        description="Choose a guide below to learn the basics. You can explore templates and create designs without signing in."
        icon="book-outline"
      />
      <InfoCard title="Start in a few steps" icon="compass-outline">
        <InfoText>Pick a maker, choose a template, personalize it in the editor, then save, preview and export your work.</InfoText>
      </InfoCard>
      <Text style={styles.sectionTitle}>Browse the guides</Text>
      {GUIDES.map((guide) => (
        <GuideCard
          key={guide.key}
          guide={guide}
          expanded={expanded === guide.key}
          onPress={() => setExpanded((current) => current === guide.key ? null : guide.key)}
        />
      ))}
      <Primary title="Start creating" icon="add-circle-outline" style={styles.cta} onPress={() => navigation.navigate('MiniApps')} />
      <Pressable
        accessibilityRole="button"
        onPress={() => navigation.navigate('ContactUs')}
        style={styles.contactLink}
      >
        <Ionicons name="chatbubble-ellipses-outline" size={18} color={C.accent} />
        <Text style={styles.contactText}>Need more help? Contact Us</Text>
      </Pressable>
    </InfoPage>
  );
}

const styles = StyleSheet.create({
  sectionTitle: { color: C.text, fontSize: TYPE.section, fontWeight: '800', marginTop: SPACE.lg, marginBottom: SPACE.xs },
  guideCard: { backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border, marginTop: SPACE.sm, overflow: 'hidden' },
  guideHeader: { minHeight: 62, flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACE.md },
  guideIcon: { width: 36, height: 36, borderRadius: RADIUS.sm, backgroundColor: '#F0EFFB', alignItems: 'center', justifyContent: 'center', marginRight: SPACE.sm },
  guideTitle: { flex: 1, color: C.text, fontSize: TYPE.body, fontWeight: '700' },
  steps: { paddingHorizontal: SPACE.md, paddingBottom: SPACE.md, borderTopWidth: 1, borderTopColor: C.border },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: SPACE.sm },
  stepNumber: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#F0EFFB', alignItems: 'center', justifyContent: 'center', marginRight: SPACE.sm },
  stepNumberText: { color: C.accent, fontSize: TYPE.caption, fontWeight: '800' },
  stepText: { flex: 1, color: C.text, fontSize: TYPE.body, lineHeight: 21, paddingTop: 1 },
  cta: { backgroundColor: C.accent, marginTop: SPACE.lg, minHeight: 52 },
  contactLink: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: SPACE.xs },
  contactText: { color: C.accent, fontSize: TYPE.body, fontWeight: '700', marginLeft: SPACE.xs },
});
