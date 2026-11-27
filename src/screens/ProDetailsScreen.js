import React, { useCallback, useState } from 'react';
import { ActivityIndicator, AppState, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { C, Primary, RADIUS, SPACE, TYPE } from '../components/ui';
import BottomTabs from '../components/BottomTabs';
import * as authApi from '../api/client';
import { subscribeToAppResume } from '../utils/subscriptionRefresh.cjs';

function formatDate(value) {
  if (!value) return 'Unavailable';
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
    : 'Unavailable';
}

function formatStatus(status) {
  if (typeof status !== 'string' || !status) return 'Unavailable';
  return status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatPrice(plan, interval) {
  if (!Number.isInteger(plan?.amountMinor) || typeof plan.currency !== 'string') return 'Unavailable';
  try {
    const amount = new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: plan.currency,
    }).format(plan.amountMinor / 100);
    const period = interval === 'year' ? 'year' : interval === 'month' ? 'month' : null;
    return period ? `${amount}/${period}` : amount;
  } catch (_error) {
    return 'Unavailable';
  }
}

function formatCurrentPeriod(subscription) {
  const start = formatDate(subscription?.currentPeriodStart);
  const end = formatDate(subscription?.currentPeriodEnd);
  return start !== 'Unavailable' && end !== 'Unavailable'
    ? `${start} to ${end}`
    : 'Unavailable';
}

function getRenewalStatus(subscription) {
  if (!subscription) return 'Not applicable';
  if (subscription.cancelAtPeriodEnd) return 'Cancellation scheduled';
  if (subscription.status === 'canceled') return 'Not renewing';
  if (subscription.status === 'active') return 'Renews manually';
  return 'Unavailable';
}

function DetailRow({ label, value }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text accessibilityRole="text" style={styles.detailValue}>{value}</Text>
    </View>
  );
}

export default function ProDetailsScreen({ navigation }) {
  const [entitlements, setEntitlements] = useState(null);
  const [signedIn, setSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDetails = useCallback(async (isActive = () => true) => {
    setLoading(true);
    setError('');
    try {
      const authenticated = await authApi.hasAccessToken();
      if (!isActive()) return;
      setSignedIn(authenticated);
      if (!authenticated) {
        setEntitlements(null);
        setError('Please log in again to view your subscription details.');
        return;
      }
      const currentEntitlements = await authApi.getSubscriptionEntitlements();
      if (isActive()) setEntitlements(currentEntitlements);
    } catch (loadError) {
      if (isActive()) {
        setEntitlements(null);
        setError(loadError.message || 'Subscription information could not be loaded.');
      }
    } finally {
      if (isActive()) setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    let active = true;
    loadDetails(() => active);
    const appStateSubscription = subscribeToAppResume(AppState, () => {
      if (active) loadDetails(() => active);
    });
    return () => {
      active = false;
      appStateSubscription.remove();
    };
  }, [loadDetails]));

  const subscription = entitlements?.subscription || null;
  const isPro = entitlements?.plan === 'pro';
  const unavailable = loading || Boolean(error);
  const currentPlan = loading
    ? 'Loading…'
    : error
      ? 'Unavailable'
      : isPro
        ? 'Pro'
        : 'Free';
  const subscriptionType = isPro
    ? subscription?.planType === 'monthly'
      ? 'Monthly'
      : subscription?.planType === 'yearly'
        ? 'Yearly'
        : 'Unavailable'
    : 'Not subscribed';
  const periodEnd = formatDate(subscription?.currentPeriodEnd);
  const endDateLabel = subscription?.cancelAtPeriodEnd || subscription?.status === 'canceled'
    ? 'Expiry date'
    : 'Next renewal date';
  const cancellation = !subscription
    ? 'Not applicable'
    : subscription.cancelAtPeriodEnd
      ? `Cancellation scheduled${periodEnd !== 'Unavailable' ? ` for ${periodEnd}` : ''}`
      : subscription.status === 'canceled'
        ? 'Subscription canceled'
        : subscription.status === 'active'
          ? 'No cancellation scheduled'
          : 'Unavailable';
  const serverPlan = entitlements?.currentPlan;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.intro}>
          <View style={styles.introIcon}>
            <Ionicons name="card-outline" size={23} color={C.accent} />
          </View>
          <Text style={styles.title}>Pro Details</Text>
          <Text style={styles.subtitle}>Your subscription information from your account</Text>
        </View>

        {error ? (
          <View accessibilityRole="alert" style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
            <Primary title="Retry" icon="refresh-outline" style={styles.retryButton} onPress={loadDetails} />
          </View>
        ) : null}

        <View style={styles.detailsCard}>
          {loading ? (
            <View accessibilityRole="progressbar" style={styles.loadingRow}>
              <ActivityIndicator color={C.primary} />
              <Text style={styles.loadingText}>Loading subscription details...</Text>
            </View>
          ) : null}
          <DetailRow label="Current plan" value={currentPlan} />
          <DetailRow label="Subscription type" value={unavailable ? 'Unavailable' : subscriptionType} />
          <DetailRow label="Subscription status" value={unavailable
            ? 'Unavailable'
            : subscription
              ? formatStatus(subscription.status)
              : signedIn
                ? 'No active subscription'
                : 'Free plan'} />
          <DetailRow label="Subscription start date" value={unavailable
            ? 'Unavailable'
            : subscription
              ? formatDate(subscription.startedAt)
              : 'Not applicable'} />
          <DetailRow label="Current billing period" value={unavailable
            ? 'Unavailable'
            : subscription
              ? formatCurrentPeriod(subscription)
              : 'Not applicable'} />
          <DetailRow label={endDateLabel} value={unavailable
            ? 'Unavailable'
            : subscription
              ? periodEnd
              : 'Not applicable'} />
          <DetailRow label="Renewal status" value={unavailable
            ? 'Unavailable'
            : getRenewalStatus(subscription)} />
          {/* <DetailRow label="Price" value={unavailable
            ? 'Unavailable'
            : isPro
              ? formatPrice(serverPlan, subscription?.billingInterval)
              : 'Not applicable'} /> */}
          {subscription?.provider === 'stripe' ? (
            <DetailRow label="Cancellation" value={unavailable ? 'Unavailable' : cancellation} />
          ) : null}
        </View>

        {!error && !loading && !isPro ? (
          <View style={styles.actionCard}>
            <Text style={styles.actionTitle}>You’re on the Free plan</Text>
            <Text style={styles.actionText}>Upgrade to Pro for unlimited saved designs and downloads.</Text>
            <Primary title="Upgrade to Pro" icon="sparkles-outline" style={styles.actionButton} onPress={() => navigation.navigate('Subscription', { selectedPlan: 'monthly' })} />
          </View>
        ) : null}

        {!error && !loading && isPro && subscription?.provider === 'stripe' ? (
          <Primary title="Manage subscription" icon="settings-outline" style={styles.manageButton} onPress={() => navigation.navigate('Account')} />
        ) : null}
      </ScrollView>
      <BottomTabs navigation={navigation} active="Profile" />
    </View>
  );
}

