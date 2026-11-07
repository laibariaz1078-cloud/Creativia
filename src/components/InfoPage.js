import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { C, RADIUS, SPACE, TYPE } from './ui';

export function InfoPage({ children }) {
  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function InfoHero({ eyebrow, title, description, icon }) {
  return (
    <View style={styles.hero}>
      <View style={styles.heroIcon}><Ionicons name={icon} size={25} color="#FFFFFF" /></View>
      <Text style={styles.eyebrow}>{eyebrow}</Text>
      <Text accessibilityRole="header" style={styles.heroTitle}>{title}</Text>
      <Text style={styles.heroDescription}>{description}</Text>
    </View>
  );
}

export function InfoCard({ title, icon, children }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeading}>
        <View style={styles.cardIcon}><Ionicons name={icon} size={18} color={C.accent} /></View>
        <Text style={styles.cardTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

export function InfoText({ children, style }) {
  return <Text style={[styles.body, style]}>{children}</Text>;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: C.bg },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: SPACE.md, paddingBottom: SPACE.xl },
  hero: { backgroundColor: C.primary, borderRadius: RADIUS.xl, padding: SPACE.lg, marginBottom: SPACE.md },
  heroIcon: { width: 48, height: 48, borderRadius: RADIUS.md, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', marginBottom: SPACE.md },
  eyebrow: { color: '#D5DBE5', fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  heroTitle: { color: '#FFFFFF', fontSize: TYPE.title, lineHeight: 34, fontWeight: '800', marginTop: SPACE.xs },
  heroDescription: { color: '#E1E5ED', fontSize: TYPE.body, lineHeight: 22, marginTop: SPACE.xs },
  card: { backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border, padding: SPACE.md, marginTop: SPACE.sm },
  cardHeading: { flexDirection: 'row', alignItems: 'center', marginBottom: SPACE.xs },
  cardIcon: { width: 34, height: 34, borderRadius: RADIUS.sm, backgroundColor: '#F0EFFB', alignItems: 'center', justifyContent: 'center', marginRight: SPACE.sm },
  cardTitle: { flex: 1, color: C.text, fontSize: TYPE.bodyEmphasis, fontWeight: '800' },
  body: { color: C.muted, fontSize: TYPE.body, lineHeight: 21, marginTop: SPACE.xs },
});
