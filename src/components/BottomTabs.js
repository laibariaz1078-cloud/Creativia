import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from './ui';

const TABS = [
  { name: 'Home', label: 'Home', icon: 'home-outline' },
  { name: 'MyDesigns', label: 'My Designs', icon: 'albums-outline' },
  { name: 'Profile', label: 'Profile', icon: 'person-circle-outline' },
  { name: 'Settings', label: 'Settings', icon: 'settings-outline' },
];

export default function BottomTabs({ navigation, active }) {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const labelLineHeight = Math.ceil(12 * fontScale);

  return (
    <View style={[styles.bar, { minHeight: 62 + insets.bottom, paddingBottom: Math.max(2, insets.bottom) }]}>
      {TABS.map((tab) => {
        const selected = active === tab.name;
        const color = selected ? C.accent : C.muted;
        return (
          <TouchableOpacity
            key={tab.name}
            accessibilityRole="button"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected }}
            onPress={() => navigation.navigate(tab.name)}
            style={styles.tab}
          >
            <Ionicons name={tab.icon} size={21} color={color} />
            <Text style={[styles.label, { color, lineHeight: labelLineHeight, fontWeight: selected ? '700' : '500' }]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 3,
  },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 58,
    paddingHorizontal: 2,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 10,
    textAlign: 'center',
    marginTop: 2,
  },
});
