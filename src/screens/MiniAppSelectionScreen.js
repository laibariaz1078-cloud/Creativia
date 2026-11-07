import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { C, RADIUS, SPACE, TYPE, uiStyles } from '../components/ui';
import { APPS, templatesFor } from '../templates';

const CATEGORY_STYLES = {
  resume: { icon: 'document-text-outline', tint: '#F0EFFB', accent: C.accent, label: 'CAREER' },
  card: { icon: 'card-outline', tint: '#EAF2F0', accent: '#34776F', label: 'BRANDING' },
  invite: { icon: 'gift-outline', tint: '#F5F0E7', accent: C.premium, label: 'OCCASIONS' },
};

export default function MiniAppSelectionScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();

  return (
    <View style={uiStyles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: SPACE.xl + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.intro}>
          <Text style={styles.eyebrow}>MADE FOR YOUR NEXT BIG IDEA</Text>
          <Text style={[styles.title, { lineHeight: Math.ceil(32 * fontScale) }]}>What will you create?</Text>
          <Text style={[styles.subtitle, { lineHeight: Math.ceil(21 * fontScale) }]}>
            Start with a category and make it your own.
          </Text>
        </View>

        <View style={styles.categoryList}>
          {APPS.map((app) => {
            const visual = CATEGORY_STYLES[app.key] || {
              icon: app.icon,
              tint: '#EFEEE9',
              accent: C.primary,
              label: 'CREATE',
            };
            const count = templatesFor(app.key).length;

            return (
              <TouchableOpacity
                key={app.key}
                accessibilityRole="button"
                accessibilityLabel={`Choose ${app.title}. ${count} templates.`}
                onPress={() => navigation.navigate('Gallery', { appType: app.key, title: app.title })}
                activeOpacity={0.84}
                style={styles.categoryCard}
              >
                <View style={styles.cardTop}>
                  <View style={[styles.iconTile, { backgroundColor: visual.tint }]}>
                    <Ionicons name={visual.icon} size={25} color={visual.accent} />
                  </View>
                  <View style={[styles.categoryLabel, { backgroundColor: visual.tint }]}>
                    <Text style={[styles.categoryLabelText, { color: visual.accent }]}>{visual.label}</Text>
                  </View>
                  <View style={styles.arrow}>
                    <Ionicons name="arrow-forward" size={17} color={C.primary} />
                  </View>
                </View>

                <Text style={[styles.categoryTitle, { lineHeight: Math.ceil(23 * fontScale) }]}>{app.title}</Text>
                <Text style={[styles.description, { lineHeight: Math.ceil(19 * fontScale) }]}>{app.desc}</Text>

                <View style={styles.cardFooter}>
                  <View style={styles.countIcon}>
                    <Ionicons name="grid-outline" size={13} color={C.muted} />
                  </View>
                  <Text style={styles.templateCount}>{count} templates to explore</Text>
                  <View style={styles.footerRule} />
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: SPACE.md,
    paddingTop: SPACE.lg,
  },
  intro: { marginBottom: SPACE.lg },
  eyebrow: { color: C.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.35, marginBottom: SPACE.xs },
  title: { color: C.text, fontSize: TYPE.title, fontWeight: '800', letterSpacing: -0.65 },
  subtitle: { color: C.muted, fontSize: TYPE.body, marginTop: SPACE.xs },
  categoryList: { gap: SPACE.sm },
  categoryCard: {
    backgroundColor: C.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.border,
    padding: SPACE.md,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', marginBottom: SPACE.sm },
  iconTile: { width: 52, height: 52, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  categoryLabel: { minHeight: 28, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center', marginLeft: SPACE.sm },
  categoryLabelText: { fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  arrow: { marginLeft: 'auto', width: 40, height: 40, borderRadius: RADIUS.pill, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  categoryTitle: { color: C.text, fontSize: TYPE.bodyEmphasis, fontWeight: '700' },
  description: { color: C.muted, fontSize: TYPE.caption, marginTop: SPACE.xxs },
  cardFooter: { flexDirection: 'row', alignItems: 'center', marginTop: SPACE.md },
  countIcon: { width: 24, height: 24, borderRadius: RADIUS.pill, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', marginRight: SPACE.xs },
  templateCount: { color: C.muted, fontSize: TYPE.caption, fontWeight: '600' },
  footerRule: { height: 1, backgroundColor: C.border, flex: 1, marginLeft: SPACE.sm },
});
