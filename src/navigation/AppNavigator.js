import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { C, HeaderBack } from '../components/ui';
import { goBackOrNavigate } from './backNavigation';
import Splash from '../screens/SplashScreen';
import Home from '../screens/HomeScreen';
import MiniApps from '../screens/MiniAppSelectionScreen';
import Gallery from '../screens/TemplateGalleryScreen';
import Editor from '../screens/DesignEditorScreen';
import MyDesigns from '../screens/MyDesignsScreen';
import Preview from '../screens/SavedDesignPreviewScreen';
import Settings from '../screens/SettingsScreen';
import Profile from '../screens/ProfileScreen';
import Account from '../screens/AccountPlanScreen';
import AuthScreen from '../screens/AuthScreen';
import Subscription from '../screens/SubscriptionScreen';
import ProDetails from '../screens/ProDetailsScreen';
import HowToUse from '../screens/HowToUseScreen';
import FAQ from '../screens/FAQScreen';
import About from '../screens/AboutScreen';
import ContactUs from '../screens/ContactUsScreen';
import LegalDocument from '../screens/LegalDocumentScreen';
import AccountDeletion from '../screens/AccountDeletionScreen';
import ForgotPassword from '../screens/ForgotPasswordScreen';
import VerifyEmailOTP from '../screens/VerifyEmailOTPScreen';
import ResetPassword from '../screens/ResetPasswordScreen';
import ChangePassword from '../screens/ChangePasswordScreen';
import LinkGoogleAccount from '../screens/LinkGoogleAccountScreen';

const Stack = createNativeStackNavigator();
export default function AppNavigator() {
  return (
    <Stack.Navigator initialRouteName="Splash" screenOptions={({ navigation }) => ({ headerTintColor: C.text, headerStyle: { backgroundColor: C.bg }, headerShadowVisible: false, contentStyle: { backgroundColor: C.bg }, headerLeft: ({ canGoBack }) => canGoBack ? <HeaderBack onPress={() => goBackOrNavigate(navigation)} /> : null })}>
      <Stack.Screen name="Splash" component={Splash} options={{ headerShown: false }} />
      <Stack.Screen name="PrivacyAcknowledgement" component={LegalDocument} options={{ title: 'Privacy Policy', gestureEnabled: false, headerLeft: () => null }} />
      <Stack.Screen name="Home" component={Home} options={{ headerShown: false }} />
      <Stack.Screen name="MiniApps" component={MiniApps} options={{ title: 'Choose a Mini-App' }} />
      <Stack.Screen name="Gallery" component={Gallery} options={({ route }) => ({ title: route.params?.title || 'Templates' })} />
      <Stack.Screen
        name="Editor"
        component={Editor}
        getId={({ params }) => params?.editorInstanceId || params?.designId || params?.templateId}
        options={{ title: 'Editor' }}
      />
      <Stack.Screen name="MyDesigns" component={MyDesigns} options={{ title: 'My Designs' }} />
      <Stack.Screen name="Preview" component={Preview} options={{ title: 'Preview' }} />
      <Stack.Screen name="Profile" component={Profile} options={{ title: 'Profile' }} />
      <Stack.Screen name="Login" component={AuthScreen} options={{ title: 'Sign in' }} />
      <Stack.Screen name="Register" component={AuthScreen} options={{ title: 'Create account' }} />
      <Stack.Screen name="ForgotPassword" component={ForgotPassword} options={{ title: 'Forgot password' }} />
      <Stack.Screen name="VerifyEmailOTP" component={VerifyEmailOTP} options={{ title: 'Verify email' }} />
      <Stack.Screen name="ResetPassword" component={ResetPassword} options={{ title: 'Reset password' }} />
      <Stack.Screen name="ChangePassword" component={ChangePassword} options={{ title: 'Change password' }} />
      <Stack.Screen name="LinkGoogleAccount" component={LinkGoogleAccount} options={{ title: 'Link Google sign-in' }} />
      <Stack.Screen name="Account" component={Account} options={{ title: 'Account & Plan' }} />
      <Stack.Screen name="ProDetails" component={ProDetails} options={{ title: 'Pro Details' }} />
      <Stack.Screen name="Subscription" component={Subscription} options={{ headerShown: false }} />
      <Stack.Screen name="Settings" component={Settings} options={{ title: 'Settings' }} />
      <Stack.Screen name="HowToUse" component={HowToUse} options={{ title: 'How to Use' }} />
      <Stack.Screen name="FAQ" component={FAQ} options={{ title: 'Frequently Asked Questions' }} />
      <Stack.Screen name="About" component={About} options={{ title: 'About Custom App Studio' }} />
      <Stack.Screen name="ContactUs" component={ContactUs} options={{ title: 'Contact Us' }} />
      <Stack.Screen name="PrivacyPolicy" component={LegalDocument} options={{ title: 'Privacy Policy' }} />
      <Stack.Screen name="TermsConditions" component={LegalDocument} options={{ title: 'Terms & Conditions' }} />
      <Stack.Screen name="AccountDeletion" component={AccountDeletion} options={{ title: 'Account Deletion' }} />
    </Stack.Navigator>
  );
}
