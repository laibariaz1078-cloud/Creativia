import React from 'react';
import { View, Text, TextInput, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Btn, Swatches, Stepper, Seg, C } from '../components/ui';
import { FONT_NAMES } from '../utils/fonts';
const { getTextInputValue } = require('./textInputValue.cjs');

function TextContentInput({ element, live, end }) {
  const { fontScale } = useWindowDimensions();

  return (
    <TextInput
      accessibilityLabel="Text content"
      value={getTextInputValue(element)}
      multiline
      onChangeText={(text) => live(element.id, { text })}
      onBlur={end}
      placeholder="Enter text"
      placeholderTextColor={C.muted}
      textAlignVertical="top"
      style={[styles.textInput, { lineHeight: Math.ceil(21 * fontScale), maxHeight: Math.max(140, 150 * fontScale) }]}
    />
  );
}

function ControlRow({ children }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.controlRow}
    >
      {children}
    </ScrollView>
  );
}

function PanelSection({ icon, title, children }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeading}>
        <View style={styles.sectionIcon}><Ionicons name={icon} size={16} color={C.accent} /></View>
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function PropertyPanel({ el, design, ed, onPickImage, onPickBg, onDelete, onRemoveBg, onClearImage }) {
  const { fontScale } = useWindowDimensions();
  const p = (patch) => ed.patchEl(el.id, patch);

  if (!el) {
    return (
      <View>
        <PanelSection icon="color-palette-outline" title="Background">
          <Text style={styles.fieldLabel}>Background color</Text>
          <Swatches value={design.background.color} onPick={(color) => ed.patchBackground({ color })} />
          <ControlRow>
            <Btn icon="image-outline" label="Background image" onPress={onPickBg} />
            {design.background.uri ? <Btn icon="close-circle-outline" label="Remove image" color={C.danger} onPress={onRemoveBg} /> : null}
          </ControlRow>
        </PanelSection>
        <PanelSection icon="color-wand-outline" title="Theme colors">
          <Text style={styles.fieldLabel}>Primary color · recolors matching template elements</Text>
          <Swatches value={design.palette.primary} onPick={(color) => ed.setThemeColor('primary', color)} />
          <Text style={styles.fieldLabel}>Secondary color</Text>
          <Swatches value={design.palette.secondary} onPick={(color) => ed.setThemeColor('secondary', color)} />
        </PanelSection>
        <Text style={[styles.hint, { lineHeight: Math.ceil(19 * fontScale) }]}>
          Select an element on the canvas to edit it. Drag to move it or use the resize handle.
        </Text>
      </View>
    );
  }

  const isText = el.type === 'text';
  const isImage = el.type === 'image';
  const isShape = el.type === 'shape';

  return (
    <View>
      <PanelSection icon="options-outline" title="Element actions">
        <ControlRow>
          <Btn icon="copy-outline" label="Duplicate" onPress={() => ed.duplicate(el.id)} />
          <Btn icon="trash-outline" label="Delete" color={C.danger} onPress={() => onDelete(el)} />
          <Btn icon={el.locked ? 'lock-closed' : 'lock-open-outline'} label={el.locked ? 'Unlock' : 'Lock'} active={el.locked} onPress={() => p({ locked: !el.locked })} />
          <Btn icon={el.visible ? 'eye-off-outline' : 'eye-outline'} label={el.visible ? 'Hide' : 'Show'} onPress={() => p({ visible: !el.visible })} />
          <Btn icon="arrow-up" label="Forward" onPress={() => ed.reorder(el.id, 'up')} />
          <Btn icon="arrow-down" label="Backward" onPress={() => ed.reorder(el.id, 'down')} />
          <Btn icon="caret-up-circle-outline" label="To front" onPress={() => ed.reorder(el.id, 'front')} />
          <Btn icon="caret-down-circle-outline" label="To back" onPress={() => ed.reorder(el.id, 'back')} />
        </ControlRow>
      </PanelSection>

      {isText ? (
        <>
          <PanelSection icon="create-outline" title="Text content">
            <TextContentInput
              key={`text-${el.id}`}
              element={el}
              live={ed.live}
              end={ed.end}
            />
          </PanelSection>
          <PanelSection icon="text-outline" title="Typography">
            <Text style={styles.fieldLabel}>Font size</Text>
            <ControlRow><Stepper label="Size" value={el.fontSize} min={6} max={120} onChange={(value) => p({ fontSize: value })} /></ControlRow>
            <Text style={styles.fieldLabel}>Weight</Text>
            <ControlRow><Seg value={el.fontWeight} onChange={(value) => p({ fontWeight: value })} options={[{ k: '400', label: 'Regular' }, { k: '700', label: 'Bold' }, { k: '800', label: 'Black' }]} /></ControlRow>
            <Text style={styles.fieldLabel}>Style</Text>
            <ControlRow><Seg value={el.fontStyle} onChange={(value) => p({ fontStyle: value })} options={[{ k: 'normal', label: 'Normal' }, { k: 'italic', label: 'Italic' }]} /></ControlRow>
            <Text style={styles.fieldLabel}>Alignment</Text>
            <ControlRow><Seg value={el.align} onChange={(value) => p({ align: value })} options={[{ k: 'left', label: 'Left', icon: 'reorder-two' }, { k: 'center', label: 'Center', icon: 'menu' }, { k: 'right', label: 'Right', icon: 'reorder-two-outline' }]} /></ControlRow>
            <Text style={styles.fieldLabel}>Font family</Text>
            <ControlRow><Seg value={el.fontFamily} onChange={(value) => p({ fontFamily: value })} options={FONT_NAMES.map((name) => ({ k: name, label: name }))} /></ControlRow>
          </PanelSection>
          <PanelSection icon="color-palette-outline" title="Text colors">
            <Text style={styles.fieldLabel}>Text color</Text>
            <Swatches value={el.color} onPick={(color) => p({ color })} />
            <Text style={styles.fieldLabel}>Text background</Text>
            <Swatches value={el.bg} onPick={(color) => p({ bg: color })} />
          </PanelSection>
        </>
      ) : null}

      {isImage ? (
        <PanelSection icon="image-outline" title="Image">
          <ControlRow>
            <Btn icon="images-outline" label={el.uri ? 'Replace image' : 'Choose image'} onPress={onPickImage} />
            {el.uri ? <Btn icon="close-circle-outline" label="Clear image" color={C.danger} onPress={onClearImage} /> : null}
          </ControlRow>
        </PanelSection>
      ) : null}

      {isShape ? (
        <PanelSection icon="shapes-outline" title="Shape fill">
          <Text style={styles.fieldLabel}>Fill color</Text>
          <Swatches value={el.bg} onPick={(color) => p({ bg: color })} />
        </PanelSection>
      ) : null}

      <PanelSection icon="square-outline" title="Border and effects">
        <Text style={styles.fieldLabel}>Border color</Text>
        <Swatches value={el.borderColor || '#000000'} onPick={(color) => p({ borderColor: color })} />
        <ControlRow>
          <Stepper label="Border width" value={el.borderWidth || 0} max={20} onChange={(value) => p({ borderWidth: value })} />
          <Stepper label="Corner radius" value={el.radius || 0} step={4} max={500} onChange={(value) => p({ radius: value })} />
        </ControlRow>
        <ControlRow>
          <Btn icon="contrast-outline" label="Shadow" active={el.shadow} onPress={() => p({ shadow: !el.shadow })} />
          <Stepper label="Opacity" value={el.opacity ?? 1} step={0.1} min={0.1} max={1} fmt={(value) => `${Math.round(value * 100)}%`} onChange={(value) => p({ opacity: value })} />
        </ControlRow>
      </PanelSection>

      <PanelSection icon="move-outline" title="Position and size">
        <Text style={styles.fieldLabel}>Position</Text>
        <ControlRow>
          <Stepper label="X" value={el.x} step={5} min={-1000} max={2000} onChange={(value) => p({ x: value })} />
          <Stepper label="Y" value={el.y} step={5} min={-1000} max={2000} onChange={(value) => p({ y: value })} />
        </ControlRow>
        <Text style={styles.fieldLabel}>Size</Text>
        <ControlRow>
          <Stepper label="Width" value={el.w} step={5} min={10} max={2000} onChange={(value) => p({ w: value })} />
          <Stepper label="Height" value={el.h} step={5} min={10} max={2000} onChange={(value) => p({ h: value })} />
        </ControlRow>
        <Text style={styles.fieldLabel}>Rotation</Text>
        <ControlRow><Stepper label="Rotate" value={el.rotation || 0} step={15} min={-360} max={360} onChange={(value) => p({ rotation: value })} /></ControlRow>
      </PanelSection>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', marginBottom: 5 },
  sectionIcon: { width: 28, height: 28, borderRadius: 8, backgroundColor: '#F0EFFB', alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  sectionTitle: { color: C.text, fontSize: 14, fontWeight: '700', flexShrink: 1 },
  fieldLabel: { color: C.muted, fontSize: 12, fontWeight: '600', marginTop: 6, marginBottom: 2 },
  controlRow: { alignItems: 'center', paddingVertical: 2, paddingRight: 2 },
  textInput: { minHeight: 48, borderWidth: 1, borderColor: C.border, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: C.card, color: C.text, fontSize: 14 },
  hint: { color: C.muted, fontSize: 12, marginHorizontal: 2, marginBottom: 8 },
});

export default PropertyPanel;
