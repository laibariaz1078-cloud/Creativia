import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Image, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { C, Label, Primary } from '../components/ui';
import BottomTabs from '../components/BottomTabs';
import InfoLinks, { PROFILE_ACCOUNT_LINKS, PROFILE_HELP_LINKS } from '../components/InfoLinks';
import { clearProfile, DEFAULT_PROFILE, getProfile, listDesigns, saveProfile } from '../storage/designs';
import { pickImage } from '../utils/media';
import * as FileSystem from 'expo-file-system';
import * as authApi from '../api/client';
import { useToast } from '../components/Toast';
const { isProfilePhotoReferenced, mergeProfile } = require('../utils/profileData');

function validateProfile(profile, authenticated) {
  if (authenticated && profile.name.trim().length < 2) return 'Enter your full name (at least 2 characters).';
  if (profile.name.trim().length > 80) return 'Full name must not exceed 80 characters.';
  if (authenticated && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim())) return 'Enter a valid account email.';
  if (profile.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email.trim())) return 'Enter a valid email address.';
  if (profile.phone.trim().length > 40) return 'Phone must not exceed 40 characters.';
  if (profile.jobTitle.trim().length > 80) return 'Job title must not exceed 80 characters.';
  return '';
}

const FIELDS = [
  { key: 'name', label: 'Full name', icon: 'person-outline', placeholder: 'Your name' },
  { key: 'email', label: 'Email', icon: 'mail-outline', placeholder: 'you@example.com', keyboardType: 'email-address' },
  { key: 'phone', label: 'Phone', icon: 'call-outline', placeholder: '+1 555 000 0000', keyboardType: 'phone-pad' },
  { key: 'jobTitle', label: 'Job title', icon: 'briefcase-outline', placeholder: 'Product designer' },
];

