import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, Alert, Modal, TextInput, ActivityIndicator, AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { C, Empty, Primary, Seg, Btn } from '../components/ui';
import BottomTabs from '../components/BottomTabs';
import { DesignView } from '../components/DesignView';
import { listDesigns, deleteDesign, duplicateDesign, renameDesign } from '../storage/designs';
import { APPS, uid } from '../templates';
import * as authApi from '../api/client';
import { countUniqueDesigns } from '../utils/designQuota.cjs';
import { subscribeToAppResume } from '../utils/subscriptionRefresh.cjs';
import { useToast } from '../components/Toast';

export default function MyDesignsScreen({ navigation }) {
  const showToast = useToast();
  const [list, setList] = useState(null);
  const [listError, setListError] = useState(null);
  const [entitlements, setEntitlements] = useState(null);
  const [filter, setFilter] = useState('all');
  const [ren, setRen] = useState(null);
  const refreshEntitlements = useCallback(async () => {
    try {
      setEntitlements(await authApi.hasAccessToken() ? await authApi.getSubscriptionEntitlements() : null);
    } catch (_error) {
      setEntitlements(null);
    }
  }, []);
  const load = useCallback(async () => {
    setList(null);
    setListError(null);
    try {
      setList(await listDesigns());
    } catch (error) {
      const message = error.message || String(error);
      setListError(message);
      Alert.alert('Could not load designs', message);
    }
    await refreshEntitlements();
  }, [refreshEntitlements]);
  useFocusEffect(useCallback(() => {
    let active = true;
    load();
    const appStateSubscription = subscribeToAppResume(AppState, () => {
      if (active) refreshEntitlements();
    });
    return () => {
      active = false;
      appStateSubscription.remove();
    };
  }, [load, refreshEntitlements]));
  const shown = (list || []).filter((design) => filter === 'all' || design.appType === filter);
  const del = (design) => Alert.alert('Delete design?', `"${design.name}" will be removed from this device.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => {
      try {
        await deleteDesign(design.id);
        await load();
        showToast(`“${design.name}” deleted.`);
      } catch (error) {
        Alert.alert('Could not delete design', error.message || String(error));
      }
    } },
  ]);
  const duplicate = async (design) => {
    try {
      await duplicateDesign(design.id, { unlimited: entitlements?.plan === 'pro' });
      await load();
      showToast(`“${design.name}” duplicated.`);
    } catch (error) {
      if (error.code === 'DESIGN_LIMIT_REACHED') {
        Alert.alert('Free plan limit reached', error.message, [
          { text: 'Not now', style: 'cancel' },
          { text: 'View plans', onPress: () => navigation.navigate('Account') },
        ]);
        return;
      }
      Alert.alert('Could not duplicate design', error.message || String(error));
    }
  };
  if (!list && !listError) return <View style={{ flex: 1 }}><ActivityIndicator style={{ flex: 1 }} size="large" color={C.primary} /><BottomTabs navigation={navigation} active="MyDesigns" /></View>;
  if (listError) return <View style={{ flex: 1 }}>
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <Empty icon="alert-circle-outline" title="Designs could not be loaded" sub={listError} />
      <Primary title="Retry loading designs" icon="refresh" onPress={load} />
    </View>
    <BottomTabs navigation={navigation} active="MyDesigns" />
  </View>;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: 12 }}>
        <Seg value={filter} onChange={setFilter} options={[{ k: 'all', label: 'All' }, ...APPS.map((app) => ({ k: app.key, label: app.title.split(' ')[0] }))]} />
        <Text style={{ color: C.muted, marginTop: 8 }}>
          {entitlements?.plan === 'pro' ? `${countUniqueDesigns(list)} saved designs · Unlimited with Pro` : `${countUniqueDesigns(list)} saved designs · Free allows up to 5`}
        </Text>
      </View>
      <FlatList data={shown} keyExtractor={(design, index) => `${design.id}-${index}`} contentContainerStyle={{ padding: 12, paddingTop: 0 }}
        ListEmptyComponent={(
          <View style={{ alignItems: 'center' }}>
            <Empty
              title={list.length === 0 ? 'No saved designs yet' : 'No designs in this category'}
              sub={list.length === 0
                ? 'Choose a template, make your edits, then tap Save. Your designs stay on this device.'
                : 'Try another filter, or switch to All to see every saved design.'}
            />
            {list.length === 0 ? (
              <Primary title="Choose a template" icon="add-circle-outline" onPress={() => navigation.navigate('MiniApps')} />
            ) : (
              <Primary title="Show all designs" icon="albums-outline" onPress={() => setFilter('all')} />
            )}
          </View>
        )}
        renderItem={({ item: design }) => (
          <View style={{ backgroundColor: '#fff', borderRadius: 14, padding: 10, marginBottom: 10, borderWidth: 1, borderColor: C.border }}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Preview ${design.name}`} onPress={() => navigation.navigate('Preview', { designId: design.id })} style={{ flexDirection: 'row', flex: 1, alignItems: 'center', minHeight: 90 }}>
              <View style={{ borderRadius: 6, overflow: 'hidden', borderWidth: 1, borderColor: C.border }}><DesignView design={design} scale={Math.min(70 / design.width, 90 / design.height)} /></View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}><Ionicons name="eye-outline" size={14} color={C.primary} /><Text numberOfLines={1} style={{ fontWeight: '700', color: C.text, marginLeft: 4 }}>{design.name}</Text></View>
                <Text style={{ color: C.muted, fontSize: 12 }}>{new Date(design.updatedAt).toLocaleString()}</Text>
                <Text style={{ color: C.muted, fontSize: 11 }}>Saved on this device</Text>
              </View>
            </TouchableOpacity>
            <View style={{ flexDirection: 'row', marginTop: 8 }}>
              <Btn icon="create-outline" label="Edit" onPress={() => navigation.navigate('Editor', { designId: design.id, editorInstanceId: uid() })} />
              <Btn icon="text-outline" label="Rename" onPress={() => setRen({ id: design.id, name: design.name })} />
              <Btn icon="copy-outline" label="Duplicate" onPress={() => duplicate(design)} />
              <Btn icon="trash-outline" label="Delete" color={C.danger} onPress={() => del(design)} />
            </View>
          </View>
        )} />
      <Modal visible={!!ren} transparent animationType="fade" onRequestClose={() => setRen(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 24 }}>
          <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 16 }}>
            <Text style={{ fontWeight: '700', fontSize: 16, marginBottom: 10 }}>Rename design</Text>
            <TextInput accessibilityLabel="Design name" autoFocus value={ren?.name || ''} onChangeText={(text) => setRen({ ...ren, name: text })} style={{ minHeight: 44, borderWidth: 1, borderColor: C.border, borderRadius: 10, padding: 10 }} />
            <View style={{ flexDirection: 'row', marginTop: 14 }}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Cancel rename" onPress={() => setRen(null)} style={{ minHeight: 48, flex: 1, alignItems: 'center', justifyContent: 'center', padding: 8, flexDirection: 'row' }}><Ionicons name="close-circle-outline" size={18} color={C.text} /><Text style={{ marginLeft: 5 }}>Cancel</Text></TouchableOpacity>
              <Primary title="Save name" icon="checkmark-circle-outline" style={{ flex: 1 }} disabled={!ren?.name?.trim()} onPress={async () => { try { const name = ren.name.trim(); await renameDesign(ren.id, name); setRen(null); await load(); showToast(`Renamed to “${name}”.`); } catch (error) { Alert.alert('Could not rename design', error.message || String(error)); } }} />
            </View>
          </View>
        </View>
      </Modal>
      <BottomTabs navigation={navigation} active="MyDesigns" />
    </View>
  );
}
