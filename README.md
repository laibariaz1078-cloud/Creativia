# CustomApp Studio (React Native + Expo)

## Run
```
npm install
npx expo install --fix     # aligns native package versions with your Expo SDK
npx expo start             # scan QR with Expo Go, or press a / i
```

The app reads its optional account and support API origin from `EXPO_PUBLIC_API_URL`. Copy `.env.example` to a root `.env` and set a URL reachable from the device. For local web development, use `https://boats-legislation-employment-whether.trycloudflare.com` and allow the Expo origin in the API server's `CLIENT_ORIGIN`; `localhost` is only accepted by the web client. Use `http://10.0.2.2:4000` for the Android emulator; for a physical device, use the development computer's LAN address. Preview and production builds require HTTPS. API configuration is bundled into each app build, so rebuild after changing EAS environment values. Restart Expo after changing the local value. Never put SMTP credentials in the mobile app environment.

Email/password registration, login, Google sign-in, password recovery, sessions, and profiles use Supabase. Configure `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or the supported `EXPO_PUBLIC_SUPABASE_ANON_KEY`), and the public `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. Google sign-in also requires a reachable `EXPO_PUBLIC_API_URL` so the backend can verify the Google ID token and record the user's current legal-consent acceptance before Supabase creates a profile. Never put a Supabase secret or service-role key in the app. The current project URL is `https://bnvpnjrddrfzcekkwenz.supabase.co`. Email confirmation is required. Keep `customstudio://auth/callback` in the Supabase Auth redirect URL allow list for signup verification and password recovery links. Google sign-in uses the Android native Google Sign-In module and Supabase `signInWithIdToken`; it returns through the native Android flow rather than the email callback. Supabase creates profiles through the Auth-user trigger, and RLS restricts profile access to the signed-in user. Apply the additive Google profile migrations before enabling first-time Google registration; do not rerun earlier migrations. Supabase automatically links matching verified email identities; the app does not merge accounts itself. Existing MongoDB users are not imported and cannot sign in through the Supabase flow. Self-service account deletion is not configured.
Native modules used (view-shot, print, sharing, file-system, image-picker) work in Expo Go. If you use a bare RN project instead, install the same packages and run `npx pod-install`.

## Structure
src/screens, src/components, src/navigation, src/templates (config objects), src/editor (state + property panel), src/storage (AsyncStorage), src/utils (export, fonts, media).

## Local-first behavior
- Designs, settings, profile details and export counts use AsyncStorage. Picked images and generated files are stored in the app's local document directory.
- Guest use and local designs continue to work without an account. The Free plan permits five saved designs on-device. Exporting and sharing use the device file system and native share sheet.
- Resume exports are PDFs sized for A4 or US Letter. Taller custom resumes are split into sequential PDF pages. Card and invitation exports are PNG or JPEG.
- There are 20 configuration-driven templates per mini-app. Resume and card layouts include alternate compositions and orientations; invitation templates cover distinct occasions.

## Accounts and plan access
- The legacy `server/` still contains unrelated MongoDB-backed auth routes. Mobile authentication, Stripe checkout, entitlement, and download operations use Supabase Auth identities and the configured Supabase Edge Functions; billing and quota state are stored in Supabase. Designs are stored only on-device and are never uploaded.
- All templates and editor tools are available on Free and Pro. Free users can save five designs on this device and complete ten downloads per UTC month; Pro users have unlimited local designs and downloads. Cloud design storage and synchronization are not supported.
- Free exports have a 10-per-UTC-month allowance. Signed-in exports require network access to reserve quota on the backend before file generation and complete an idempotent usage record only after the output file is verified. Guest usage is kept in a device-local ledger. Since the files are generated on-device, a modified client can bypass local enforcement; the server cannot independently inspect the generated file.
- Monthly and yearly subscriptions use server-configured Stripe test-mode prices and Stripe-hosted Checkout. Pro access is granted only after the server verifies Stripe webhook signatures and synchronizes the subscription. See [Supabase Stripe deployment](#supabase-stripe-edge-functions-test-mode); do not configure live Stripe keys. A success redirect does not activate Pro.
- Stripe Checkout is for test-mode development only and must not be assumed permitted for digital subscriptions in a Google Play distributed build. Review current Play Billing requirements and use Google Play Billing unless the app qualifies for and enrolls in an applicable exception or program. See [server/README.md](./server/README.md#google-play-billing-readiness) before any Play release.

## Supabase Stripe Edge Functions (test mode)

The mobile app uses `stripe-billing` and `stripe-webhook` from `supabase/functions/`; the similarly named routes in the legacy Express server are not the mobile billing path. Keep Stripe secrets out of the app and source control. Configure `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_MONTHLY_PRICE_ID`, and `STRIPE_YEARLY_PRICE_ID` in the Supabase project's private Edge Function secrets. The secret key must be test mode, and the webhook signing secret must belong to the configured test-mode endpoint. Supabase supplies the function runtime's project URL and server-only service-role key.

The new migration `supabase/migrations/20261112010000_prevent_equal_time_stripe_subscription_regression.sql` prevents same-time webhook snapshots from replacing current subscription state. It has not been applied. After reviewing the linked project and migration list, and only with explicit approval, use:

```powershell
supabase migration list --project-ref bnvpnjrddrfzcekkwenz
supabase db push --dry-run --project-ref bnvpnjrddrfzcekkwenz
supabase db push --project-ref bnvpnjrddrfzcekkwenz
supabase functions deploy stripe-billing --project-ref bnvpnjrddrfzcekkwenz
supabase functions deploy stripe-webhook --project-ref bnvpnjrddrfzcekkwenz
```

Configure the private secrets in Supabase before deploying the functions. The commands above are preparation only; no migration or remote function deployment has been run.

## Editor notes
- Drag and resize use React Native PanResponder. Rotation is adjusted with the property controls rather than a multi-touch gesture.
- Profile autofill is an explicit editor action. Review the inserted text and image and adjust their placement before saving.
