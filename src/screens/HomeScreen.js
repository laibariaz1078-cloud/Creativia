import React, { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { C, Primary, RADIUS, SPACE, TYPE, uiStyles } from '../components/ui';
import { DesignView } from '../components/DesignView';
import BottomTabs from '../components/BottomTabs';
import { APPS } from '../templates';
import { listDesigns } from '../storage/designs';

const CATEGORY_STYLES = {
  resume: { icon: 'document-text-outline', tint: '#F0EFFB', accent: C.accent, subtitle: 'Build a polished resume' },
  card: { icon: 'card-outline', tint: '#EAF2F0', accent: '#34776F', subtitle: 'Create a memorable first impression' },
  invite: { icon: 'gift-outline', tint: '#F5F0E7', accent: C.premium, subtitle: 'Make every occasion feel special' },
};

export default function HomeScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const [recent, setRecent] = useState([]);
  const [recentStatus, setRecentStatus] = useState('loading');
  const [refreshKey, setRefreshKey] = useState(0);
  const previewWidth = Math.min(154, Math.max(116, (width - SPACE.md * 2) * 0.39));
  const openGallery = (app) => navigation.navigate('Gallery', { appType: app.key, title: app.title });

  useFocusEffect(useCallback(() => {
    let active = true;
    setRecentStatus('loading');
    listDesigns()
      .then((designs) => {
        if (!active) return;
        setRecent(designs.slice(0, 8));
        setRecentStatus('ready');
      })
      .catch(() => {
        if (active) setRecentStatus('error');
      });
    return () => { active = false; };
  }, [refreshKey]));

  return (
    <View style={uiStyles.screen}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACE.md }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brandRow}>
          <View style={styles.brandLockup}>
            <View style={styles.brandMark}><Ionicons name="color-palette-outline" size={22} color="#FFFFFF" /></View>
            <View>
              <Text style={styles.brandName}>CustomApp</Text>
              <Text style={styles.brandCaption}>STUDIO</Text>
            </View>
          </View>
          {/* <View style={styles.headerActions}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Profile" onPress={() => navigation.navigate('Profile')} style={styles.headerButton}>
              <Ionicons name="person-outline" size={20} color={C.primary} />
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Settings" onPress={() => navigation.navigate('Settings')} style={styles.headerButton}>
              <Ionicons name="settings-outline" size={20} color={C.primary} />
            </TouchableOpacity>
          </View> */}
        </View>

        <View style={styles.intro}>
          <Text style={styles.eyebrow}>YOUR CREATIVE WORKSPACE</Text>
          { <Text style={[styles.headline, { lineHeight: Math.ceil(40 * fontScale) }]}>Make something{'\n'}memorable.</Text>
          /*<Text style={[styles.introCopy, { lineHeight: Math.ceil(21 * fontScale) }]}>Thoughtful designs, made entirely your own.</Text> */}
          {/* <Text style={[styles.headline, { lineHeight: Math.ceil(40 * fontScale) }]}>One App.{'\n'}Three Creative Studios.</Text> */}
  <Text style={[styles.introCopy, { lineHeight: Math.ceil(21 * fontScale) }]}>Three creative tools. One seamless experience.</Text>
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Create a new design"
          onPress={() => navigation.navigate('MiniApps')}
          activeOpacity={0.88}
          style={styles.createButton}
        >
          <View style={styles.createIcon}><Ionicons name="add" size={23} color={C.primary} /></View>
          <View style={styles.createText}>
            <Text style={styles.createTitle}>Create a new design</Text>
            <Text style={[styles.createSubtitle, { lineHeight: Math.ceil(16 * fontScale) }]}>Start with a template</Text>
          </View>
          <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.quickLinks}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Upgrade to Pro"
            onPress={() => navigation.navigate('Subscription')}
            style={styles.upgradeShortcut}
          >
            <View style={styles.quickIcon}><Ionicons name="sparkles-outline" size={19} color={C.accent} /></View>
            <View style={styles.quickCopy}>
              <Text style={styles.quickTitle}>Upgrade to Pro</Text>
              <Text style={styles.quickSubtitle}>Explore plans</Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={C.muted} />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="How to Use"
            onPress={() => navigation.navigate('HowToUse')}
            style={styles.guideShortcut}
          >
            <Ionicons name="book-outline" size={18} color="#34776F" />
            <Text style={styles.guideTitle}>How to Use</Text>
            <Ionicons name="chevron-forward" size={16} color={C.muted} />
          </TouchableOpacity>
        </View>

        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionKicker}>MAKE IT YOURS</Text>
            <Text style={uiStyles.sectionTitle}>Choose Your Style</Text>
          </View>
        </View>
        <View style={styles.categoryList}>
          {APPS.map((app) => {
            const visual = CATEGORY_STYLES[app.key] || { icon: app.icon, tint: '#EFEEE9', accent: C.primary, subtitle: app.desc };
            return (
              <TouchableOpacity
                key={app.key}
                accessibilityRole="button"
                accessibilityLabel={`Open ${app.title}`}
                onPress={() => openGallery(app)}
                activeOpacity={0.82}
                style={styles.categoryCard}
              >
                <View style={[styles.categoryIcon, { backgroundColor: visual.tint }]}>
                  <Ionicons name={visual.icon} size={24} color={visual.accent} />
                </View>
                <View style={styles.categoryText}>
                  <Text style={styles.categoryTitle}>{app.title}</Text>
                  <Text style={[styles.categorySubtitle, { lineHeight: Math.ceil(17 * fontScale) }]}>{visual.subtitle}</Text>
                </View>
                <View style={styles.categoryArrow}>
                  <Ionicons name="arrow-forward" size={16} color={C.muted} />
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.recentHeading}>
          <View style={styles.recentTitle}>
            <Text style={styles.sectionKicker}>PICK UP WHERE YOU LEFT OFF</Text>
            <Text style={uiStyles.sectionTitle}>Recent designs</Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="View all designs"
            onPress={() => navigation.navigate('MyDesigns')}
            style={styles.viewAllButton}
          >
            <Text style={styles.viewAllText}>View all</Text>
            <Ionicons name="chevron-forward" size={16} color={C.accent} />
          </TouchableOpacity>
        </View>

        {recentStatus === 'loading' ? (
          <View accessibilityRole="progressbar" accessibilityLabel="Loading recent designs" style={styles.loadingState}>
            <ActivityIndicator size="small" color={C.accent} />
            <Text style={styles.stateText}>Loading your designs…</Text>
          </View>
        ) : recentStatus === 'error' ? (
          <View style={[uiStyles.stateCard, styles.inlineState]}>
            <Ionicons name="alert-circle-outline" size={25} color={C.danger} />
            <Text style={[styles.errorMessage, { lineHeight: Math.ceil(20 * fontScale) }]}>We couldn’t load your designs just now. Your saved data hasn’t been changed.</Text>
            <Text style={[styles.stateText, { lineHeight: Math.ceil(18 * fontScale) }]}>Try again, or use View all to open My Designs.</Text>
            <Primary title="Try again" icon="refresh" onPress={() => setRefreshKey((key) => key + 1)} style={styles.retryButton} />
          </View>
        ) : recent.length === 0 ? (
          <View style={[uiStyles.stateCard, styles.inlineState]}>
            <View style={styles.emptyIcon}><Ionicons name="albums-outline" size={24} color={C.primary} /></View>
            <Text style={styles.emptyTitle}>Your next favorite starts here</Text>
            <Text style={[styles.stateText, { lineHeight: Math.ceil(18 * fontScale) }]}>Create a design and it’ll be ready for you here.</Text>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recentList}>
            {recent.map((design) => {
              const scale = Math.min(previewWidth / design.width, 138 / design.height);
              return (
                <TouchableOpacity
                  key={design.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Preview ${design.name}`}
                  onPress={() => navigation.navigate('Preview', { designId: design.id })}
                  activeOpacity={0.84}
                  style={[styles.designCard, { width: previewWidth }]}
                >
                  <View style={styles.thumb}>
                    <DesignView design={design} scale={scale} />
                  </View>
                  <Text numberOfLines={1} style={styles.designName}>{design.name}</Text>
                  <Text style={styles.designHint}>Tap to preview</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Open My Designs"
          onPress={() => navigation.navigate('MyDesigns')}
          activeOpacity={0.82}
          style={styles.libraryLink}
        >
          <View style={styles.libraryIcon}><Ionicons name="folder-open-outline" size={20} color={C.accent} /></View>
          <View style={styles.libraryText}>
            <Text style={styles.libraryTitle}>Your design library</Text>
            <Text style={styles.librarySubtitle}>Browse and manage all your work</Text>
          </View>
          <Ionicons name="chevron-forward" size={19} color={C.muted} />
        </TouchableOpacity>
      </ScrollView>
      <BottomTabs navigation={navigation} active="Home" />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: SPACE.md, paddingBottom: SPACE.xl },
  brandRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brandLockup: { flexDirection: 'row', alignItems: 'center' },
  brandMark: { width: 42, height: 42, borderRadius: RADIUS.md, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center', marginRight: SPACE.sm },
  brandName: { color: C.primary, fontSize: TYPE.bodyEmphasis, fontWeight: '800', letterSpacing: -0.3 },
  brandCaption: { color: C.muted, fontSize: 12, fontWeight: '700', letterSpacing: 3, marginTop: 1 },
  headerActions: { flexDirection: 'row', gap: SPACE.xs },
  headerButton: { width: 44, height: 44, borderRadius: RADIUS.pill, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
  intro: { marginTop: SPACE.xl, marginBottom: SPACE.lg },
  eyebrow: { color: C.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.5, marginBottom: SPACE.xs },
  headline: { color: C.text, fontSize: TYPE.display, lineHeight: 40, fontWeight: '800', letterSpacing: -1.1, flexShrink: 1 },
  introCopy: { color: C.muted, fontSize: TYPE.body, lineHeight: 21, marginTop: SPACE.xs },
  createButton: { minHeight: 76, flexDirection: 'row', alignItems: 'center', backgroundColor: C.primary, borderRadius: RADIUS.lg, paddingHorizontal: SPACE.md, marginBottom: SPACE.xl },
  createIcon: { width: 42, height: 42, borderRadius: RADIUS.md, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginRight: SPACE.sm },
  createText: { flex: 1, minWidth: 0 },
  createTitle: { color: '#FFFFFF', fontSize: TYPE.bodyEmphasis, fontWeight: '700' },
  createSubtitle: { color: '#D5DBE5', fontSize: TYPE.caption, marginTop: 3 },
  quickLinks: { flexDirection: 'row', gap: SPACE.xs, marginTop: -SPACE.md, marginBottom: SPACE.lg },
  upgradeShortcut: { flex: 1.15, minHeight: 62, flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border, paddingHorizontal: SPACE.xs },
  guideShortcut: { flex: 0.85, minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: C.card, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border, paddingHorizontal: SPACE.xs },
  quickIcon: { width: 34, height: 34, borderRadius: RADIUS.sm, backgroundColor: '#F0EFFB', alignItems: 'center', justifyContent: 'center', marginRight: SPACE.xs },
  quickCopy: { flex: 1 },
  quickTitle: { color: C.text, fontSize: TYPE.caption, fontWeight: '800' },
  quickSubtitle: { color: C.muted, fontSize: 10, marginTop: 2 },
  guideTitle: { color: C.text, fontSize: TYPE.caption, fontWeight: '700', flexShrink: 1 },
  sectionHeading: { marginBottom: SPACE.sm },
  sectionKicker: { color: C.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1.15, marginBottom: 5 },
  categoryList: { gap: SPACE.xs },
  categoryCard: { minHeight: 82, flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border, padding: SPACE.sm },
  categoryIcon: { width: 48, height: 48, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', marginRight: SPACE.sm },
  categoryText: { flex: 1, minWidth: 0, paddingRight: SPACE.xs },
  categoryTitle: { color: C.text, fontSize: TYPE.body, fontWeight: '700' },
  categorySubtitle: { color: C.muted, fontSize: TYPE.caption, marginTop: 3 },
  categoryArrow: { width: 34, height: 34, borderRadius: RADIUS.pill, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  recentHeading: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: SPACE.xl, marginBottom: SPACE.sm },
  recentTitle: { flex: 1, minWidth: 0, paddingRight: SPACE.xs },
  viewAllButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingLeft: SPACE.xs },
  viewAllText: { color: C.accent, fontSize: TYPE.caption, fontWeight: '700', marginRight: 2 },
  loadingState: { minHeight: 112, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border, gap: SPACE.xs },
  stateText: { color: C.muted, fontSize: TYPE.caption, textAlign: 'center', marginTop: 3 },
  errorMessage: { color: C.text, fontSize: TYPE.body, marginTop: SPACE.xs, fontWeight: '700', textAlign: 'center' },
  inlineState: { minHeight: 140, justifyContent: 'center', borderWidth: 1, borderColor: C.border },
  retryButton: { minHeight: 44, alignSelf: 'center', marginTop: SPACE.sm, paddingHorizontal: SPACE.md },
  emptyIcon: { width: 44, height: 44, borderRadius: RADIUS.pill, backgroundColor: '#E5E4DE', alignItems: 'center', justifyContent: 'center', marginBottom: SPACE.xs },
  emptyTitle: { color: C.text, fontSize: TYPE.body, fontWeight: '700', textAlign: 'center' },
  recentList: { paddingVertical: 2, paddingRight: SPACE.xs },
  designCard: { marginRight: SPACE.sm },
  thumb: { height: 148, overflow: 'hidden', borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border, backgroundColor: '#EAE9E4', alignItems: 'center', justifyContent: 'center' },
  designName: { color: C.text, fontSize: TYPE.caption, fontWeight: '700', marginTop: SPACE.xs },
  designHint: { color: C.muted, fontSize: 10, marginTop: 2 },
  libraryLink: { minHeight: 70, flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border, paddingHorizontal: SPACE.sm, marginTop: SPACE.lg },
  libraryIcon: { width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: '#F0EFFB', alignItems: 'center', justifyContent: 'center', marginRight: SPACE.sm },
  libraryText: { flex: 1 },
  libraryTitle: { color: C.text, fontSize: TYPE.body, fontWeight: '700' },
  librarySubtitle: { color: C.muted, fontSize: TYPE.caption, marginTop: 2 },
});