export default function ProfileScreen({ navigation }) {
  const showToast = useToast();
  const [profile, setProfile] = useState(DEFAULT_PROFILE);
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState(null);
  const [currentPlan, setCurrentPlan] = useState('Checking plan…');
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountError, setAccountError] = useState('');
  const [hasToken, setHasToken] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [profileBeforeEdit, setProfileBeforeEdit] = useState(DEFAULT_PROFILE);
  const [saveError, setSaveError] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  useFocusEffect(useCallback(() => {
    let active = true;
    async function loadProfile() {
      setProfileLoading(true);
      setAccountBusy(true);
      setAccountError('');
      try {
        const localProfile = await getProfile();
        if (!active) return;
        setProfile(localProfile);

        const signedIn = await authApi.hasAccessToken();
        if (!active) return;
        setHasToken(signedIn);
        if (!signedIn) {
          setAccount(null);
          setCurrentPlan('Free');
          return;
        }
        try {
          const currentUser = await authApi.getCurrentUser();
          try {
            const entitlements = await authApi.getSubscriptionEntitlements();
            if (active) {
              setCurrentPlan(entitlements?.plan === 'pro' ? 'Pro' : 'Free');
            }
          } catch (_error) {
            if (active) {
              setCurrentPlan('Could not verify plan');
            }
          }
          let accountUser = currentUser;
          let mergedProfile;
          let persistMergedProfile = true;
          if (localProfile.accountSyncPending) {
            if (localProfile.accountSyncUserId === currentUser.id) {
              try {
                accountUser = await authApi.updateCurrentUser({
                  name: localProfile.name,
                  email: localProfile.email,
                  phone: localProfile.phone,
                  jobTitle: localProfile.jobTitle,
                });
                mergedProfile = mergeProfile({
                  ...localProfile,
                  accountSyncPending: false,
                  accountSyncUserId: null,
                }, accountUser);
              } catch (error) {
                mergedProfile = mergeProfile(localProfile, currentUser);
                if (error.code === 'AUTH_REQUIRED') setHasToken(false);
                if (active) setAccountError(`Showing saved local profile. Account changes are still waiting to sync: ${error.message || String(error)}`);
              }
            } else {
              mergedProfile = mergeProfile(localProfile, currentUser);
              persistMergedProfile = false;
              if (active) setAccountError('Saved local changes were not sent because they belong to a different or unverified account.');
            }
          } else {
            mergedProfile = mergeProfile(localProfile, currentUser);
          }
          if (!active) return;
          setAccount(accountUser);
          setProfile(mergedProfile);
          if (persistMergedProfile) {
            try {
              await saveProfile(mergedProfile);
            } catch (error) {
              if (active) setAccountError(`Account loaded, but local profile could not be refreshed: ${error.message || String(error)}`);
            }
          }
        } catch (error) {
          if (active) {
            setAccount(null);
            setCurrentPlan('Could not verify plan');
            if (error.code === 'AUTH_REQUIRED') setHasToken(false);
            setAccountError(`Showing saved local details. Account could not be loaded: ${error.message || String(error)} Check your connection or sign in again; local designs remain on this device.`);
          }
        }
      } catch (error) {
        if (active) {
          setAccount(null);
          setCurrentPlan('Could not verify plan');
          setAccountError(`Could not load saved profile: ${error.message || String(error)}`);
        }
      } finally {
        if (active) {
          setAccountBusy(false);
          setProfileLoading(false);
        }
      }
    }
    loadProfile();
    return () => { active = false; };
  }, []));
  const signOut = async () => {
    try {
      const { serverError } = await authApi.logout();
      setAccount(null);
      setHasToken(false);
      setCurrentPlan('Free');
      setAccountError('');
      try {
        setProfile(await getProfile());
      } catch (error) {
        setAccountError(`Signed out, but the saved local profile could not be loaded: ${error.message || String(error)}`);
      }
      Alert.alert(
        'Signed out',
        serverError
          ? 'You are signed out on this device. The server could not confirm logout, so its refresh session may remain valid until it expires.'
          : 'You are signed out on this device. Existing local profile details and designs are unchanged. Server-side refresh revocation depends on native cookie support.',
      );
    } catch (error) {
      Alert.alert('Could not sign out', error.message || String(error));
    }
  };
  const update = (key, value) => {
    setProfile((old) => ({ ...old, [key]: value }));
    setSaveError('');
    setSaveMessage('');
  };
  const choosePhoto = async () => {
    try {
      const uri = await pickImage();
      if (uri) update('photoUri', uri);
    } catch (error) {
      Alert.alert('Photo unavailable', error.message || String(error));
    }
  };
  const save = async () => {
    if (busy) return;
    const updatedProfile = {
      ...profile,
      name: profile.name.trim(),
      email: profile.email.trim().toLowerCase(),
      phone: profile.phone.trim(),
      jobTitle: profile.jobTitle.trim(),
    };
    const validationError = validateProfile(updatedProfile, hasToken);
    if (validationError) {
      setSaveError(validationError);
      setSaveMessage('');
      return;
    }

    try {
      setBusy(true);
      setSaveError('');
      setSaveMessage('');
      const localProfile = hasToken ? {
        ...updatedProfile,
        accountSyncPending: true,
        accountSyncUserId: account?.id || null,
      } : updatedProfile;
      await saveProfile(localProfile);
      setProfile(localProfile);

      if (hasToken) {
        let updatedAccount;
        try {
          updatedAccount = await authApi.updateCurrentUser({
            name: updatedProfile.name,
            email: updatedProfile.email,
            phone: updatedProfile.phone,
            jobTitle: updatedProfile.jobTitle,
          });
        } catch (error) {
          if (error.code === 'AUTH_REQUIRED') {
            setHasToken(false);
            setAccount(null);
          }
          const accountIdentity = account || {};
          const localWithAccountIdentity = mergeProfile(localProfile, {
            ...accountIdentity,
            name: accountIdentity.name || updatedProfile.name,
            email: accountIdentity.email || updatedProfile.email,
            phone: '',
            jobTitle: '',
          });
          setProfile(localWithAccountIdentity);
          let cacheWarning = '';
          try {
            await saveProfile(localWithAccountIdentity);
          } catch (cacheError) {
            cacheWarning = ` Local profile cache could not be updated: ${cacheError.message || String(cacheError)}`;
          }
          setEditing(false);
          setSaveError(`Saved on this device, but account sync failed: ${error.message || String(error)}${cacheWarning}`);
          return;
        }

        const mergedProfile = mergeProfile({
          ...updatedProfile,
          accountSyncPending: false,
          accountSyncUserId: null,
        }, updatedAccount);
        setProfile(mergedProfile);
        setAccount(updatedAccount);
        setEditing(false);
        try {
          await saveProfile(mergedProfile);
          setSaveMessage('Profile saved on this device and synced to your account.');
          showToast('Profile saved and synced.');
        } catch (error) {
          setSaveError(`Account updated, but local profile could not be refreshed: ${error.message || String(error)}`);
        }
        return;
      }

      setEditing(false);
      setSaveMessage('Profile saved on this device. Your designs remain available offline.');
      showToast('Profile saved on this device.');
    } catch (error) {
      setSaveError(`Could not save profile on this device: ${error.message || String(error)}`);
    } finally {
      setBusy(false);
    }
  };
  const remove = () => Alert.alert('Delete local profile?', 'Your saved profile details and photo will be removed from this device.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete profile', style: 'destructive', onPress: async () => {
      try {
        const photoUri = profile.photoUri;
        const photoIsUsed = isProfilePhotoReferenced(photoUri, await listDesigns());
        await clearProfile();
        setProfile(DEFAULT_PROFILE);
        showToast('Local profile deleted.');
        if (photoUri && !photoIsUsed) {
          try {
            const info = await FileSystem.getInfoAsync(photoUri);
            if (info.exists) await FileSystem.deleteAsync(photoUri, { idempotent: true });
          } catch (error) {
            Alert.alert('Profile deleted, photo cleanup failed', error.message || String(error));
          }
        }
      } catch (error) {
        Alert.alert('Could not delete profile', error.message || String(error));
      }
    } },
  ]);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingBottom: 24 }}>
      <Text style={{ color: C.muted, marginBottom: 18 }}>Your local profile is used for Autofill. When signed in, your name and contact details also sync to your account.</Text>
        <View style={{ padding: 15, marginBottom: 8, borderRadius: 14, borderWidth: 1, borderColor: C.border, backgroundColor: '#fff' }}>
          <Text style={{ color: C.text, fontSize: 16, fontWeight: '700' }}>CustomStudio App account</Text>
          {accountBusy ? (
            <Text accessibilityRole="text" style={{ color: C.muted, marginTop: 7 }}>Checking sign-in status…</Text>
          ) : account ? (
            <>
              <Text style={{ color: C.text, marginTop: 7 }}>{account.name}</Text>
              <Text style={{ color: C.muted, marginTop: 2 }}>{account.email}</Text>
              <Primary title="Sign out" icon="log-out-outline" style={{ marginTop: 12, backgroundColor: '#374151' }} onPress={signOut} />
            </>
          ) : (
            <>
              <Text style={{ color: C.muted, marginTop: 7 }}>
                {accountError ? `Account status unavailable: ${accountError}` : hasToken ? 'Your saved sign-in could not be verified.' : 'Sign in is optional. Guest designs remain available on this device.'}
              </Text>
              <Primary title="Sign in" icon="log-in-outline" style={{ marginTop: 12 }} onPress={() => navigation.navigate('Login')} />
              <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate('Register')} style={{ minHeight: 46, justifyContent: 'center', alignItems: 'center' }}>
                <Text style={{ color: C.primary, fontWeight: '700' }}>Create an account</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
        {account && account.passwordLoginEnabled !== false && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Change account password"
            onPress={() => navigation.navigate('ChangePassword')}
            style={styles.designsShortcut}
          >
            <View style={styles.shortcutIcon}><Ionicons name="lock-closed-outline" size={20} color={C.primary} /></View>
            <View style={styles.shortcutCopy}>
              <Text style={styles.shortcutTitle}>Change password</Text>
              <Text style={styles.shortcutSubtitle}>Update your account sign-in password</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.muted} />
          </TouchableOpacity>
        )}
        {Platform.OS === 'android' && account && !account.googleLinked && account.passwordLoginEnabled !== false && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Link Google sign-in"
            onPress={() => navigation.navigate('LinkGoogleAccount')}
            style={styles.designsShortcut}
          >
            <View style={styles.shortcutIcon}><Ionicons name="logo-google" size={18} color={C.primary} /></View>
            <View style={styles.shortcutCopy}>
              <Text style={styles.shortcutTitle}>Link Google sign-in</Text>
              <Text style={styles.shortcutSubtitle}>Confirm your password to link this account</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.muted} />
          </TouchableOpacity>
        )}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Choose profile photo" onPress={choosePhoto} style={{ alignSelf: 'center', minWidth: 100, minHeight: 100, alignItems: 'center', justifyContent: 'center', marginBottom: 12 ,marginTop: 12}}>
          {profile.photoUri ? <Image source={{ uri: profile.photoUri }} style={{ width: 86, height: 86, borderRadius: 43 }} /> : <View style={{ width: 86, height: 86, borderRadius: 43, backgroundColor: '#E8E9FB', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="camera-outline" size={30} color={C.primary} /></View>}
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 5 }}><Ionicons name="camera-outline" size={13} color={C.primary} /><Text style={{ color: C.primary, fontSize: 12, fontWeight: '700', marginLeft: 3 }}>Change poto</Text></View>
        </TouchableOpacity>
        {profileLoading ? (
          <View accessibilityRole="progressbar" style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={C.primary} />
            <Text style={{ color: C.muted, marginLeft: 9 }}>Loading profile…</Text>
          </View>
        ) : (
          <>
            <Primary
              title={editing ? 'Cancel editing' : 'Edit profile'}
              icon={editing ? 'close-outline' : 'create-outline'}
              disabled={busy}
              style={{ marginBottom: 8, backgroundColor: editing ? '#6B7080' : C.primary }}
              onPress={() => {
                if (editing) {
                  setProfile(profileBeforeEdit);
                  setEditing(false);
                } else {
                  setProfileBeforeEdit(profile);
                  setEditing(true);
                }
                setSaveError('');
                setSaveMessage('');
              }}
            />
            {!!accountError && <Text accessibilityRole="alert" style={{ color: C.danger, marginBottom: 8 }}>{accountError}</Text>}
        {FIELDS.map((field) => (
          <View key={field.key}>
            <Label>{field.label}</Label>
            <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, borderWidth: 1, borderColor: C.border, borderRadius: 11, paddingHorizontal: 12, backgroundColor: '#fff' }}>
              <Ionicons name={field.icon} size={18} color={C.muted} />
              <TextInput accessibilityLabel={field.label} value={profile[field.key] || ''} editable={editing && !busy} onChangeText={(value) => update(field.key, value)} placeholder={field.placeholder} keyboardType={field.keyboardType || 'default'} autoCapitalize={field.key === 'email' ? 'none' : 'words'} autoCorrect={field.key !== 'email'} style={{ flex: 1, padding: 10, color: editing ? C.text : C.muted }} />
            </View>
          </View>
        ))}
            {!!saveError && <Text accessibilityRole="alert" style={{ color: C.danger, marginTop: 12 }}>{saveError}</Text>}
            {!!saveMessage && <Text accessibilityRole="text" style={{ color: C.ok, marginTop: 12 }}>{saveMessage}</Text>}
            {editing && <Primary title={busy ? 'Saving profile' : 'Save profile'} icon="checkmark-circle-outline" loading={busy} style={{ marginTop: 16 }} onPress={save} />}
          </>
        )}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`Current plan: ${currentPlan}`}
          onPress={() => navigation.navigate('Account')}
          style={styles.planCard}
        >
          <View style={styles.shortcutIcon}><Ionicons name="ribbon-outline" size={20} color={C.accent} /></View>
          <View style={styles.shortcutCopy}>
            <Text style={styles.shortcutTitle}>Current plan</Text>
            <Text style={styles.shortcutSubtitle}>{currentPlan}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.muted} />
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Pro Details, View your subscription information"
          onPress={() => navigation.navigate('ProDetails')}
          style={styles.designsShortcut}
        >
          <View style={styles.shortcutIcon}><Ionicons name="card-outline" size={20} color={C.primary} /></View>
          <View style={styles.shortcutCopy}>
            <Text style={styles.shortcutTitle}>Pro Details</Text>
            <Text style={styles.shortcutSubtitle}>View your subscription information</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.muted} />
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="My Designs"
          onPress={() => navigation.navigate('MyDesigns')}
          style={styles.designsShortcut}
        >
          <View style={styles.shortcutIcon}><Ionicons name="albums-outline" size={20} color={C.primary} /></View>
          <View style={styles.shortcutCopy}>
            <Text style={styles.shortcutTitle}>My Designs</Text>
            <Text style={styles.shortcutSubtitle}>Browse and manage your saved work</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.muted} />
        </TouchableOpacity>
        <InfoLinks navigation={navigation} title="Help & Support" links={PROFILE_HELP_LINKS} />
        <InfoLinks navigation={navigation} title="Account & Privacy" links={PROFILE_ACCOUNT_LINKS} />
        <Primary title="Delete local profile" icon="trash-outline" color={C.danger} style={{ marginTop: 10 }} onPress={remove} />
      </ScrollView>
      <BottomTabs navigation={navigation} active="Profile" />
    </View>
  );
}

const styles = {
  planCard: { minHeight: 72, flexDirection: 'row', alignItems: 'center', backgroundColor: '#F7F6FF', borderRadius: 14, borderWidth: 1, borderColor: '#DCDCF5', paddingHorizontal: 12, marginTop: 14 },
  designsShortcut: { minHeight: 68, flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: C.border, paddingHorizontal: 12, marginTop: 10 },
  shortcutIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: '#F0EFFB', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  shortcutCopy: { flex: 1 },
  shortcutTitle: { color: C.text, fontSize: 14, fontWeight: '700' },
  shortcutSubtitle: { color: C.muted, fontSize: 12, marginTop: 3 },
};