const styles = {
  screen: { flex: 1, backgroundColor: C.bg },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: SPACE.md, paddingBottom: SPACE.xl },
  intro: { alignItems: 'center', paddingVertical: SPACE.lg },
  introIcon: { width: 52, height: 52, borderRadius: RADIUS.md, backgroundColor: '#F0EFFB', alignItems: 'center', justifyContent: 'center', marginBottom: SPACE.sm },
  title: { color: C.text, fontSize: TYPE.section, fontWeight: '800' },
  subtitle: { color: C.muted, fontSize: TYPE.body, marginTop: SPACE.xs, textAlign: 'center' },
  detailsCard: { backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border, paddingHorizontal: SPACE.md },
  loadingRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  loadingText: { color: C.muted, fontSize: TYPE.body, marginLeft: SPACE.sm },
  detailRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: C.border, paddingVertical: SPACE.sm },
  detailLabel: { flex: 1, color: C.muted, fontSize: TYPE.body, paddingRight: SPACE.sm },
  detailValue: { flex: 1, color: C.text, fontSize: TYPE.body, fontWeight: '600', textAlign: 'right' },
  errorCard: { backgroundColor: '#FFF5F5', borderRadius: RADIUS.md, borderWidth: 1, borderColor: '#F2D1D1', padding: SPACE.md, marginBottom: SPACE.md },
  errorText: { color: C.danger, fontSize: TYPE.body, lineHeight: 20 },
  retryButton: { marginTop: SPACE.sm },
  actionCard: { backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border, padding: SPACE.md, marginTop: SPACE.md },
  actionTitle: { color: C.text, fontSize: TYPE.bodyEmphasis, fontWeight: '700' },
  actionText: { color: C.muted, fontSize: TYPE.body, lineHeight: 20, marginTop: SPACE.xs },
  actionButton: { marginTop: SPACE.md },
  manageButton: { marginTop: SPACE.md },
};
