import React from 'react';
import { Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, RADIUS, SPACE, TYPE } from './ui';

export const SETTINGS_INFO_LINKS = [
  { route: 'Subscription', label: 'Subscription / Upgrade to Pro', subtitle: 'Explore plans and Pro features', icon: 'sparkles-outline', tint: '#F0EFFB', color: C.accent },
  { route: 'HowToUse', label: 'How to Use', subtitle: 'Quick guides for creating and saving', icon: 'book-outline', tint: '#EAF2F0', color: '#34776F' },
  { route: 'FAQ', label: 'Frequently Asked Questions', subtitle: 'Answers about designs, exports and plans', icon: 'help-circle-outline', tint: '#F0EFFB', color: C.accent },
  { route: 'ContactUs', label: 'Contact Us', subtitle: 'Get help or share feedback', icon: 'mail-outline', tint: '#F5F0E7', color: C.premium },
  { route: 'About', label: 'About Custom App Studio', subtitle: 'Learn about the app and its features', icon: 'information-circle-outline', tint: '#EFF2F6', color: C.primary },
];

export const PROFILE_HELP_LINKS = [
  ...SETTINGS_INFO_LINKS.slice(1),
];

export const LEGAL_INFO_LINKS = [
  { route: 'PrivacyPolicy', label: 'Privacy Policy', subtitle: 'How account and local data are handled', icon: 'shield-checkmark-outline', tint: '#EFF2F6', color: C.primary },
  { route: 'TermsConditions', label: 'Terms & Conditions', subtitle: 'Rules and limitations for using the app', icon: 'document-text-outline', tint: '#EAF2F0', color: '#34776F' },
  { route: 'AccountDeletion', label: 'Account deletion', subtitle: 'Delete your account and server-side records', icon: 'person-remove-outline', tint: '#FCECEC', color: C.danger },
];

export const PROFILE_ACCOUNT_LINKS = LEGAL_INFO_LINKS;

export default function InfoLinks({ navigation, title = 'Help & Information', links = SETTINGS_INFO_LINKS }) {
  return (
    <View style={styles.section}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.card}>
        {links.map((link, index) => (
          <TouchableOpacity
            key={link.route}
            accessibilityRole="button"
            accessibilityLabel={link.label}
            onPress={() => navigation.navigate(link.route)}
            style={[styles.row, index < links.length - 1 && styles.divider]}
          >
            <View style={[styles.iconTile, { backgroundColor: link.tint }]}>
              <Ionicons name={link.icon} size={19} color={link.color} />
            </View>
            <View style={styles.copy}>
              <Text style={styles.label}>{link.label}</Text>
              <Text style={styles.subtitle}>{link.subtitle}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.muted} />
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: SPACE.lg },
  title: { color: C.text, fontSize: TYPE.section, fontWeight: '800', marginBottom: SPACE.sm },
  card: { backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border, paddingHorizontal: SPACE.sm, overflow: 'hidden' },
  row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACE.xs },
  divider: { borderBottomWidth: 1, borderBottomColor: C.border },
  iconTile: { width: 36, height: 36, borderRadius: RADIUS.sm, alignItems: 'center', justifyContent: 'center', marginRight: SPACE.sm },
  copy: { flex: 1, paddingVertical: SPACE.xs },
  label: { color: C.text, fontSize: TYPE.body, fontWeight: '700' },
  subtitle: { color: C.muted, fontSize: TYPE.caption, lineHeight: 17, marginTop: 3 },
});
