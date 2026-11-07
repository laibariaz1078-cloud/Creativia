import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, ScrollView, Text, TextInput, TouchableOpacity, View, StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { C, Empty, RADIUS, SPACE, TYPE, uiStyles } from '../components/ui';
import { DesignView } from '../components/DesignView';
import { templatesFor, createFromTemplate, uid } from '../templates';

export default function TemplateGalleryScreen({ route, navigation }) {
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const contentWidth = Math.min(width, 720);
  const gap = SPACE.sm;
  const cardWidth = (contentWidth - SPACE.md * 2 - gap) / 2;
  const previewHeight = Math.max(168, cardWidth * 1.42);
  const templates = useMemo(() => templatesFor(route.params.appType), [route.params.appType]);
  const categories = useMemo(() => ['All', ...new Set(templates.map((template) => template.category || template.name.split(' ')[0]))], [templates]);
  const galleryItems = useMemo(() => templates.map((template) => ({ template, design: createFromTemplate(template.id) })), [templates]);
  const items = useMemo(() => galleryItems
    .filter((item) => category === 'All' || item.template.category === category)
    .filter((item) => item.template.name.toLowerCase().includes(query.trim().toLowerCase()) || (item.template.category || '').toLowerCase().includes(query.trim().toLowerCase())), [galleryItems, category, query]);

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.template.id}
      numColumns={2}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.listContent, { paddingBottom: SPACE.xl + insets.bottom }]}
      columnWrapperStyle={styles.column}
      ItemSeparatorComponent={() => <View style={styles.rowSeparator} />}
      ListHeaderComponent={(
        <View style={styles.header}>
          <Text style={styles.eyebrow}>{route.params?.title || 'DESIGN STUDIO'}</Text>
          <Text style={[styles.heading, { lineHeight: Math.ceil(32 * fontScale) }]}>Explore templates</Text>
          <Text style={[styles.subtitle, { lineHeight: Math.ceil(20 * fontScale) }]}>Find a starting point, then make every detail your own.</Text>

          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={20} color={C.muted} />
            <TextInput
              accessibilityLabel="Search templates"
              value={query}
              onChangeText={setQuery}
              placeholder="Search templates"
              placeholderTextColor={C.muted}
              returnKeyType="search"
              style={[styles.searchInput, { lineHeight: Math.ceil(20 * fontScale) }]}
            />
            {query.length > 0 && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Clear template search"
                onPress={() => setQuery('')}
                style={styles.clearSearch}
              >
                <Ionicons name="close-circle" size={19} color={C.muted} />
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.filterHeading}>
            <Text style={styles.filterTitle}>Browse by category</Text>
            <Ionicons name="options-outline" size={17} color={C.muted} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            {categories.map((name) => {
              const selected = category === name;
              return (
                <TouchableOpacity
                  key={name}
                  accessibilityRole="button"
                  accessibilityLabel={`Filter ${name}`}
                  accessibilityState={{ selected }}
                  onPress={() => setCategory(name)}
                  style={[styles.filterChip, selected && styles.selectedFilter]}
                >
                  {selected && <Ionicons name="checkmark" size={15} color="#FFFFFF" />}
                  <Text style={[styles.filterText, selected && styles.selectedFilterText]}>{name}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.resultsRow}>
            <Text style={styles.resultCount}>{items.length} of {templates.length} templates</Text>
            <Text style={styles.freeNote}>Free and Pro</Text>
          </View>
        </View>
      )}
      ListEmptyComponent={<Empty icon="search-outline" title="No matching templates" sub="Try another search or category." />}
      renderItem={({ item }) => {
        const scale = Math.min((cardWidth - SPACE.sm * 2) / item.design.width, (previewHeight - SPACE.sm * 2) / item.design.height);
        return (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Open ${item.template.name} template`}
            activeOpacity={0.86}
            style={[styles.templateCard, { width: cardWidth }]}
            onPress={() => {
              navigation.navigate('Editor', { templateId: item.template.id, editorInstanceId: uid() });
            }}
          >
            <View style={[styles.preview, { height: previewHeight }]}>
              <DesignView design={item.design} scale={scale} />
              <View style={styles.freeBadge}>
                <Text style={styles.freeBadgeText}>FREE</Text>
              </View>
            </View>
            <View style={styles.cardDetails}>
              <Text style={[styles.templateName, { lineHeight: Math.ceil(18 * fontScale) }]}>{item.template.name}</Text>
              {!!item.template.category && (
                <Text style={styles.templateCategory}>{item.template.category}</Text>
              )}
            </View>
          </TouchableOpacity>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  listContent: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: SPACE.md,
    paddingTop: SPACE.md,
  },
  header: { marginBottom: SPACE.sm },
  eyebrow: { color: C.accent, fontSize: 10, fontWeight: '800', letterSpacing: 1.25, marginBottom: SPACE.xs },
  heading: { color: C.text, fontSize: TYPE.title, fontWeight: '800', letterSpacing: -0.6 },
  subtitle: { color: C.muted, fontSize: TYPE.body, marginTop: SPACE.xs },
  searchBox: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: RADIUS.md,
    paddingLeft: SPACE.sm,
    paddingRight: SPACE.xxs,
    backgroundColor: C.card,
    marginTop: SPACE.lg,
  },
  searchInput: { flex: 1, minWidth: 0, minHeight: 48, marginLeft: SPACE.xs, paddingVertical: SPACE.xs, color: C.text, fontSize: TYPE.body },
  clearSearch: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  filterHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACE.lg, marginBottom: SPACE.xs },
  filterTitle: { color: C.text, fontSize: TYPE.body, fontWeight: '700' },
  filters: { paddingVertical: 2, paddingRight: SPACE.xs },
  filterChip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACE.md,
    borderRadius: RADIUS.pill,
    marginRight: SPACE.xs,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
  },
  selectedFilter: { backgroundColor: C.primary, borderColor: C.primary },
  filterText: { color: C.text, fontSize: TYPE.caption, fontWeight: '600' },
  selectedFilterText: { color: '#FFFFFF', marginLeft: 4 },
  resultsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACE.sm, marginBottom: SPACE.xs },
  resultCount: { color: C.text, fontSize: TYPE.caption, fontWeight: '700' },
  freeNote: { color: C.muted, fontSize: 10 },
  column: { justifyContent: 'space-between' },
  rowSeparator: { height: SPACE.sm },
  templateCard: { backgroundColor: C.card, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
  preview: { backgroundColor: '#ECEBE7', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  freeBadge: { position: 'absolute', top: SPACE.xs, right: SPACE.xs, minHeight: 24, paddingHorizontal: SPACE.xs, borderRadius: RADIUS.pill, backgroundColor: '#FFFFFFE8', alignItems: 'center', justifyContent: 'center' },
  freeBadgeText: { color: C.primary, fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
  cardDetails: { minHeight: 68, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs },
  templateName: { color: C.text, fontSize: TYPE.caption, fontWeight: '700' },
  templateCategory: { color: C.muted, fontSize: 10, marginTop: SPACE.xxs },
});
