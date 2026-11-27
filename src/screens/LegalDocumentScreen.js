import React from 'react';
import { Alert, LayoutAnimation, Platform, ScrollView, Text, UIManager, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { C, Primary, RADIUS, SPACE, TYPE } from '../components/ui';
import { LEGAL_EFFECTIVE_DATE, LEGAL_VERSION, PRIVACY_SECTIONS, TERMS_SECTIONS } from '../config/legalDocuments';
import { acknowledgePolicy } from '../storage/privacyAcknowledgement.cjs';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const PRIVACY_SUMMARY = [
  'Account information is processed when you register and manage your profile.',
  'Designs and selected media are stored locally on this device.',
  'Account data supports sign-in, profile management, and service features.',
  'You can manage your account and local data separately using the available controls.',
];

export default function LegalDocumentScreen({ route, navigation }) {
  const isPrivacy = route.name === 'PrivacyPolicy' || route.name === 'PrivacyAcknowledgement';
  const isFirstLaunchAcknowledgement = route.name === 'PrivacyAcknowledgement';
  const sections = isPrivacy ? PRIVACY_SECTIONS : TERMS_SECTIONS;
  const [savingAcknowledgement, setSavingAcknowledgement] = React.useState(false);
  const [expanded, setExpanded] = React.useState(false);
  const showCompletePolicy = !isPrivacy || isFirstLaunchAcknowledgement || expanded;

  const toggleExpanded = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded((value) => !value);
  };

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
            Please review the complete Privacy Policy before using CustomApp Studio.
          </Text>
        </View>
      )}
      {isPrivacy && (
        <View style={{ backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border, padding: SPACE.md, marginBottom: SPACE.sm }}>
          <Text style={{ color: C.text, fontSize: TYPE.title, lineHeight: 34, fontWeight: '800' }}>Privacy Policy</Text>
          <Text style={{ color: C.primary, fontSize: TYPE.bodyEmphasis, fontWeight: '700', marginTop: SPACE.xxs }}>CustomApp Studio</Text>
          <Text style={{ color: C.muted, fontSize: TYPE.caption, lineHeight: 19, marginTop: SPACE.xs }}>
            Version {LEGAL_VERSION} · Effective {LEGAL_EFFECTIVE_DATE}
          </Text>
          <Text style={{ color: C.muted, fontSize: TYPE.body, lineHeight: 22, marginTop: SPACE.md }}>
            This policy explains what information CustomApp Studio keeps on your device and what is processed by its account services.
          </Text>
        </View>
      )}
      {isPrivacy && !showCompletePolicy && (
        <View style={{ backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border, padding: SPACE.md, marginBottom: SPACE.sm }}>
          <Text style={{ color: C.text, fontSize: TYPE.bodyEmphasis, fontWeight: '800', marginBottom: SPACE.xs }}>Privacy at a glance</Text>
          {PRIVACY_SUMMARY.map((item) => (
            <View key={item} style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: SPACE.xs }}>
              <Text style={{ color: C.accent, fontSize: TYPE.body, fontWeight: '800', marginRight: SPACE.xs }}>•</Text>
              <Text style={{ flex: 1, color: C.muted, fontSize: TYPE.body, lineHeight: 21 }}>{item}</Text>
            </View>
          ))}
        </View>
      )}
      {showCompletePolicy && (
        <>
          {!isPrivacy && (
            <Text style={{ color: C.muted, fontSize: TYPE.caption, lineHeight: 19, marginBottom: SPACE.md }}>
              Version {LEGAL_VERSION} · Effective {LEGAL_EFFECTIVE_DATE}
            </Text>
          )}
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
        </>
      )}
      {isPrivacy && !isFirstLaunchAcknowledgement && (
        <Primary
          title={expanded ? 'Read Less' : 'Read More'}
          icon={expanded ? 'chevron-up-outline' : 'chevron-down-outline'}
          onPress={toggleExpanded}
          style={{ marginTop: SPACE.xs, minHeight: 52 }}
        />
      )}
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
