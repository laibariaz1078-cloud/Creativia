import React, { useCallback, useRef, useState } from 'react';
import { View, Text, ScrollView, Alert, useWindowDimensions, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { C, Primary } from '../components/ui';
import { DesignView } from '../components/DesignView';
import {
  finishLocalDownload,
  getDesign,
  getPendingDownloadConfirmations,
  getSettings,
  removePendingDownloadConfirmation,
} from '../storage/designs';
import { exportDesign, shareFile } from '../utils/exporter';
import { uid } from '../templates';
import * as authApi from '../api/client';
import { goBackOrNavigate } from '../navigation/backNavigation';

export default function SavedDesignPreviewScreen({ route, navigation }) {
  const { width, height } = useWindowDimensions();
  const [design, setDesign] = useState(null);
  const [settings, setSettings] = useState(null);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);
  const [pendingConfirmation, setPendingConfirmation] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const ref = useRef(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    setDesign(null);
    setFile(null);
    setPendingConfirmation(null);
    setLoadError(null);
    Promise.all([getDesign(route.params.designId), getSettings()])
      .then(([saved, prefs]) => {
        if (!active) return;
        if (!saved) setLoadError('This design is no longer saved on this device.');
        else setDesign(saved);
        setSettings(prefs);
        authApi.hasAccessToken().then(async (hasToken) => {
          if (!active) return;
          const userId = hasToken ? (await authApi.getCurrentUser()).id : 'guest';
          const pending = await getPendingDownloadConfirmations(userId);
          if (active && pending.length) {
            setPendingConfirmation({ ...pending[0], account: hasToken });
            setFile(pending[0].file || null);
          }
        }).catch((error) => {
          if (active) Alert.alert('Download status unavailable', error.message || 'Pending export usage could not be checked.');
        });
      })
      .catch((error) => { if (active) setLoadError(error.message || String(error)); });
    return () => { active = false; };
  }, [route.params.designId]));
  if (loadError) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}><Ionicons name="alert-circle-outline" size={44} color={C.danger} /><Text style={{ color: C.text, marginTop: 8, textAlign: 'center' }}>{loadError}</Text><Primary title="Back to designs" icon="arrow-back" style={{ marginTop: 14 }} onPress={() => goBackOrNavigate(navigation, 'MyDesigns')} /></View>;
  if (!design || !settings) return <ActivityIndicator style={{ marginTop: 40 }} size="large" color={C.primary} />;
  const scale = Math.min((width - 32) / design.width, (height * 0.6) / design.height);
  const isResume = design.appType === 'resume';
  const confirmPendingDownload = async (pending) => {
    if (pending.account) {
      await authApi.completeDownload(pending.requestId);
    } else {
      await finishLocalDownload(pending.requestId, true);
    }
    await removePendingDownloadConfirmation(pending.userId, pending.requestId);
    setPendingConfirmation(null);
  };
  const run = async (share) => {
    try {
      setBusy(true);
      if (pendingConfirmation) {
        try {
          await confirmPendingDownload(pendingConfirmation);
        } catch (error) {
          if (['DOWNLOAD_RESERVATION_EXPIRED', 'DOWNLOAD_RESERVATION_NOT_FOUND', 'DOWNLOAD_RESERVATION_FINISHED'].includes(error.code)) {
            await removePendingDownloadConfirmation(pendingConfirmation.userId, pendingConfirmation.requestId);
            setPendingConfirmation(null);
            setFile(null);
            Alert.alert('Export reservation expired', 'This file was not counted. Export again to start a new reservation and record usage.');
            return;
          }
          throw error;
        }
        const confirmedFile = file || pendingConfirmation.file;
        if (!confirmedFile) {
          Alert.alert('Usage confirmed', 'The download was recorded, but its file is no longer available. Export again to create a new file.');
          return;
        }
        if (share) await shareFile(confirmedFile);
        else Alert.alert('Usage confirmed', `The ${confirmedFile.ext.toUpperCase()} export usage has been confirmed.`);
        return;
      }
      const output = file || await exportDesign(ref, design, settings);
      setFile(output);
      if (output.usageWarning) Alert.alert('Usage warning', output.usageWarning);
      if (share) await shareFile(output);
      else Alert.alert('Exported', `Saved ${output.ext.toUpperCase()} file to:\n${output.uri}`, [{ text: 'OK' }, { text: 'Share', onPress: () => shareFile(output).catch((e) => Alert.alert('Share failed', String(e.message || e))) }]);
    } catch (error) {
      if (error.code === 'DOWNLOAD_CONFIRMATION_PENDING') {
        setFile(error.file);
        setPendingConfirmation(error.pending);
      }
      if (error.code === 'DOWNLOAD_LIMIT_REACHED') {
        Alert.alert('Monthly download limit reached', error.message || 'The Free plan allows 10 successful downloads each UTC month.', [
          { text: 'Not now', style: 'cancel' },
          { text: 'View plans', onPress: () => navigation.navigate('Account') },
        ]);
      } else {
        Alert.alert('Export could not be completed', String(error.message || error));
      }
      if (file?.usageWarning) Alert.alert('Usage warning', file.usageWarning);
    } finally { setBusy(false); }
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 16, alignItems: 'center' }}>
      <Text style={{ fontSize: 18, fontWeight: '800', color: C.text, alignSelf: 'flex-start', marginBottom: 10 }}>{design.name}</Text>
      <View style={{ elevation: 4, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8 }}><DesignView ref={ref} design={design} scale={scale} /></View>
      <Text style={{ color: C.muted, marginTop: 10, fontSize: 12 }}>{isResume ? `PDF • ${settings.pageSize === 'letter' ? 'US Letter' : 'A4'} (change in Settings)` : `${settings.imageFormat.toUpperCase()} image (change in Settings)`}</Text>
      <Text style={{ color: C.muted, marginTop: 6, fontSize: 12 }}>Updated {new Date(design.updatedAt).toLocaleString()}</Text>
      <View style={{ width: '100%', marginTop: 14 }}>
        <Primary title={isResume ? 'Export PDF' : 'Export Image'} icon="download" loading={busy} onPress={() => run(false)} />
        <Primary title="Share" icon="share-social" style={{ marginTop: 10, backgroundColor: C.ok }} disabled={busy} onPress={() => run(true)} />
        <Primary title="Edit design" icon="create" style={{ marginTop: 10, backgroundColor: '#374151' }} disabled={busy} onPress={() => navigation.navigate('Editor', { designId: design.id, editorInstanceId: uid() })} />
      </View>
      {file ? <View accessibilityLabel="Export file location" style={{ width: '100%', marginTop: 16, padding: 12, borderRadius: 10, backgroundColor: '#EAF7EF', flexDirection: 'row', alignItems: 'flex-start' }}>
        <Ionicons name="checkmark-circle" size={19} color={C.ok} style={{ marginRight: 8, marginTop: 1 }} />
        <View style={{ flex: 1 }}><Text style={{ color: C.ok, fontWeight: '700' }}>Export ready · {file.ext.toUpperCase()}</Text><Text selectable style={{ color: C.text, fontSize: 11, marginTop: 4 }}>{file.uri}</Text></View>
      </View> : null}
      {pendingConfirmation ? <View style={{ width: '100%', marginTop: 12 }}>
        <Text accessibilityRole="alert" style={{ color: C.danger }}>The file exists, but monthly usage is not confirmed yet.</Text>
        <Primary title="Retry usage confirmation" icon="refresh" style={{ marginTop: 8 }} disabled={busy} onPress={() => run(false)} />
      </View> : null}
    </ScrollView>
  );
}
