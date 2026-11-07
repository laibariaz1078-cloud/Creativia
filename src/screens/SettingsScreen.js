import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as FileSystem from 'expo-file-system';
import { C, Label, Primary, RADIUS, Seg, SPACE, TYPE } from '../components/ui';
import BottomTabs from '../components/BottomTabs';
import InfoLinks, { LEGAL_INFO_LINKS } from '../components/InfoLinks';
import { clearLocalData, DEFAULT_SETTINGS, getSettings, setSettings } from '../storage/designs';
import { useToast } from '../components/Toast';

export default function SettingsScreen({ navigation }) {
  const showToast = useToast();
  const [settings, setCurrent] = useState(DEFAULT_SETTINGS);
  useEffect(() => {
    getSettings().then(setCurrent).catch((error) => Alert.alert('Could not load settings', error.message || String(error)));
  }, []);
  const update = async (patch) => {
    const next = { ...settings, ...patch };
    setCurrent(next);
    try {
      await setSettings(next);
      showToast('Settings saved.');
    } catch (error) {
      setCurrent(settings);
      Alert.alert('Could not save settings', error.message || String(error));
    }
  };
  const clearData = () => Alert.alert('Clear all local data?', 'Saved designs, profile information, settings, export counts and generated files will be removed from this device.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Clear data', style: 'destructive', onPress: async () => {
      try {
        await clearLocalData();
        for (const name of ['exports', 'media']) {
          const uri = FileSystem.documentDirectory + name + '/';
          const info = await FileSystem.getInfoAsync(uri);
          if (info.exists) await FileSystem.deleteAsync(uri, { idempotent: true });
        }
        setCurrent(DEFAULT_SETTINGS);
        showToast('Local data cleared.');
        Alert.alert('Local data cleared', 'Saved data and generated files were removed from this device.');
      } catch (error) {
        Alert.alert('Could not clear local data', error.message || String(error));
      }
    } },
  ]);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.intro}>Personalize your exports, find help, and manage data stored on this device.</Text>
        <Text style={styles.sectionTitle}>Export preferences</Text>
        <View style={styles.preferenceCard}>
          <View style={styles.preferenceGroup}>
            <Label>Resume PDF page size</Label>
            <View style={styles.segmentRow}><Seg value={settings.pageSize} onChange={(pageSize) => update({ pageSize })} options={[{ k: 'a4', label: 'A4' }, { k: 'letter', label: 'US Letter' }]} /></View>
          </View>
          <View style={styles.separator} />
          <View style={styles.preferenceGroup}>
            <Label>Card / invitation image format</Label>
            <View style={styles.segmentRow}><Seg value={settings.imageFormat} onChange={(imageFormat) => update({ imageFormat })} options={[{ k: 'png', label: 'PNG' }, { k: 'jpg', label: 'JPEG' }]} /></View>
          </View>
        </View>
        <InfoLinks navigation={navigation} title="Help & Information" />
        <InfoLinks navigation={navigation} title="Legal & Privacy" links={LEGAL_INFO_LINKS} />
        <Text style={styles.sectionTitle}>Local data</Text>
        <View style={styles.dataCard}>
          <Text style={styles.dataDescription}>Remove saved designs, profile information, settings, export counts and generated files from this device.</Text>
          <Primary title="Clear all local data" icon="trash-outline" color={C.danger} style={{ marginTop: 12 }} onPress={clearData} />
        </View>
      </ScrollView>
      <BottomTabs navigation={navigation} active="Settings" />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: SPACE.md, paddingBottom: SPACE.xl },
  intro: { color: C.muted, fontSize: TYPE.body, lineHeight: 21, marginBottom: SPACE.lg },
  sectionTitle: { color: C.text, fontSize: TYPE.section, fontWeight: '800', marginTop: SPACE.md, marginBottom: SPACE.sm },
  preferenceCard: { backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border, paddingHorizontal: SPACE.md },
  preferenceGroup: { paddingVertical: SPACE.xs },
  segmentRow: { flexDirection: 'row', marginTop: SPACE.xs },
  separator: { height: 1, backgroundColor: C.border },
  dataCard: { backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border, padding: SPACE.md },
  dataDescription: { color: C.muted, fontSize: TYPE.body, lineHeight: 21 },
});
