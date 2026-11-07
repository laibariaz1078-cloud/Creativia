import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system';
import { C, Primary } from '../components/ui';
import BottomTabs from '../components/BottomTabs';
import {
  clearDesigns,
  FREE_DESIGN_LIMIT,
  FREE_DOWNLOAD_LIMIT,
  getExportCount,
  getLocalDownloadUsage,
  getStorageUsage,
  listDesigns,
} from '../storage/designs';
import { countUniqueDesigns } from '../utils/designQuota.cjs';
import * as authApi from '../api/client';

function formatPrice(amountMinor, currency) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amountMinor / 100);
}

function intervalLabel(interval) {
  if (interval === 'MONTH') return 'month';
  if (interval === 'YEAR') return 'year';
  return interval.toLowerCase();
}

export default function AccountPlanScreen({ navigation }) {
  const [usage, setUsage] = useState({ designs: 0, exports: 0, bytes: 0, downloads: { completed: 0, reserved: 0, remaining: FREE_DOWNLOAD_LIMIT } });
  const [busy, setBusy] = useState(false);
  const [planCatalog, setPlanCatalog] = useState(null);
  const [planCatalogLoading, setPlanCatalogLoading] = useState(true);
  const [planCatalogFailed, setPlanCatalogFailed] = useState(false);
  const [entitlements, setEntitlements] = useState(null);
  const [signedIn, setSignedIn] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const [designs, exports, bytes, downloads] = await Promise.all([listDesigns(), getExportCount(), getStorageUsage(), getLocalDownloadUsage()]);
      setUsage({ designs: countUniqueDesigns(designs), exports, bytes, downloads });
    } catch (error) {
      Alert.alert('Could not load usage', error.message || String(error));
    }
    try {
      setSignedIn(await authApi.hasAccessToken());
    } catch (error) {
      setSignedIn(false);
      Alert.alert('Could not check account status', error.message || String(error));
    }
    setPlanCatalogLoading(true);
    setPlanCatalogFailed(false);
    try {
      setPlanCatalog(await authApi.getSubscriptionPlans());
    } catch (_error) {
      setPlanCatalog(null);
      setPlanCatalogFailed(true);
    } finally {
      setPlanCatalogLoading(false);
    }
    try {
      setEntitlements(await authApi.getSubscriptionEntitlements());
    } catch (_error) {
      setEntitlements(null);
    }
  }, []);
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));

  const clearCache = () => Alert.alert('Clear temporary cache?', 'Temporary CustomStudio App files will be removed. Saved designs and exports are kept.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Clear cache', style: 'destructive', onPress: async () => {
      try {
        const cacheDir = FileSystem.cacheDirectory + 'customapp-studio/';
        const info = await FileSystem.getInfoAsync(cacheDir);
        if (info.exists) await FileSystem.deleteAsync(cacheDir, { idempotent: true });
        Alert.alert('Cache cleared', info.exists ? 'Temporary CustomStudio App files were removed.' : 'There were no temporary CustomStudio App files to remove.');
      } catch (error) {
        Alert.alert('Could not clear cache', error.message || String(error));
      }
    } },
  ]);
  const removeDesigns = () => Alert.alert('Clear all designs?', 'This permanently deletes every saved design from this device. Your exports are not deleted.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Clear designs', style: 'destructive', onPress: async () => {
      try {
        setBusy(true);
        await clearDesigns();
        await refresh();
      } catch (error) {
        Alert.alert('Could not clear designs', error.message || String(error));
      } finally {
        setBusy(false);
      }
    } },
  ]);
  const mb = (usage.bytes / (1024 * 1024)).toFixed(2);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 24 }}>
        <Text style={{ fontSize: 24, fontWeight: '800', color: C.text }}>Upgrade to Pro</Text>
        <Primary title="Choose your plan" icon="sparkles-outline" style={{ marginTop: 12 }} onPress={() => navigation.navigate('Subscription')} />
        <View style={{ flexDirection: 'row', marginTop: 14 }}>
          <View style={{ flex: 1, padding: 14, backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: C.primary, marginRight: 7 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: C.text }}>Free</Text>
            <Text style={{ color: C.muted, marginTop: 8 }}>Up to {FREE_DESIGN_LIMIT} saved designs</Text>
            <Text style={{ color: C.muted, marginTop: 4 }}>All templates and editor tools</Text>
            <Text style={{ color: C.muted, marginTop: 4 }}>{FREE_DOWNLOAD_LIMIT} successful downloads per UTC month</Text>
            <Text style={{ color: C.muted, marginTop: 4 }}>Local PDF and image exports</Text>
            <Text style={{ color: C.primary, fontWeight: '700', marginTop: 10 }}>
              {entitlements?.plan === 'pro' ? 'Available' : entitlements?.plan === 'free' ? 'Current plan' : signedIn ? 'Account status unavailable' : 'Current plan'}
            </Text>
          </View>
          <View style={{ flex: 1, padding: 14, backgroundColor: '#F1F1FE', borderRadius: 14, borderWidth: 1, borderColor: '#D8D8F5', marginLeft: 7 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: C.text }}>Pro {entitlements?.plan === 'pro' ? '· Active' : ''}</Text>
            <Text style={{ color: C.muted, marginTop: 8 }}>Unlimited saved designs and downloads</Text>
            <Text style={{ color: C.muted, marginTop: 4 }}>All templates and editor tools</Text>
            <Text style={{ color: C.muted, marginTop: 8 }}>Planned subscription pricing</Text>
            {planCatalog?.plans?.map((plan) => (
              <View key={plan.planType} style={{ marginTop: 10 }}>
                <Text style={{ color: C.text, fontWeight: '700' }}>
                  {formatPrice(plan.amountMinor, plan.currency)} / {intervalLabel(plan.interval)}
                </Text>
                {plan.savingsMinor ? (
                  <Text style={{ color: C.muted, fontSize: 12 }}>
                    Save {formatPrice(plan.savingsMinor, plan.currency)} vs. monthly
                  </Text>
                ) : null}
              </View>
            ))}
            {planCatalogLoading ? <Text style={{ color: C.muted, marginTop: 8 }}>Loading plan prices...</Text> : null}
            {planCatalogFailed ? <Text style={{ color: C.muted, marginTop: 8 }}>Could not load plan prices. Google Play purchases remain unavailable.</Text> : null}
          </View>
        </View>
        <View accessibilityRole="summary" style={{ backgroundColor: '#FFF8E7', borderRadius: 12, padding: 12, marginTop: 16 }}>
          <Text style={{ color: C.text, fontWeight: '700' }}>Google Play purchases are not available yet</Text>
          <Text style={{ color: C.muted, marginTop: 4 }}>
            {planCatalog?.checkoutDisabledReason || 'Google Play products and purchase verification are not configured. No payment or Pro access is enabled.'}
          </Text>
        </View>
        <Text style={{ color: C.muted, marginTop: 14 }}>
          {entitlements?.plan === 'pro'
            ? `Active ${entitlements.subscription.planType} subscription on this account. Status: ${entitlements.subscription.status}.`
            : signedIn && !entitlements
              ? 'Could not verify account plan. Reconnect and refresh; plan prices do not grant Pro.'
              : 'No active subscription is connected to this account. Pro access is not activated by viewing plan prices.'}
        </Text>
        <Text style={{ color: C.muted, marginTop: 5 }}>All templates and editor tools are included on Free and Pro. Pro adds unlimited saved designs and downloads.</Text>
        <Text style={{ color: C.muted, marginTop: 5 }}>Displayed USD amounts are planned price targets. Google Play must be configured before purchases or localized store pricing are available.</Text>
        <Text style={{ fontSize: 18, fontWeight: '800', color: C.text, marginTop: 24, marginBottom: 10 }}>Local usage</Text>
        {[['Saved designs', entitlements?.plan === 'pro' ? `${usage.designs} (unlimited)` : `${usage.designs} / ${FREE_DESIGN_LIMIT}`], ['Exports completed', String(usage.exports)], ['Storage used', `${mb} MB`]].map(([label, value]) => (
          <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderColor: C.border }}>
            <Text style={{ color: C.text }}>{label}</Text><Text style={{ color: C.muted, fontWeight: '700' }}>{value}</Text>
          </View>
        ))}
        <Text style={{ color: C.muted, marginTop: 5 }}>
          Monthly downloads: {entitlements?.usage.downloadTrackingEnabled
            ? entitlements.plan === 'pro'
              ? `${entitlements.usage.downloadsThisUtcMonth} used; unlimited (UTC)`
              : `${entitlements.usage.downloadsThisUtcMonth}${entitlements.usage.downloadsPending ? ` (+${entitlements.usage.downloadsPending} pending)` : ''} / ${FREE_DOWNLOAD_LIMIT} used; ${entitlements.usage.downloadsRemainingThisUtcMonth} remaining (UTC)`
            : signedIn
              ? 'Account usage is unavailable. Reconnect and retry before exporting.'
              : `${usage.downloads.completed}${usage.downloads.reserved ? ` (+${usage.downloads.reserved} pending)` : ''} / ${FREE_DOWNLOAD_LIMIT} used; ${usage.downloads.remaining} remaining on this device (UTC)`}
        </Text>
        <Text style={{ color: C.muted, marginTop: 5 }}>Designs are saved only on this device. Sign in to keep your subscription and download allowance synchronized with your account.</Text>
        <Text style={{ color: C.muted, marginTop: 5 }}>Free includes all templates and editor tools, five saved designs, and ten downloads per UTC calendar month.</Text>
        <Text style={{ color: C.muted, marginTop: 5 }}>Pro includes unlimited saved designs and downloads. Exports are created on this device; signed-in usage is reserved and recorded by the server, while guest usage is stored locally.</Text>
        <Primary title={busy ? 'Clearing designs' : 'Clear all designs'} icon="trash-outline" color={C.danger} style={{ marginTop: 20 }} onPress={removeDesigns} loading={busy} />
        <Primary title="Clear cache" icon="trash-outline" color={C.danger} style={{ marginTop: 10 }} onPress={clearCache} />
        <Text style={{ color: C.muted, fontSize: 12, marginTop: 16 }}>Plans are displayed from the backend catalog. Existing local designs and free features remain available.</Text>
      </ScrollView>
      <BottomTabs navigation={navigation} active="Profile" />
    </View>
  );
}
