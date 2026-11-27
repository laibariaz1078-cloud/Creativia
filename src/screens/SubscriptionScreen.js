import React, { useCallback, useState } from 'react';
import {
  Alert,
  AppState,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import { C, HeaderBack, Primary, RADIUS, SPACE, TYPE } from '../components/ui';
import { goBackOrNavigate } from '../navigation/backNavigation';
import {
  SUBSCRIPTION_DISPLAY_PLANS,
  SUBSCRIPTION_FEATURES,
} from '../config/subscriptionDisplayConfig';
import * as authApi from '../api/client';
const {
  getStripeCheckoutSessionId,
  waitForProEntitlement,
} = require('../utils/stripeCheckoutReturn.cjs');
const { subscribeToAppResume } = require('../utils/subscriptionRefresh.cjs');

const PLAN_DETAILS = {
  free: {
    title: 'FREE',
    subtitle: 'A great place to start',
    icon: 'leaf-outline',
    features: ['5 saved designs', '10 downloads per month', 'All templates included', 'All editing tools included', 'Basic design creation'],
  },
  monthly: {
    title: 'PRO MONTHLY',
    subtitle: 'More room for every idea',
    icon: 'sparkles-outline',
    features: ['Unlimited saved designs', 'Unlimited downloads', 'All premium capabilities', 'All templates and editing tools'],
  },
  yearly: {
    title: 'PRO YEARLY',
    subtitle: 'The best value for creators',
    icon: 'diamond-outline',
    features: ['Unlimited saved designs', 'Unlimited downloads', 'All premium capabilities', 'All templates and editing tools'],
  },
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9\s()-]{7,20}$/;

function getPlanPrice(planType, catalog) {
  return catalog?.plans?.find((plan) => plan.planType === planType)
    || { planType, ...SUBSCRIPTION_DISPLAY_PLANS[planType] };
}

function formatPrice(plan) {
  if (!plan) return 'Price unavailable';
  if (plan.planType === 'free') return 'Free';
  if (!Number.isInteger(plan.amountMinor) || !plan.currency) return 'Price unavailable';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: plan.currency })
    .format(plan.amountMinor / 100);
}

function formatInterval(interval) {
  if (interval === 'MONTH') return 'month';
  if (interval === 'YEAR') return 'year';
  return 'forever';
}

function validateField(field, value) {
  const clean = value.trim();
  if (field === 'name' && clean.length < 2) return 'Enter your full name (at least 2 characters).';
  if (field === 'email' && !EMAIL_PATTERN.test(clean)) return 'Enter a valid email address.';
  if (field === 'phone' && clean && !PHONE_PATTERN.test(clean)) return 'Enter a valid phone number or leave this optional field blank.';
  return '';
}

