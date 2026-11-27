import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, useMemo } from 'react';
import { View, Text, ScrollView, Modal, TouchableOpacity, Alert, ActivityIndicator, AppState, KeyboardAvoidingView, Platform, StyleSheet, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { DesignView } from '../components/DesignView';
import { Btn, C, Seg } from '../components/ui';
import PropertyPanel from '../editor/PropertyPanel';
import { useEditorState } from '../editor/useEditorState';
import { createFromTemplate, txt, shp, img, uid } from '../templates';
import { getDesign, getProfile, saveDesign } from '../storage/designs';
import { pickImage } from '../utils/media';
import { getSubscriptionEntitlements } from '../api/client';
import { useToast } from '../components/Toast';
import { goBackOrNavigate, shouldConfirmEditorExit } from '../navigation/backNavigation';
import { subscribeToAppResume } from '../utils/subscriptionRefresh.cjs';
import AiAssistantModal from '../components/AiAssistantModal';
const { saveLatestDesignWithFeedback } = require('../storage/designPersistence.cjs');
const { normalizeElementIds } = require('../editor/elementIdentity.cjs');

const STICKERS = ['⭐', '❤️', '🎉', '🌙', '🌸', '🎈', '💍', '🕌', '✨', '🎂', '🌿', '👑'];
const RESUME_SECTIONS = ['SUMMARY', 'EDUCATION', 'EXPERIENCE', 'PROJECTS', 'SKILLS', 'CERTIFICATIONS', 'LANGUAGES', 'ACHIEVEMENTS', 'CUSTOM SECTION'];

function EditorHeaderAction({ icon, label, onPress, disabled, primary }) {
  const { fontScale } = useWindowDimensions();
  const color = disabled ? '#98A2B3' : primary ? C.accent : C.primary;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.headerAction, primary && styles.saveAction, disabled && styles.disabledAction]}
    >
      <Ionicons name={icon} size={18} color={color} />
      <Text style={[styles.headerActionLabel, { color, lineHeight: Math.ceil(11 * fontScale) }]}>{label}</Text>
    </TouchableOpacity>
  );
}

