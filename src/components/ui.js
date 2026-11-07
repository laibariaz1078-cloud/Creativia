import React from 'react';
import { TouchableOpacity, Text, View, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export const SPACE = Object.freeze({ xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 40 });
export const TYPE = Object.freeze({ caption: 12, body: 14, button: 15, bodyEmphasis: 16, section: 20, title: 26, display: 32 });
export const RADIUS = Object.freeze({ sm: 8, md: 12, lg: 16, xl: 22, pill: 999 });
export const C = Object.freeze({
  primary: '#24324A',
  accent: '#5B5BD6',
  premium: '#B89455',
  bg: '#F5F4F1',
  card: '#FFFFFF',
  text: '#202838',
  muted: '#667085',
  border: '#E4E7EC',
  danger: '#C24145',
  ok: '#267A5A',
});
export const PALETTE = ['#000000', '#FFFFFF', '#1F2937', '#6B7280', '#DC2626', '#EA580C', '#F59E0B', '#16A34A', '#0F766E', '#2563EB', '#5B5BD6', '#9333EA', '#DB2777', '#C9A24B', '#FDE68A', '#E0F2FE'];

export const uiStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  surfaceCard: { backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border },
  input: { minHeight: 48, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border, paddingHorizontal: SPACE.md, backgroundColor: C.card, color: C.text },
  primaryButton: { minHeight: 48, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: C.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: '#FFFFFF', fontSize: TYPE.button, fontWeight: '700' },
  sectionTitle: { color: C.text, fontSize: TYPE.section, fontWeight: '700', letterSpacing: -0.3 },
  stateCard: { backgroundColor: '#EFEEE9', borderRadius: RADIUS.md, padding: SPACE.lg, alignItems: 'center' },
  errorText: { color: C.danger, fontSize: TYPE.body, lineHeight: 20 },
});

export function Btn({ icon, label, onPress, active, disabled, color }) {
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[s.btn, active && { backgroundColor: C.accent + '18', borderColor: C.accent }, disabled && { opacity: 0.35 }]}>
      <Ionicons name={icon} size={20} color={color || (active ? C.accent : C.text)} />
      <Text style={[s.btnTxt, color && { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}
export function Primary({ title, onPress, icon, style, disabled, loading, color }) {
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={title} disabled={disabled || loading} onPress={onPress} style={[uiStyles.primaryButton, (disabled || loading) && { opacity: 0.6 }, color && { backgroundColor: color }, style]}>
      {loading ? <ActivityIndicator color="#fff" /> : <>{icon && <Ionicons name={icon} size={18} color="#fff" style={{ marginRight: 6 }} />}<Text style={uiStyles.primaryButtonText}>{title}</Text></>}
    </TouchableOpacity>
  );
}
export function HeaderBack({ onPress }) {
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back" onPress={onPress} style={{ minWidth: 52, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginRight: 8 }}>
      <Ionicons name="arrow-back" size={20} color={C.text} />
      <Text style={{ color: C.text, fontSize: 9 }}>Back</Text>
    </TouchableOpacity>
  );
}
export function Swatches({ value, onPick, colors = PALETTE }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 4 }}>
      {colors.map((c) => (
        <TouchableOpacity key={c} accessibilityRole="button" accessibilityLabel={'Select color ' + c} onPress={() => onPick(c)} style={s.swTouch}>
          <View style={[s.sw, { backgroundColor: c }, (value || '').toLowerCase() === c.toLowerCase() && { borderColor: C.accent, borderWidth: 3 }]} />
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><Ionicons name="color-palette-outline" size={9} color={C.muted} /><Text style={s.swText}>{c.slice(1, 4)}</Text></View>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}
export function Stepper({ label, value, onChange, step = 1, min = 0, max = 999, fmt }) {
  const set = (v) => onChange(Math.max(min, Math.min(max, Math.round(v * 100) / 100)));
  return (
    <View style={s.stepper}>
      <Text style={s.stLabel}>{label}</Text>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Decrease ${label}`} style={s.stBtn} onPress={() => set(value - step)}><Ionicons name="remove" size={16} color={C.text} /><Text style={s.stBtnLabel}>Less</Text></TouchableOpacity>
      <Text style={s.stVal}>{fmt ? fmt(value) : Math.round(value)}</Text>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Increase ${label}`} style={s.stBtn} onPress={() => set(value + step)}><Ionicons name="add" size={16} color={C.text} /><Text style={s.stBtnLabel}>More</Text></TouchableOpacity>
    </View>
  );
}
export function Seg({ options, value, onChange }) {
  return (
    <View style={s.seg}>
      {options.map((o) => (
        <TouchableOpacity key={o.k} accessibilityRole="button" accessibilityLabel={o.label || o.k} accessibilityState={{ selected: value === o.k }} onPress={() => onChange(o.k)} style={[s.segItem, value === o.k && { backgroundColor: C.primary }]}>
          <Ionicons name={o.icon || (value === o.k ? 'checkmark-circle' : 'ellipse-outline')} size={16} color={value === o.k ? '#fff' : C.text} />
          <Text style={{ color: value === o.k ? '#fff' : C.text, fontSize: 12 }}>{o.label || o.k}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}
export function Empty({ icon = 'folder-open-outline', title, sub }) {
  return (
    <View style={{ alignItems: 'center', padding: 40 }}>
      <Ionicons name={icon} size={56} color={C.muted} />
      <Text style={{ fontSize: 17, fontWeight: '700', color: C.text, marginTop: 10 }}>{title}</Text>
      {sub ? <Text style={{ color: C.muted, textAlign: 'center', marginTop: 4 }}>{sub}</Text> : null}
    </View>
  );
}
export const Label = ({ children }) => <Text style={{ fontSize: 11, fontWeight: '700', color: C.muted, marginTop: 10, marginBottom: 2, textTransform: 'uppercase' }}>{children}</Text>;

const s = StyleSheet.create({
  btn: { minWidth: 56, minHeight: 48, paddingHorizontal: 8, marginRight: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: C.border, backgroundColor: '#fff' },
  btnTxt: { fontSize: 10, color: C.text, marginTop: 2 },
  swTouch: { minWidth: 46, minHeight: 46, alignItems: 'center', justifyContent: 'center', marginRight: 3 },
  sw: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: '#cfd3de' },
  swText: { fontSize: 8, color: C.muted, marginTop: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', marginRight: 14, marginVertical: 4 },
  stLabel: { fontSize: 12, color: C.muted, marginRight: 6, width: 44 },
  stBtn: { minWidth: 44, minHeight: 44, borderRadius: 8, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  stBtnLabel: { fontSize: 8, color: C.muted },
  stVal: { width: 38, textAlign: 'center', fontWeight: '600', color: C.text },
  seg: { flexDirection: 'row', borderWidth: 1, borderColor: C.border, borderRadius: 10, overflow: 'hidden', marginRight: 10 },
  segItem: { minWidth: 44, minHeight: 44, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
});