function PlanCard({ plan, selected, current, onPress, catalog }) {
  const details = PLAN_DETAILS[plan];
  const pricePlan = getPlanPrice(plan, catalog);
  const isPaid = plan !== 'free';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${details.title}, ${formatPrice(pricePlan)} per ${formatInterval(pricePlan?.interval)}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.planCard, selected && styles.selectedPlanCard, plan === 'yearly' && styles.yearlyCard]}
    >
      {plan === 'yearly' ? <View style={styles.bestValueBadge}><Text style={styles.bestValueText}>BEST VALUE</Text></View> : null}
      <View style={styles.planHeading}>
        <View style={[styles.planIcon, selected && styles.selectedPlanIcon]}>
          <Ionicons name={details.icon} size={20} color={selected ? C.accent : C.primary} />
        </View>
        <View style={styles.planHeadingText}>
          <View style={styles.planTitleRow}>
            <Text style={styles.planTitle}>{details.title}</Text>
            {current ? <Text style={styles.currentBadge}>CURRENT</Text> : null}
          </View>
          <Text style={styles.planSubtitle}>{details.subtitle}</Text>
        </View>
        <View style={[styles.radio, selected && styles.radioSelected]}>
          {selected ? <View style={styles.radioDot} /> : null}
        </View>
      </View>
      <View style={styles.priceRow}>
        <Text adjustsFontSizeToFit numberOfLines={1} style={styles.planPrice}>{formatPrice(pricePlan)}</Text>
        <Text style={styles.planPeriod}>{pricePlan?.interval ? `/ ${formatInterval(pricePlan.interval)}` : ''}</Text>
      </View>
      {plan === 'yearly' && Number.isInteger(pricePlan?.savingsMinor) ? (
        <Text style={styles.savings}>Save {new Intl.NumberFormat('en-US', { style: 'currency', currency: pricePlan.currency }).format(pricePlan.savingsMinor / 100)} vs monthly</Text>
      ) : null}
      <View style={styles.featureList}>
        {details.features.map((feature) => (
          <View key={feature} style={styles.planFeature}>
            <Ionicons name="checkmark-circle" size={17} color={isPaid ? C.accent : C.ok} />
            <Text style={styles.planFeatureText}>{feature}</Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

function InformationField({ label, value, onChangeText, onBlur, error, optional, required, keyboardType, autoCapitalize }) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>
        {label}
        {optional ? <Text style={styles.optionalText}> · Optional</Text> : required ? <Text style={styles.requiredText}> · Required</Text> : null}
      </Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        onBlur={onBlur}
        placeholder={label}
        placeholderTextColor={C.muted}
        keyboardType={keyboardType || 'default'}
        autoCapitalize={autoCapitalize || 'words'}
        autoCorrect={false}
        style={[styles.input, error && styles.inputError]}
      />
      {error ? <Text accessibilityRole="alert" style={styles.validationText}>{error}</Text> : null}
    </View>
  );
}

export default function SubscriptionScreen({ navigation, route }) {
  const [selectedPlan, setSelectedPlan] = useState('free');
  const [account, setAccount] = useState(null);
  const [entitlements, setEntitlements] = useState(null);
  const [planCatalog, setPlanCatalog] = useState(null);
  const [planCatalogError, setPlanCatalogError] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [accountLoading, setAccountLoading] = useState(true);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [accountError, setAccountError] = useState('');
  const [info, setInfo] = useState({ name: '', email: '', phone: '' });
  const [touched, setTouched] = useState({});
  const returnPlan = ['monthly', 'yearly'].includes(route.params?.selectedPlan)
    ? route.params.selectedPlan
    : null;

  useFocusEffect(useCallback(() => {
    let active = true;
    const appStateSubscription = subscribeToAppResume(AppState, async () => {
      try {
        if (!(await authApi.hasAccessToken())) {
          if (active) {
            setSignedIn(false);
            setEntitlements(null);
          }
          return;
        }
        const result = await authApi.refreshSubscription();
        if (active) {
          setSignedIn(true);
          setEntitlements(result?.entitlements || null);
          setAccountError('');
        }
      } catch (error) {
        if (active) {
          setAccountError(`Could not refresh subscription after returning to the app: ${error.message || 'try again shortly.'}`);
        }
      }
    });
    setAccountLoading(true);
    setAccountError('');
    (async () => {
      try {
        const hasToken = await authApi.hasAccessToken();
        if (!active) return;
        setSignedIn(hasToken);
        setPlanCatalogError('');
        try {
          setPlanCatalog(await authApi.getSubscriptionPlans());
        } catch (error) {
          setPlanCatalog(null);
          setPlanCatalogError(error.message || 'Could not load Subscription plan verification. Check your API connection.');
        }
        if (!active) return;
        if (!hasToken) {
          setAccount(null);
          setEntitlements(null);
          setInfo({ name: '', email: '', phone: '' });
          setSelectedPlan(returnPlan || 'free');
          return;
        }
        setAccount(null);
        setInfo({ name: '', email: '', phone: '' });
        let refreshError = null;
        let refreshedEntitlements = null;
        try {
          const result = await authApi.refreshSubscription();
          refreshedEntitlements = result?.entitlements || null;
        } catch (error) {
          refreshError = error;
        }
        const [userResult, entitlementResult] = await Promise.allSettled([
          authApi.getCurrentUser(),
          refreshedEntitlements
            ? Promise.resolve(refreshedEntitlements)
            : authApi.getSubscriptionEntitlements(),
        ]);
        if (!active) return;
        const user = userResult.status === 'fulfilled' ? userResult.value : null;
        const currentEntitlements = entitlementResult.status === 'fulfilled' ? entitlementResult.value : null;
        setAccount(user);
        setEntitlements(currentEntitlements);
        if (user) {
          setInfo({ name: user.name || '', email: user.email || '', phone: user.phone || '' });
        }
        if (returnPlan) {
          setSelectedPlan(returnPlan);
        } else if (currentEntitlements?.plan === 'pro') {
          setSelectedPlan(currentEntitlements.subscription?.planType === 'yearly' ? 'yearly' : 'monthly');
        } else if (currentEntitlements?.plan === 'free') {
          setSelectedPlan('free');
        }
        if (refreshError) {
          setAccountError(`Could not check for a completed Stripe payment: ${refreshError.message || 'try again shortly.'}`);
        } else if (userResult.status === 'rejected' || entitlementResult.status === 'rejected') {
          setAccountError('Account details or plan status could not be verified. Reconnect and try again.');
        }
      } catch (_error) {
        if (active) {
          setSignedIn(false);
          setAccountError('Sign-in status could not be checked. Try again before continuing.');
        }
      } finally {
        if (active) setAccountLoading(false);
      }
    })();
    return () => {
      active = false;
      appStateSubscription.remove();
    };
  }, [returnPlan]));

  const currentPlan = entitlements?.plan === 'pro'
    ? (entitlements.subscription?.planType === 'yearly' ? 'yearly' : 'monthly')
    : entitlements?.plan === 'free' || (!signedIn && !accountLoading && !accountError) ? 'free' : null;
  const errors = {
    name: validateField('name', info.name),
    email: validateField('email', info.email),
    phone: validateField('phone', info.phone),
  };
  const setField = (field, value) => setInfo((previous) => ({ ...previous, [field]: value }));
  const navigateToAuth = (routeName) => navigation.navigate(routeName, {
    returnTo: 'Subscription',
    selectedPlan,
  });
  const startCheckout = async () => {
    if (!signedIn) setTouched({ name: true, email: true, phone: true });
    if (!signedIn) {
      Alert.alert(
        'Sign in to continue',
        'A Pro subscription must be associated with an account. No payment will be started until you sign in.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Log In', onPress: () => navigateToAuth('Login') },
          { text: 'Create Account', onPress: () => navigateToAuth('Register') },
        ],
      );
      return;
    }
    if (!planCatalog?.recurringCheckoutEnabled) {
      Alert.alert(
        'Checkout unavailable',
        planCatalog?.checkoutDisabledReason
          || planCatalogError
          || 'Stripe Test-mode prices are not verified. No payment was started.',
      );
      return;
    }
    if (!['monthly', 'yearly'].includes(selectedPlan)) return;
    setCheckoutBusy(true);
    let checkoutUrl;
    try {
      const { url } = await authApi.createCheckoutSession(selectedPlan);
      if (typeof url !== 'string' || !/^https:\/\//i.test(url)) {
        throw new Error('The account service did not return a valid Stripe Checkout URL.');
      }
      checkoutUrl = url;
    } catch (error) {
      Alert.alert('Could not start checkout', error.message || String(error));
      setCheckoutBusy(false);
      return;
    }

    let browserResult;
    try {
      browserResult = await WebBrowser.openAuthSessionAsync(checkoutUrl, 'customstudio://subscription-return');
    } catch (error) {
      const safeDiagnostic = (value) => (
        typeof value === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(value) ? value : undefined
      );
      console.warn('[subscription] Checkout browser launch failed', {
        platform: Platform.OS,
        resultType: 'error',
        errorName: safeDiagnostic(error?.name),
        errorCode: safeDiagnostic(error?.code),
      });
      Alert.alert(
        'Could not open Checkout',
        'The browser could not be opened. Check that a browser is installed and try again.',
      );
      setCheckoutBusy(false);
      return;
    }

    const nativeLaunchFailed = browserResult.type === 'locked'
      || (Platform.OS === 'android' && browserResult.type === 'cancel')
      || !['success', 'opened', 'cancel', 'dismiss'].includes(browserResult.type);
    const userCancelled = browserResult.type === 'cancel' || browserResult.type === 'dismiss';
    const browserOutcome = nativeLaunchFailed
      ? 'launch_failed'
      : browserResult.type === 'success'
        ? 'redirect_received'
        : userCancelled
          ? 'user_cancelled'
          : 'opened';
    console.info('[subscription] Checkout browser result', {
      platform: Platform.OS,
      resultType: browserResult.type,
      outcome: browserOutcome,
    });
    if (nativeLaunchFailed) {
      Alert.alert(
        'Could not open Checkout',
        'The browser could not be opened. Check that a browser is installed and try again.',
      );
      setCheckoutBusy(false);
      return;
    }
    if (userCancelled) {
      setCheckoutBusy(false);
      return;
    }

    try {
      let latestEntitlements = null;
      let paymentVerified = false;
      const sessionId = browserResult.type === 'success'
        ? getStripeCheckoutSessionId(browserResult.url)
        : null;
      if (browserResult.type === 'success' && browserResult.url) {
        if (sessionId) {
          console.info('[subscription] Sending authenticated Checkout verification', { sessionIdPresent: true });
          const result = await authApi.completeCheckoutSession(sessionId);
          latestEntitlements = result.entitlements || null;
          paymentVerified = result.paymentVerified === true;
          console.info('[subscription] Checkout return verification completed', {
            paymentVerified,
          });
        } else {
          console.warn('[subscription] Checkout return did not include a valid Test-mode session ID');
        }
      }
      latestEntitlements = latestEntitlements || await authApi.getSubscriptionEntitlements();
      if (paymentVerified && latestEntitlements?.plan !== 'pro') {
        latestEntitlements = await waitForProEntitlement(
          latestEntitlements,
          () => authApi.getSubscriptionEntitlements(),
        );
      }
      setEntitlements(latestEntitlements);
      if (browserResult.type === 'success' && latestEntitlements?.plan !== 'pro') {
        Alert.alert(
          'Payment status pending',
          'Checkout returned, but Stripe has not confirmed an active subscription for this account yet. Check that the payment completed, then refresh your plan shortly.',
        );
      }
    } catch (error) {
      console.warn('[subscription] Checkout return verification failed', {
        code: error.code || 'REQUEST_FAILED',
        status: Number.isInteger(error.status) ? error.status : 0,
      });
      Alert.alert(
        'Could not refresh subscription',
        `The backend could not verify the subscription yet. ${error.message || 'Refresh your plan shortly.'}`,
      );
    } finally {
      setCheckoutBusy(false);
    }
  };
  const continueFree = () => {
    setSelectedPlan('free');
    Alert.alert(
      'Free plan selected',
      'Your existing plan and subscription are unchanged. No purchase or account update was made.',
      [{ text: 'OK' }],
    );
  };
  const fieldProps = (field) => ({
    value: info[field],
    onChangeText: (value) => setField(field, value),
    error: touched[field] ? errors[field] : '',
  });

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <HeaderBack onPress={() => goBackOrNavigate(navigation, 'Home')} />
          <Text accessibilityRole="header" style={styles.headerTitle}>Choose Your Plan</Text>
          <View style={styles.headerSpacer} />
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          <View style={styles.hero}>
            <View style={styles.heroCopy}>
              <Text style={styles.subtitle}>Create more. Save more. Do more.</Text>
              <Text style={styles.heroNote}>Pick the plan that fits your creative flow.</Text>
            </View>
            <View accessible accessibilityLabel="Premium plan illustration" style={styles.heroArt}>
              <View style={styles.artHalo} />
              <Ionicons name="sparkles" size={33} color="#FFFFFF" />
              <View style={styles.artStar}><Ionicons name="star" size={13} color={C.accent} /></View>
              <View style={styles.artDot} />
            </View>
          </View>

          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Plans made for you</Text>
            <Text style={styles.sectionHint}>Select one to see your plan summary</Text>
          </View>
          {['free', 'monthly', 'yearly'].map((plan) => (
            <PlanCard
              key={plan}
              plan={plan}
              selected={selectedPlan === plan}
              current={currentPlan === plan}
              catalog={planCatalog}
              onPress={() => setSelectedPlan(plan)}
            />
          ))}
          {planCatalogError ? (
            <Text accessibilityRole="alert" style={styles.accountError}>
              {planCatalogError}
            </Text>
          ) : null}

          <View style={styles.summaryCard}>
            <View style={styles.summaryIcon}><Ionicons name="receipt-outline" size={19} color={C.accent} /></View>
            <View style={styles.summaryCopy}>
              <Text style={styles.summaryLabel}>YOUR SELECTION</Text>
              <Text style={styles.summaryTitle}>{PLAN_DETAILS[selectedPlan].title}</Text>
              <Text style={styles.summaryPrice}>
                {formatPrice(getPlanPrice(selectedPlan, planCatalog))}
                {getPlanPrice(selectedPlan, planCatalog)?.interval ? ` / ${formatInterval(getPlanPrice(selectedPlan, planCatalog).interval)}` : ''}
              </Text>
            </View>
            {currentPlan === selectedPlan ? <Text style={styles.summaryCurrent}>CURRENT</Text> : null}
          </View>

          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Your Information</Text>
            <Text style={styles.sectionHint}>Changes stay on this screen and are not saved or sent.</Text>
          </View>
          <View style={styles.informationCard}>
            {accountLoading ? (
              <Text style={styles.infoMessage}>Checking account status…</Text>
            ) : signedIn ? (
              <>
                <View style={styles.signedInBanner}>
                  <Ionicons name="shield-checkmark-outline" size={19} color={C.ok} />
                  <Text style={styles.signedInText}>{account ? `Signed in as ${account.email}` : 'A sign-in is present; account details are not currently available.'}</Text>
                </View>
                <Text style={styles.infoMessage}>You can review or edit these fields here. Changes stay on this screen and are not saved to your account.</Text>
              </>
            ) : accountError ? (
              <View style={styles.guestBanner}>
                <Ionicons name="alert-circle-outline" size={20} color={C.accent} />
                <Text style={styles.guestText}>Sign-in status could not be verified. You can still explore plans; log in or create an account before any Pro purchase.</Text>
              </View>
            ) : (
              <View style={styles.guestBanner}>
                <Ionicons name="information-circle-outline" size={20} color={C.accent} />
                <Text style={styles.guestText}>You can explore plans as a guest. You’ll need to log in or create an account before a Pro purchase can be completed and securely associated with you.</Text>
              </View>
            )}
            {accountError ? <Text accessibilityRole="alert" style={styles.accountError}>{accountError}</Text> : null}
            <InformationField label="Full Name" required {...fieldProps('name')} onBlur={() => setTouched((old) => ({ ...old, name: true }))} />
            <InformationField label="Email Address" required keyboardType="email-address" autoCapitalize="none" {...fieldProps('email')} onBlur={() => setTouched((old) => ({ ...old, email: true }))} />
            <InformationField label="Phone Number" optional keyboardType="phone-pad" autoCapitalize="none" {...fieldProps('phone')} onBlur={() => setTouched((old) => ({ ...old, phone: true }))} />
            {!signedIn ? (
              <View style={styles.authActions}>
                <Pressable accessibilityRole="button" onPress={() => navigateToAuth('Login')} style={styles.loginLink}>
                  <Text style={styles.loginText}>Already have an account? <Text style={styles.linkEmphasis}>Log In</Text></Text>
                </Pressable>
                <Primary title="Create Account" icon="person-add-outline" style={styles.registerButton} onPress={() => navigateToAuth('Register')} />
              </View>
            ) : null}
          </View>

          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Compare plans</Text>
            <Text style={styles.sectionHint}>Every plan includes the tools to get started</Text>
          </View>
          <View style={styles.comparisonCard}>
            <View style={[styles.comparisonRow, styles.comparisonHeader]}>
              <Text style={[styles.comparisonCell, styles.featureColumn, styles.comparisonHeadingText]}>FEATURE</Text>
              <Text style={[styles.comparisonCell, styles.comparisonHeadingText]}>FREE</Text>
              <Text style={[styles.comparisonCell, styles.proColumn, styles.comparisonHeadingText]}>PRO</Text>
            </View>
            {SUBSCRIPTION_FEATURES.map((feature) => (
              <View key={feature.key} style={styles.comparisonRow}>
                <Text style={[styles.comparisonCell, styles.featureColumn]}>{feature.label}</Text>
                <View style={styles.comparisonCell}><Text style={styles.comparisonValue}>{feature.free}</Text></View>
                <View style={[styles.comparisonCell, styles.proColumn]}>
                  <Ionicons name="checkmark-circle" size={15} color={C.accent} />
                  <Text style={[styles.comparisonValue, styles.proValue]}>{feature.pro}</Text>
                </View>
              </View>
            ))}
          </View>

          {/* <View style={styles.paymentsNote}>
            <Ionicons name="time-outline" size={19} color={C.primary} />
            <Text style={styles.paymentsText}>Checkout uses Stripe test mode. Pro access changes only after the backend verifies the subscription.</Text>
          </View> */}
          <Primary title="Continue with Free" icon="arrow-forward" style={styles.freeCta} onPress={continueFree} />
          <Primary
            title={checkoutBusy ? 'Opening Stripe Checkout' : 'Continue to Pro'}
            icon="sparkles"
            style={styles.proCta}
            loading={checkoutBusy}
            disabled={checkoutBusy || accountLoading}
            onPress={startCheckout}
          />
          <Text style={styles.footerNote}>Your designs stay stored locally on this device.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: C.bg },
  header: { minHeight: 54, flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACE.sm, borderBottomWidth: 1, borderBottomColor: C.border, backgroundColor: C.bg },
  headerTitle: { flex: 1, color: C.text, fontSize: TYPE.bodyEmphasis, fontWeight: '800', textAlign: 'center' },
  headerSpacer: { width: 52, marginRight: 8 },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: SPACE.md, paddingTop: SPACE.md, paddingBottom: SPACE.xl },
  hero: { minHeight: 130, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.primary, borderRadius: RADIUS.xl, padding: SPACE.lg, marginBottom: SPACE.lg, overflow: 'hidden' },
  heroCopy: { flex: 1, paddingRight: SPACE.sm },
  subtitle: { color: '#FFFFFF', fontSize: TYPE.section, fontWeight: '800', lineHeight: 27 },
  heroNote: { color: '#D9DEEA', fontSize: TYPE.body, marginTop: 7, lineHeight: 20 },
  heroArt: { width: 76, height: 76, borderRadius: 38, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  artHalo: { position: 'absolute', width: 62, height: 62, borderRadius: 31, borderWidth: 1, borderColor: 'rgba(255,255,255,0.38)' },
  artStar: { position: 'absolute', top: 4, right: -2, width: 25, height: 25, borderRadius: 13, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  artDot: { position: 'absolute', left: 1, bottom: 8, width: 9, height: 9, borderRadius: 5, backgroundColor: '#D7D6FF' },
  sectionHeading: { marginTop: SPACE.sm, marginBottom: SPACE.sm },
  sectionTitle: { color: C.text, fontSize: TYPE.section, fontWeight: '800' },
  sectionHint: { color: C.muted, fontSize: TYPE.caption, marginTop: 3, lineHeight: 18 },
  planCard: { backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1.5, borderColor: C.border, padding: SPACE.md, marginBottom: SPACE.sm, overflow: 'visible' },
  selectedPlanCard: { borderColor: C.accent, backgroundColor: '#FBFBFF', shadowColor: C.accent, shadowOpacity: 0.12, shadowRadius: 9, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  yearlyCard: { marginTop: 7 },
  bestValueBadge: { position: 'absolute', top: -11, right: 14, zIndex: 1, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.pill, backgroundColor: C.accent },
  bestValueText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  planHeading: { flexDirection: 'row', alignItems: 'center' },
  planIcon: { width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: '#F0F1F7', alignItems: 'center', justifyContent: 'center', marginRight: SPACE.sm },
  selectedPlanIcon: { backgroundColor: '#E8E7FA' },
  planHeadingText: { flex: 1 },
  planTitleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  planTitle: { color: C.primary, fontSize: TYPE.body, fontWeight: '800', letterSpacing: 0.5 },
  currentBadge: { color: C.ok, backgroundColor: '#EAF5EF', fontSize: 9, fontWeight: '800', overflow: 'hidden', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3, marginLeft: 7 },
  planSubtitle: { color: C.muted, fontSize: TYPE.caption, marginTop: 3 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: C.border, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  radioSelected: { borderColor: C.accent },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: C.accent },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: SPACE.sm },
  planPrice: { flexShrink: 1, color: C.text, fontSize: 27, fontWeight: '800', letterSpacing: -0.5 },
  planPeriod: { color: C.muted, fontSize: TYPE.body, marginLeft: 5 },
  savings: { alignSelf: 'flex-start', color: C.ok, fontSize: TYPE.caption, fontWeight: '700', marginTop: 2, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 7, backgroundColor: '#EAF5EF' },
  featureList: { marginTop: SPACE.sm, paddingTop: SPACE.sm, borderTopWidth: 1, borderTopColor: C.border },
  planFeature: { minHeight: 28, flexDirection: 'row', alignItems: 'center' },
  planFeatureText: { color: C.text, fontSize: TYPE.body, marginLeft: 8, flexShrink: 1 },
  summaryCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F0EFFB', borderRadius: RADIUS.md, padding: SPACE.md, marginTop: SPACE.xs, marginBottom: SPACE.lg },
  summaryIcon: { width: 38, height: 38, borderRadius: RADIUS.md, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginRight: SPACE.sm },
  summaryCopy: { flex: 1 },
  summaryLabel: { color: C.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  summaryTitle: { color: C.text, fontSize: TYPE.bodyEmphasis, fontWeight: '800', marginTop: 2 },
  summaryPrice: { color: C.primary, fontSize: TYPE.caption, fontWeight: '600', marginTop: 2 },
  summaryCurrent: { color: C.ok, fontSize: 10, fontWeight: '800', marginLeft: 6 },
  informationCard: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: SPACE.md, marginBottom: SPACE.md },
  infoMessage: { color: C.muted, fontSize: TYPE.caption, lineHeight: 18, marginBottom: SPACE.sm },
  signedInBanner: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EAF5EF', borderRadius: RADIUS.md, padding: SPACE.sm },
  signedInText: { flex: 1, color: C.text, fontSize: TYPE.caption, fontWeight: '600', marginLeft: 7 },
  guestBanner: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: '#F0EFFB', borderRadius: RADIUS.md, padding: SPACE.sm },
  guestText: { flex: 1, color: C.text, fontSize: TYPE.caption, lineHeight: 18, marginLeft: 7 },
  accountError: { color: C.danger, fontSize: TYPE.caption, lineHeight: 18, marginTop: SPACE.sm },
  fieldGroup: { marginTop: SPACE.sm },
  fieldLabel: { color: C.text, fontSize: TYPE.caption, fontWeight: '700', marginBottom: 5 },
  optionalText: { color: C.muted, fontWeight: '400' },
  requiredText: { color: C.accent, fontWeight: '600' },
  input: { minHeight: 50, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border, paddingHorizontal: SPACE.sm, paddingVertical: 10, backgroundColor: C.card, color: C.text, fontSize: TYPE.body },
  inputError: { borderColor: C.danger },
  validationText: { color: C.danger, fontSize: TYPE.caption, marginTop: 4, lineHeight: 17 },
  authActions: { marginTop: SPACE.md },
  loginLink: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  loginText: { color: C.muted, fontSize: TYPE.body, textAlign: 'center' },
  linkEmphasis: { color: C.accent, fontWeight: '800' },
  registerButton: { backgroundColor: C.accent, minHeight: 52 },
  comparisonCard: { backgroundColor: C.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.border, overflow: 'hidden', marginBottom: SPACE.md },
  comparisonRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: C.border, paddingHorizontal: SPACE.sm },
  comparisonHeader: { minHeight: 42, borderTopWidth: 0, backgroundColor: '#F8F8FB' },
  comparisonCell: { flex: 0.85, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', color: C.muted, fontSize: TYPE.caption, textAlign: 'center', paddingHorizontal: 2 },
  featureColumn: { flex: 1.5, justifyContent: 'flex-start', textAlign: 'left', color: C.text },
  proColumn: { flex: 1, justifyContent: 'center' },
  comparisonHeadingText: { color: C.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  comparisonValue: { color: C.text, fontSize: TYPE.caption, textAlign: 'center', marginLeft: 3 },
  proValue: { color: C.accent, fontWeight: '700' },
  paymentsNote: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EEEFF5', borderRadius: RADIUS.md, padding: SPACE.sm, marginTop: SPACE.xs, marginBottom: SPACE.sm },
  paymentsText: { flex: 1, color: C.primary, fontSize: TYPE.caption, lineHeight: 18, marginLeft: 8 },
  freeCta: { minHeight: 52, backgroundColor: C.primary, marginTop: SPACE.xs },
  proCta: { minHeight: 54, backgroundColor: C.accent, marginTop: SPACE.sm },
  footerNote: { color: C.muted, fontSize: TYPE.caption, textAlign: 'center', marginTop: SPACE.md },
});
