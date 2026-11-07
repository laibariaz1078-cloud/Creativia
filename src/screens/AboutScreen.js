import React from 'react';
import { Text, View, StyleSheet } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { C, Primary, RADIUS, SPACE, TYPE } from '../components/ui';
import { InfoCard, InfoHero, InfoPage, InfoText } from '../components/InfoPage';

const FEATURES = [
  { icon: 'document-text-outline', title: 'Resume Builder', detail: 'Create and export resumes as PDFs.' },
  { icon: 'card-outline', title: 'Business Card Maker', detail: 'Personalize cards and export image files.' },
  { icon: 'gift-outline', title: 'Invitations & Greetings', detail: 'Make event invitations and greeting designs.' },
  { icon: 'color-palette-outline', title: 'Design editor', detail: 'Customize text, colors, images and layout.' },
];

export default function AboutScreen({ navigation }) {
  const version = Constants.expoConfig?.version || '1.0.0';
  return (
    <InfoPage>
      <View style={styles.brandCard}>
        <View style={styles.brandMark}><Ionicons name="color-palette-outline" size={31} color="#FFFFFF" /></View>
        <Text style={styles.brandName}>Custom App Studio</Text>
        <Text style={styles.version}>Version {version}</Text>
      </View>
      <InfoHero
        eyebrow="DESIGN, MADE PERSONAL"
        title="Ideas into polished designs"
        description="Custom App Studio helps you create professional resumes, business cards and invitations using customizable templates and easy-to-use design tools."
        icon="sparkles-outline"
      />
      <InfoCard title="What you can create" icon="grid-outline">
        {FEATURES.map((feature) => (
          <View key={feature.title} style={styles.featureRow}>
            <View style={styles.featureIcon}><Ionicons name={feature.icon} size={18} color={C.accent} /></View>
            <View style={styles.featureCopy}>
              <Text style={styles.featureTitle}>{feature.title}</Text>
              <Text style={styles.featureDetail}>{feature.detail}</Text>
            </View>
          </View>
        ))}
      </InfoCard>
      <InfoCard title="Plans at a glance" icon="ribbon-outline">
        <InfoText>Free includes all templates and editing tools, up to 5 locally saved designs, and 10 downloads per calendar month.</InfoText>
        <InfoText>Pro entitlements, when active on your account, include unlimited locally saved designs and downloads. Payments are not available yet.</InfoText>
      </InfoCard>
      <Primary
        title="How to Use"
        icon="book-outline"
        style={{ marginTop: SPACE.md }}
        onPress={() => navigation.navigate('HowToUse')}
      />
      <Primary
        title="Contact Us"
        icon="mail-outline"
        style={{ marginTop: SPACE.sm, backgroundColor: C.accent }}
        onPress={() => navigation.navigate('ContactUs')}
      />
      <Text style={styles.copyright}>© {new Date().getFullYear()} Custom App Studio</Text>
    </InfoPage>
  );
}

const styles = StyleSheet.create({
  brandCard: { alignItems: 'center', backgroundColor: C.card, borderRadius: RADIUS.xl, borderWidth: 1, borderColor: C.border, padding: SPACE.lg, marginBottom: SPACE.sm },
  brandMark: { width: 64, height: 64, borderRadius: 20, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  brandName: { color: C.text, fontSize: TYPE.section, fontWeight: '800', marginTop: SPACE.sm },
  version: { color: C.muted, fontSize: TYPE.caption, marginTop: 3 },
  featureRow: { minHeight: 59, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: C.border },
  featureIcon: { width: 34, height: 34, borderRadius: RADIUS.sm, backgroundColor: '#F0EFFB', alignItems: 'center', justifyContent: 'center', marginRight: SPACE.sm },
  featureCopy: { flex: 1 },
  featureTitle: { color: C.text, fontSize: TYPE.body, fontWeight: '700' },
  featureDetail: { color: C.muted, fontSize: TYPE.caption, lineHeight: 18, marginTop: 2 },
  copyright: { color: C.muted, fontSize: TYPE.caption, textAlign: 'center', marginTop: SPACE.lg },
});
