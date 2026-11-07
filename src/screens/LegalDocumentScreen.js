import React from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { C, Primary, RADIUS, SPACE, TYPE } from '../components/ui';
import { LEGAL_EFFECTIVE_DATE, LEGAL_VERSION, PRIVACY_SECTIONS, TERMS_SECTIONS } from '../config/legalDocuments';
import { acknowledgePolicy } from '../storage/privacyAcknowledgement.cjs';

export default function LegalDocumentScreen({ route, navigation }) {
  const isPrivacy = route.name === 'PrivacyPolicy' || route.name === 'PrivacyAcknowledgement';
  const isFirstLaunchAcknowledgement = route.name === 'PrivacyAcknowledgement';
  const sections = isPrivacy ? PRIVACY_SECTIONS : TERMS_SECTIONS;
  const [savingAcknowledgement, setSavingAcknowledgement] = React.useState(false);

  const continueAfterAcknowledgement = async () => {
    if (savingAcknowledgement) return;
    setSavingAcknowledgement(true);
    try {
      await acknowledgePolicy(AsyncStorage, LEGAL_VERSION);
      navigation.replace('Home');
    } catch (error) {
      Alert.alert(
        'Could not save acknowledgement',
        `Your acknowledgement was not saved, so you cannot continue yet. Please try again.${error?.message ? ` (${error.message})` : ''}`,
      );
    } finally {
      setSavingAcknowledgement(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: SPACE.md, paddingBottom: SPACE.xl }}>
      {isFirstLaunchAcknowledgement && (
        <View style={{ backgroundColor: '#EFF2F6', borderRadius: RADIUS.md, padding: SPACE.md, marginBottom: SPACE.md }}>
          <Text style={{ color: C.text, fontSize: TYPE.body, lineHeight: 22, fontWeight: '700' }}>
            Please review the complete Privacy Policy before using Custom App Studio. Acknowledging this notice is separate from the optional account registration consent.
          </Text>
        </View>
      )}
      <Text style={{ color: C.muted, fontSize: TYPE.caption, lineHeight: 19, marginBottom: SPACE.md }}>
        Version {LEGAL_VERSION} · Effective {LEGAL_EFFECTIVE_DATE}
      </Text>
      {sections.map((section) => (
        <View key={section.title} style={{ backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border, padding: SPACE.md, marginBottom: SPACE.sm }}>
          <Text style={{ color: C.text, fontSize: TYPE.section, fontWeight: '800', marginBottom: SPACE.xs }}>{section.title}</Text>
          {section.paragraphs.map((paragraph, index) => (
            <Text key={index} style={{ color: C.muted, fontSize: TYPE.body, lineHeight: 23, marginTop: index ? SPACE.xs : 0 }}>
              {paragraph}
            </Text>
          ))}
        </View>
      ))}
      <Text accessibilityRole="text" style={{ color: C.premium, fontSize: TYPE.caption, fontWeight: '700', lineHeight: 19, marginTop: SPACE.xs }}>
        {/* Draft for product information only. Jurisdiction-specific legal review and a working privacy contact are still required before public launch. */}
      </Text>
      {isFirstLaunchAcknowledgement && (
        <Primary
          title="I have read and acknowledge the Privacy Policy"
          icon="checkmark-circle-outline"
          onPress={continueAfterAcknowledgement}
          loading={savingAcknowledgement}
          disabled={savingAcknowledgement}
          style={{ marginTop: SPACE.md, minHeight: 52 }}
        />
      )}
    </ScrollView>
  );
}
