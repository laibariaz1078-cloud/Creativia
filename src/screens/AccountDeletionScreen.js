import React, { useState } from 'react';
import { Alert, Modal, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { C, Primary, RADIUS, SPACE, TYPE } from '../components/ui';
import * as authApi from '../api/client';

export default function AccountDeletionScreen({ navigation }) {
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [passwordPromptVisible, setPasswordPromptVisible] = useState(false);

  const deleteAccount = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await authApi.deleteAccount(password);
    } catch (error) {
      Alert.alert('Could not delete account', error.message || 'Check your connection and sign-in, then try again.');
      return;
    } finally {
      setBusy(false);
    }

    setPasswordPromptVisible(false);
    navigation.reset({ index: 0, routes: [{ name: 'Home' }] });
    Alert.alert(
      'Account deleted',
      'Your server account data was deleted. Your designs, selected media, local profile, and exports remain on this device. Remove them separately in Settings if you want to.',
    );
  };

  const confirmDeletion = () => Alert.alert(
    'Delete your account?',
    'This permanently deletes your account and its server-side session, download-usage, and subscription records. You will be signed out. Your designs, media, local profile, and exports will remain on this device; account deletion will not clear them.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Continue', style: 'destructive', onPress: () => Alert.alert(
        'Confirm account deletion',
        'Enter your current account password to permanently delete this account.',
        [
          { text: 'Keep account', style: 'cancel' },
          { text: 'Continue', onPress: () => setPasswordPromptVisible(true) },
        ],
      ) },
    ],
  );

  return (
    <ScrollView contentContainerStyle={{ padding: SPACE.md, paddingBottom: SPACE.xl }}>
      <View style={{ backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border, padding: SPACE.md }}>
        <Text style={{ color: C.text, fontSize: TYPE.section, fontWeight: '800', marginBottom: SPACE.sm }}>What account deletion does</Text>
        <Text style={{ color: C.muted, fontSize: TYPE.body, lineHeight: 23 }}>
          Deletion removes the signed-in account and associated refresh-token, download-usage, and subscription records from the application database. It requires a valid signed-in session and your current account password.
        </Text>
        <Text style={{ color: C.text, fontSize: TYPE.body, fontWeight: '700', lineHeight: 23, marginTop: SPACE.md }}>
          Your local designs and media are not deleted.
        </Text>
        <Text style={{ color: C.muted, fontSize: TYPE.body, lineHeight: 23, marginTop: SPACE.xs }}>
          Designs, selected media, profile information, and exported files stay on this device. If you also want to remove local data, use the separate Clear all local data action in Settings after reading its warning. Do not uninstall or clear app storage if you need designs that have not been exported.
        </Text>
      </View>
      <Primary
        title={busy ? 'Deleting account' : 'Delete account'}
        icon="trash-outline"
        color={C.danger}
        loading={busy}
        disabled={busy}
        style={{ marginTop: SPACE.md }}
        onPress={confirmDeletion}
      />
      <Text accessibilityRole="text" style={{ color: C.muted, fontSize: TYPE.caption, lineHeight: 19, textAlign: 'center', marginTop: SPACE.sm }}>
        Confirm deletion with your current account password. If the request fails, your account has not been confirmed as deleted.
      </Text>
      <Modal
        visible={passwordPromptVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setPasswordPromptVisible(false);
          setPassword('');
        }}
      >
        <View style={{ flex: 1, justifyContent: 'center', padding: SPACE.md, backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <View style={{ backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border, padding: SPACE.md }}>
            <Text style={{ color: C.text, fontSize: TYPE.section, fontWeight: '800', marginBottom: SPACE.xs }}>Confirm your password</Text>
            <Text style={{ color: C.muted, fontSize: TYPE.body, lineHeight: 22, marginBottom: SPACE.sm }}>
              Re-enter your account password to authorize permanent deletion.
            </Text>
            <TextInput
              accessibilityLabel="Current account password"
              value={password}
              onChangeText={setPassword}
              placeholder="Current password"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="current-password"
              textContentType="password"
              editable={!busy}
              returnKeyType="done"
              onSubmitEditing={deleteAccount}
              style={{ minHeight: 50, borderWidth: 1, borderColor: C.border, borderRadius: 11, backgroundColor: '#fff', paddingHorizontal: 13, color: C.text }}
            />
            <Primary
              title={busy ? 'Deleting account' : 'Permanently delete account'}
              icon="trash-outline"
              color={C.danger}
              loading={busy}
              disabled={busy || password.length < 8}
              style={{ marginTop: SPACE.md }}
              onPress={deleteAccount}
            />
            <TouchableOpacity
              accessibilityRole="button"
              disabled={busy}
              onPress={() => {
                setPasswordPromptVisible(false);
                setPassword('');
              }}
              style={{ minHeight: 48, justifyContent: 'center', alignItems: 'center', marginTop: SPACE.xs }}
            >
              <Text style={{ color: C.muted, fontWeight: '700' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