function EditorTool({ icon, label, onPress, active, danger, accessibilityLabel }) {
  const { fontScale } = useWindowDimensions();
  const color = danger ? C.danger : active ? C.accent : C.primary;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      activeOpacity={0.75}
      style={[styles.toolButton, active && styles.activeToolButton]}
    >
      <View style={[styles.toolIcon, active && styles.activeToolIcon, danger && styles.dangerToolIcon]}>
        <Ionicons name={icon} size={20} color={color} />
      </View>
      <Text style={[styles.toolLabel, { color, lineHeight: Math.ceil(12 * fontScale) }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function DesignEditorScreen({ route, navigation }) {
  const showToast = useToast();
  const ed = useEditorState();
  const { design } = ed;
  const { height: windowHeight, fontScale } = useWindowDimensions();
  const compactLayout = windowHeight < 700;
  const [sel, setSel] = useState(null);
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [layers, setLayers] = useState(false);
  const [sections, setSections] = useState(false);
  const [stickers, setStickers] = useState(false);
  const [aiVisible, setAiVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [entitlements, setEntitlements] = useState(null);
  const initialDesignRef = useRef(null);
  const allowLeave = useRef(false);
  const exitPromptOpen = useRef(false);
  const savePromise = useRef(null);
  const persistCurrentRef = useRef(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const p = route.params || {};
        let accountEntitlements = null;
        try {
          accountEntitlements = await getSubscriptionEntitlements();
          if (active) setEntitlements(accountEntitlements);
        } catch (_error) {
          accountEntitlements = null;
        }
        const loadedDesign = p.designId ? await getDesign(p.designId) : createFromTemplate(p.templateId);
        if (!loadedDesign) {
          Alert.alert('Not found', 'This design could not be opened.');
          if (active) goBackOrNavigate(navigation, 'MiniApps');
          return;
        }
        const d = normalizeElementIds(loadedDesign, uid);
        if (active) {
          initialDesignRef.current = d;
          ed.init(d);
        }
      } catch (error) {
        Alert.alert('Could not open editor', error.message || String(error));
        if (active) goBackOrNavigate(navigation, 'MiniApps');
      }
    })();
    return () => { active = false; };
  }, [route.params?.designId, route.params?.templateId, route.params?.editorInstanceId, ed.init, navigation]);
  useFocusEffect(useCallback(() => {
    let active = true;
    const appStateSubscription = subscribeToAppResume(AppState, async () => {
      try {
        const accountEntitlements = await getSubscriptionEntitlements();
        if (active) setEntitlements(accountEntitlements);
      } catch (_error) {
        if (active) setEntitlements(null);
      }
    });
    return () => {
      active = false;
      appStateSubscription.remove();
    };
  }, []));
  const persistCurrentDesign = useCallback(() => {
    if (savePromise.current) return savePromise.current;
    setSaving(true);
    const operation = saveLatestDesignWithFeedback({
      getDesign: ed.getCurrentDesign,
      persist: (latestDesign) => saveDesign(latestDesign, { unlimited: entitlements?.plan === 'pro' }),
      notify: showToast,
    }).then((saved) => {
      initialDesignRef.current = ed.getCurrentDesign();
      return saved;
    });
    savePromise.current = operation;
    const releaseSave = () => {
      if (savePromise.current === operation) savePromise.current = null;
      setSaving(false);
    };
    operation.then(releaseSave, releaseSave);
    return operation;
  }, [ed.getCurrentDesign, entitlements?.plan, showToast]);
  persistCurrentRef.current = persistCurrentDesign;

  const save = useCallback(async () => {
    try {
      await persistCurrentDesign();
    } catch {
      showToast('Unable to save design. Please try again.', 'error');
    }
  }, [persistCurrentDesign, showToast]);
  useEffect(() => navigation.addListener('beforeRemove', (event) => {
    const currentDesign = ed.getCurrentDesign();
    const dirty = !!(currentDesign && initialDesignRef.current && currentDesign !== initialDesignRef.current);
    if (!shouldConfirmEditorExit({ allowLeave: allowLeave.current, dirty })) return;
    event.preventDefault();
    if (exitPromptOpen.current) return;
    if (savePromise.current) {
      showToast('A save is already in progress. Please wait.', 'info');
      return;
    }

    exitPromptOpen.current = true;
    const continueEditing = () => { exitPromptOpen.current = false; };
    const discard = async () => {
      try {
        const initialDesign = initialDesignRef.current;
        const savedDesign = initialDesign?.id ? await getDesign(initialDesign.id) : null;
        const restoredDesign = normalizeElementIds(savedDesign || initialDesign, uid);
        if (restoredDesign) {
          ed.init(restoredDesign);
          initialDesignRef.current = restoredDesign;
        }
        exitPromptOpen.current = false;
        allowLeave.current = true;
        showToast('Changes discarded');
        navigation.dispatch(event.data.action);
      } catch (error) {
        exitPromptOpen.current = false;
        Alert.alert('Could not discard changes', error.message || String(error));
      }
    };
    Alert.alert('Unsaved changes', 'Save your edits before leaving, discard them, or continue editing.', [
      { text: 'Continue Editing', style: 'cancel', onPress: () => {
        continueEditing();
        showToast('Continuing editing', 'info');
      } },
      { text: 'Discard Changes', style: 'destructive', onPress: discard },
      {
        text: 'Save and Leave',
        onPress: async () => {
          try {
            await persistCurrentRef.current();
            exitPromptOpen.current = false;
            allowLeave.current = true;
            navigation.dispatch(event.data.action);
          } catch (error) {
            exitPromptOpen.current = false;
            showToast('Unable to save design. Please try again.', 'error');
          }
        },
      },
    ], { cancelable: true, onDismiss: continueEditing });
  }), [navigation, ed.getCurrentDesign, showToast]);

  const leave = useCallback(() => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.replace('MiniApps');
  }, [navigation]);
  const hasDesign = !!design;
  const deleteElement = (item) => Alert.alert('Delete element?', 'This element will be removed from your design.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => { ed.removeElement(item.id); setSel(null); } },
  ]);
  const confirmAction = (title, message, label, action) => Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: label, style: 'destructive', onPress: action },
  ]);
  useLayoutEffect(() => {
    navigation.setOptions({ headerLeft: () => (
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back" onPress={leave} style={{ minWidth: 54, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="arrow-back" size={20} color={C.text} /><Text style={{ fontSize: 9, color: C.text }}>Back</Text>
      </TouchableOpacity>
    ), headerRight: () => (
      <View style={styles.headerActions}>
        <EditorHeaderAction icon="arrow-undo-outline" label="Undo" disabled={!ed.canUndo} onPress={ed.undo} />
        <EditorHeaderAction icon="arrow-redo-outline" label="Redo" disabled={!ed.canRedo} onPress={ed.redo} />
        <EditorHeaderAction icon="sparkles-outline" label="AI" primary disabled={!hasDesign} onPress={() => setAiVisible(true)} />
        <View style={styles.saveHeaderGap}>
          <EditorHeaderAction icon="checkmark" label={saving ? 'Saving' : 'Save'} primary disabled={saving || !hasDesign} onPress={save} />
        </View>
      </View>
    ) });
  }, [navigation, leave, saving, hasDesign, save, ed.canUndo, ed.canRedo, ed.undo, ed.redo]);

  const selectElement = useCallback((elementId) => setSel(elementId), []);
  const api = useMemo(() => ({
    select: selectElement,
    begin: ed.begin,
    live: ed.live,
    end: ed.end,
  }), [selectElement, ed.begin, ed.live, ed.end]);
  if (!design) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator size="large" color={C.primary} /></View>;

  const editorActions = {
    ...ed,
    duplicate: ed.duplicate,
    reorder: ed.reorder,
    patchEl: (elementId, patch) => {
      return ed.patchEl(elementId, patch);
    },
  };

  const scale = area.w ? Math.min((area.w - 24) / design.width, (area.h - 24) / design.height) : 0.3;
  const el = design.elements.find((e) => e.id === sel) || null;
  const center = (w, h) => ({ x: Math.round((design.width - w) / 2), y: Math.round((design.height - h) / 2) });
  const add = (e) => { ed.addElement(e); setSel(e.id); };
  const addSticker = (glyph) => add(txt(glyph, center(60, 60).x, center(60, 60).y, 60, 60, { fontSize: 44, align: 'center' }));
  const choose = async (cb) => { try { const uri = await pickImage(); if (uri) cb(uri); } catch (e) { Alert.alert('Image error', String(e.message || e)); } };
  const resizeCanvas = (nextWidth, nextHeight, swapAxes = false) => {
    const sx = swapAxes ? nextWidth / design.height : nextWidth / design.width;
    const sy = swapAxes ? nextHeight / design.width : nextHeight / design.height;
    const elements = design.elements.map((item) => ({
      ...item,
      x: Math.round((swapAxes ? item.y : item.x) * sx),
      y: Math.round((swapAxes ? item.x : item.y) * sy),
      w: Math.max(1, Math.round((swapAxes ? item.h : item.w) * sx)),
      h: Math.max(1, Math.round((swapAxes ? item.w : item.h) * sy)),
    }));
    ed.patchDesign({ width: nextWidth, height: nextHeight, elements });
  };
  const autofill = async () => {
    try {
      const profile = await getProfile();
      if (!profile.name && !profile.email && !profile.phone && !profile.jobTitle && !profile.photoUri) {
        Alert.alert(
          'Profile details needed',
          'Add your name or contact details in Profile first, then return here to use Autofill.',
          [
            { text: 'Not now', style: 'cancel' },
            { text: 'Open Profile', onPress: () => navigation.navigate('Profile') },
          ],
        );
        return;
      }
      const replacements = [
        ['Your Name', profile.name], ['Professional Title', profile.jobTitle], ['Designation', profile.jobTitle],
        ['you@email.com', profile.email], ['you@company.com', profile.email], ['+92 300 0000000', profile.phone],
      ].filter(([, value]) => value);
      const elements = design.elements.map((item) => {
        let next = item;
        if (item.type === 'text') {
          let text = item.text;
          replacements.forEach(([from, to]) => { text = text.split(from).join(to); });
          if (text !== item.text) next = { ...next, text };
        }
        if (item.type === 'image' && profile.photoUri && !item.uri && (design.appType === 'resume' || design.appType === 'card')) next = { ...next, uri: profile.photoUri };
        return next;
      });
      ed.patchDesign({ elements });
      Alert.alert('Profile details added', 'Review the filled fields and adjust the layout if needed.');
    } catch (error) {
      Alert.alert('Autofill failed', error.message || String(error));
    }
  };
  const sectionGroups = design.appType === 'resume' ? design.elements.reduce((groups, item) => {
    if (!item.sectionId) return groups;
    if (!groups[item.sectionId]) groups[item.sectionId] = [];
    groups[item.sectionId].push(item);
    return groups;
  }, {}) : {};
  const addLocalResumeSection = (name) => {
    const sectionId = uid();
    const y = Math.max(0, ...design.elements.map((item) => item.y + item.h)) + 12;
    const heading = { ...txt(name, 40, y, design.width - 80, 22, { fontSize: 13, fontWeight: '700', color: design.palette.primary }), sectionId, sectionRole: 'heading' };
    const divider = { ...shp(40, y + 23, design.width - 80, 1.5, design.palette.primary, { opacity: 0.5 }), sectionId, sectionRole: 'divider' };
    const body = { ...txt(`Add your ${name.toLowerCase()} details here.`, 40, y + 30, design.width - 80, 50, { fontSize: 12 }), sectionId, sectionRole: 'body' };
    ed.patchDesign({ height: Math.max(design.height, y + 100), elements: [...design.elements, heading, divider, body] });
    setSel(heading.id);
    setSections(false);
  };
  const addResumeSection = addLocalResumeSection;
  const removeResumeSection = (sectionId) => Alert.alert('Remove section?', 'The section title, divider and content will be removed.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => ed.patchDesign({ elements: design.elements.filter((item) => item.sectionId !== sectionId) }) },
  ]);
  const moveResumeSection = (sectionId, direction) => {
    const ordered = Object.entries(sectionGroups).map(([id, items]) => ({ id, top: Math.min(...items.map((item) => item.y)) })).sort((a, b) => a.top - b.top);
    const index = ordered.findIndex((item) => item.id === sectionId);
    const other = ordered[index + direction];
    if (!other) return;
    const currentTop = ordered[index].top;
    const shiftCurrent = other.top - currentTop;
    const shiftOther = currentTop - other.top;
    const elements = design.elements.map((item) => item.sectionId === sectionId
      ? { ...item, y: item.y + shiftCurrent }
      : item.sectionId === other.id ? { ...item, y: item.y + shiftOther } : item);
    ed.patchDesign({ elements });
  };
  const availableSections = RESUME_SECTIONS.filter((name) => name === 'CUSTOM SECTION' || !Object.values(sectionGroups).some((group) => {
    const heading = group.find((item) => item.sectionRole === 'heading');
    const title = (heading?.text || '').toUpperCase();
    return title === name || (name === 'SUMMARY' && title === 'PROFILE');
  }));
  const dockMaxHeight = Math.round(windowHeight * (fontScale > 1.25 ? 0.58 : 0.54));
  const applyAiText = (elementId, text) => {
    if (elementId) {
      ed.patchEl(elementId, { text });
      return;
    }

    const padding = design.appType === 'resume' ? 40 : 20;
    const width = Math.max(80, design.width - padding * 2);
    const fontSize = design.appType === 'resume' ? 12 : 14;
    const lineHeight = Math.ceil(fontSize * 1.25);
    const charactersPerLine = Math.max(8, Math.floor(width / (fontSize * 0.55)));
    const estimatedLines = text.split(/\r?\n/).reduce(
      (total, line) => total + Math.max(1, Math.ceil(line.length / charactersPerLine)),
      0,
    );
    const maxHeight = Math.max(lineHeight * 2, design.height - padding * 2);
    const height = Math.min(Math.max(lineHeight * 2, estimatedLines * lineHeight + 8), maxHeight);
    const x = Math.round((design.width - width) / 2);
    const y = design.appType === 'resume'
      ? Math.max(padding, ...design.elements.map((item) => item.y + item.h)) + 12
      : Math.max(padding, Math.round((design.height - height) / 2));
    const element = txt(text, x, y, width, height, {
      fontSize,
      lineHeight,
      autoFit: true,
      maxLines: Math.max(1, Math.floor(height / lineHeight)),
    });

    if (design.appType === 'resume' && y + height + padding > design.height) {
      ed.patchDesign({ height: y + height + padding, elements: [...design.elements, element] });
    } else {
      ed.addElement(element);
    }
    setSel(element.id);
  };
  const applyAiDesign = (response) => {
    const suggestions = response?.suggestions || {};
    ed.commit((current) => {
      const oldPalette = current.palette || {};
      const oldBackground = current.background || {};
      const colors = suggestions.colors || {};
      const palette = {
        ...oldPalette,
        ...(colors.primary ? { primary: colors.primary } : {}),
        ...(colors.secondary ? { secondary: colors.secondary } : {}),
      };
      const background = colors.background
        ? { ...oldBackground, color: colors.background }
        : oldBackground;
      const replaceColor = (value, oldColor, nextColor) => (
        typeof oldColor === 'string'
        && typeof value === 'string'
        && value.toLowerCase() === oldColor.toLowerCase()
        && typeof nextColor === 'string'
          ? nextColor
          : value
      );
      let elements = current.elements.map((element) => {
        let next = {
          ...element,
          color: replaceColor(element.color, oldPalette.primary, colors.primary)
            || element.color,
        };
        next.color = replaceColor(next.color, oldPalette.secondary, colors.secondary) || next.color;
        next.bg = replaceColor(next.bg, oldPalette.primary, colors.primary);
        next.bg = replaceColor(next.bg, oldPalette.secondary, colors.secondary);
        next.borderColor = replaceColor(next.borderColor, oldPalette.primary, colors.primary);
        next.borderColor = replaceColor(next.borderColor, oldPalette.secondary, colors.secondary);
        if (colors.text && element.type === 'text') {
          next.color = colors.text;
        }
        if (suggestions.fonts) {
          if (element.type === 'text') {
            const isHeading = (element.fontSize || 0) >= 18;
            const fontFamily = isHeading
              ? suggestions.fonts.heading
              : suggestions.fonts.body;
            if (fontFamily) next.fontFamily = fontFamily;
          }
        }
        if (suggestions.typography?.headingSize && element.type === 'text' && (element.fontSize || 0) >= 18) {
          next.fontSize = suggestions.typography.headingSize;
        }
        if (suggestions.typography?.bodySize && element.type === 'text' && (element.fontSize || 0) < 18) {
          next.fontSize = suggestions.typography.bodySize;
        }
        if (suggestions.layout?.alignment && element.type === 'text') {
          next.align = suggestions.layout.alignment;
        }
        return next;
      });

      if (suggestions.layout?.spacing) {
        const spacing = suggestions.layout.spacing === 'compact'
          ? 8
          : suggestions.layout.spacing === 'spacious'
            ? 24
            : 16;
        const textElements = elements
          .map((element, index) => ({ element, index }))
          .filter(({ element }) => element.type === 'text')
          .sort((a, b) => a.element.y - b.element.y);
        let previousBottom = null;
        textElements.forEach(({ element, index }) => {
          if (previousBottom !== null && element.y > previousBottom) {
            elements[index] = { ...element, y: previousBottom + spacing };
          }
          previousBottom = (elements[index].y + elements[index].h);
        });
      }
      return { ...current, background, palette, elements };
    });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <View style={[styles.canvasArea, compactLayout && styles.compactCanvasArea]} onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        <View style={styles.canvasFrame}>
          <DesignView design={design} scale={scale} selectedId={sel} api={api} />
        </View>
      </View>
      <View style={[styles.toolPanel, { maxHeight: dockMaxHeight }, compactLayout && styles.compactToolPanel]}>
        <View style={styles.toolGroup}>
          <Text style={styles.toolGroupTitle}>ADD ELEMENTS</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.toolRow} contentContainerStyle={styles.toolRowContent}>
            <EditorTool icon="text-outline" label="Add Text" onPress={() => add(txt('New text', center(180, 40).x, center(180, 40).y, 180, 40, { fontSize: 22 }))} />
            <EditorTool icon="image-outline" label="Add Image" onPress={() => choose((uri) => { const e = img(center(120, 120).x, center(120, 120).y, 120, 120, { uri }); add(e); })} />
            <EditorTool icon="square-outline" label="Add Shape" onPress={() => add(shp(center(120, 80).x, center(120, 80).y, 120, 80, design.palette.primary, { radius: 8 }))} />
            <EditorTool icon="ellipse-outline" label="Circle" onPress={() => add(shp(center(90, 90).x, center(90, 90).y, 90, 90, design.palette.secondary, { radius: 45 }))} />
            <EditorTool icon="happy-outline" label="Add Sticker" active={stickers} onPress={() => setStickers(!stickers)} />
          </ScrollView>
        </View>
        <View style={styles.toolGroup}>
          <Text style={styles.toolGroupTitle}>CANVAS & DESIGN</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.toolRow} contentContainerStyle={styles.toolRowContent}>
            <EditorTool icon="color-palette-outline" label="Background" active={!el} onPress={() => setSel(null)} accessibilityLabel="Show background controls" />
            <EditorTool icon="layers-outline" label="Layers" onPress={() => setLayers(true)} />
            <EditorTool icon="refresh-outline" label="Reset" danger onPress={() => Alert.alert('Reset design?', 'This restores the original template (you can undo).', [{ text: 'Cancel', style: 'cancel' }, { text: 'Reset', style: 'destructive', onPress: () => { ed.resetToTemplate(); setSel(null); } }])} accessibilityLabel="Reset template" />
            {design.appType === 'resume' ? <EditorTool icon="list-outline" label="Sections" onPress={() => setSections(true)} /> : null}
            {design.appType === 'resume' || design.appType === 'card' ? <EditorTool icon="person-outline" label="Autofill" onPress={autofill} /> : null}
          </ScrollView>
        </View>
        {design.appType === 'card' ? <View style={styles.formatRow}><Text style={styles.formatLabel}>CARD ORIENTATION</Text><Seg value={design.width >= design.height ? 'landscape' : 'portrait'} onChange={(value) => { if ((value === 'landscape') !== (design.width >= design.height)) resizeCanvas(design.height, design.width, true); }} options={[{ k: 'landscape', label: 'Landscape' }, { k: 'portrait', label: 'Portrait' }]} /></View> : null}
        {design.appType === 'invite' ? <View style={styles.formatRow}><Text style={styles.formatLabel}>INVITATION SIZE</Text><Seg value={design.width === design.height ? 'square' : design.height > design.width * 1.5 ? 'story' : design.width > design.height ? 'landscape' : 'portrait'} onChange={(value) => { const sizes = { portrait: [360, 500], landscape: [500, 350], square: [400, 400], story: [360, 640] }; resizeCanvas(...sizes[value]); }} options={[{ k: 'portrait', label: 'Portrait' }, { k: 'landscape', label: 'Landscape' }, { k: 'square', label: 'Square' }, { k: 'story', label: 'Story' }]} /></View> : null}
        {stickers && <View style={styles.stickerPicker}>
          <Text style={styles.toolGroupTitle}>CHOOSE A STICKER</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.stickerRow} contentContainerStyle={styles.toolRowContent}>{STICKERS.map((sticker, index) => (
            <EditorTool key={sticker} icon="happy-outline" label={['Star', 'Heart', 'Party', 'Moon', 'Flower', 'Balloon', 'Ring', 'Mosque', 'Sparkle', 'Cake', 'Leaf', 'Crown'][index]} onPress={() => addSticker(sticker)} />))}</ScrollView>
        </View>}
        <ScrollView style={styles.propertyScroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.propertyContent}>
          <PropertyPanel el={el} design={design} ed={editorActions}
            onPickImage={() => choose((uri) => ed.patchEl(el.id, { uri }))}
            onPickBg={() => choose((uri) => ed.patchBackground({ uri }))}
            onRemoveBg={() => confirmAction('Remove background image?', 'The background image will be removed from this design.', 'Remove', () => ed.patchBackground({ uri: null }))}
            onClearImage={() => confirmAction('Remove this image?', 'The selected image will be removed from this design.', 'Remove', () => ed.patchEl(el.id, { uri: null }))}
            onDelete={deleteElement} />
        </ScrollView>
      </View>
      <Modal visible={sections} animationType="slide" transparent onRequestClose={() => setSections(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}>
          <View style={{ maxHeight: '75%', backgroundColor: '#fff', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 17, fontWeight: '700', color: C.text }}>Resume sections</Text>
              <Btn icon="close-circle-outline" label="Close" onPress={() => setSections(false)} />
            </View>
            <Text style={{ color: C.muted, fontSize: 12, marginVertical: 7 }}>Add a standard section or custom section</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>{availableSections.map((name) => <Btn key={name} icon="add-circle-outline" label={`Add ${name === 'CUSTOM SECTION' ? 'Custom' : name}`} onPress={() => addResumeSection(name)} />)}</ScrollView>
            <ScrollView>{Object.entries(sectionGroups).map(([sectionId, group]) => {
              const heading = group.find((item) => item.sectionRole === 'heading');
              const title = heading?.text || 'Resume section';
              return (
                <View key={sectionId} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 5, borderBottomWidth: 1, borderColor: C.border }}>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Edit ${title}`} onPress={() => { setSel(heading?.id || group[0].id); setSections(false); }} style={{ flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center' }}>
                    <Ionicons name="reorder-three-outline" size={18} color={C.primary} /><Text numberOfLines={1} style={{ marginLeft: 7, color: C.text, flex: 1 }}>{title}</Text>
                  </TouchableOpacity>
                  <Btn icon="arrow-up" label="Raise" onPress={() => moveResumeSection(sectionId, -1)} />
                  <Btn icon="arrow-down" label="Lower" onPress={() => moveResumeSection(sectionId, 1)} />
                  <Btn icon="trash-outline" label="Remove" color={C.danger} onPress={() => removeResumeSection(sectionId)} />
                </View>
              );
            })}</ScrollView>
          </View>
        </View>
      </Modal>
      <Modal visible={layers} animationType="slide" transparent onRequestClose={() => setLayers(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}>
          <View style={{ maxHeight: '70%', backgroundColor: '#fff', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={{ fontSize: 17, fontWeight: '700' }}>Layers (top first)</Text><Btn icon="close-circle-outline" label="Close" onPress={() => setLayers(false)} /></View>
            <ScrollView>{[...design.elements].reverse().map((e) => (
              <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderColor: C.border, backgroundColor: sel === e.id ? C.primary + '15' : '#fff' }}>
                <Btn icon={e.type === 'text' ? 'text-outline' : e.type === 'image' ? 'image-outline' : 'square-outline'} label={e.type === 'text' ? (e.text || 'Text').slice(0, 10) : e.type === 'image' ? 'Image' : 'Shape'} onPress={() => { setSel(e.id); setLayers(false); }} />
                <Btn icon={e.visible ? 'eye' : 'eye-off'} label={e.visible ? 'Hide' : 'Show'} onPress={() => ed.patchEl(e.id, { visible: !e.visible })} />
                <Btn icon={e.locked ? 'lock-closed' : 'lock-open-outline'} label={e.locked ? 'Unlock' : 'Lock'} onPress={() => ed.patchEl(e.id, { locked: !e.locked })} />
                <Btn icon="arrow-up" label="Raise" onPress={() => editorActions.reorder(e.id, 'up')} />
                <Btn icon="arrow-down" label="Lower" onPress={() => editorActions.reorder(e.id, 'down')} />
              </View>))}</ScrollView>
          </View>
        </View>
      </Modal>
      <AiAssistantModal
        visible={aiVisible}
        onClose={() => setAiVisible(false)}
        design={design}
        selectedElement={el}
        onApplyText={applyAiText}
        onApplyDesign={applyAiDesign}
      />
      {saving && <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator size="large" color={C.primary} /><Text style={{ marginTop: 8 }}>Saving…</Text></View>}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  saveHeaderGap: { marginLeft: 9 },
  headerAction: {
    minWidth: 42,
    minHeight: 44,
    paddingHorizontal: 2,
    paddingVertical: 3,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  saveAction: { minWidth: 48, backgroundColor: '#F0EFFB' },
  disabledAction: { opacity: 0.72 },
  headerActionLabel: { fontSize: 9, lineHeight: 11, fontWeight: '700', marginTop: 1 },
  canvasArea: {
    flex: 1.45,
    minHeight: 128,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.bg,
    padding: 12,
  },
  compactCanvasArea: { padding: 8 },
  canvasFrame: {
    borderWidth: 1,
    borderColor: '#FFFFFF',
    shadowColor: '#172033',
    shadowOpacity: 0.12,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  toolPanel: {
    flex: 1,
    flexBasis: 0,
    minHeight: 220,
    backgroundColor: C.card,
    borderTopWidth: 1,
    borderTopColor: C.border,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 10,
    paddingTop: 8,
  },
  compactToolPanel: { minHeight: 205, paddingHorizontal: 6, paddingTop: 6 },
  toolGroup: { marginBottom: 5 },
  toolGroupTitle: { color: C.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1, marginBottom: 3 },
  toolRow: { flexGrow: 0 },
  toolRowContent: { alignItems: 'stretch', paddingRight: 4 },
  toolButton: {
    minWidth: 68,
    minHeight: 60,
    paddingHorizontal: 4,
    paddingVertical: 4,
    marginRight: 6,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeToolButton: { backgroundColor: '#F6F5FD', borderColor: '#C9C8F0' },
  toolIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  activeToolIcon: { backgroundColor: '#E8E7FA' },
  dangerToolIcon: { backgroundColor: '#FBEDEE' },
  toolLabel: { maxWidth: 78, textAlign: 'center', fontSize: 10, fontWeight: '600', marginTop: 2 },
  formatRow: { marginTop: 3, marginBottom: 3 },
  formatLabel: { color: C.muted, fontSize: 10, marginBottom: 3 },
  stickerPicker: { marginBottom: 4 },
  stickerRow: { flexGrow: 0 },
  propertyScroll: { flex: 1, minHeight: 0 },
  propertyContent: { paddingBottom: 24 },
});
