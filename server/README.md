# CustomApp Studio API

This directory contains the legacy Express API for support requests and older MongoDB-backed routes. The current mobile billing and download flows use Supabase Edge Functions; mobile authentication and profiles use Supabase directly. The Express Stripe integration documented below is retained for legacy maintenance and is not the mobile billing path. Guest use and local designs remain available.

## Requirements

- Node.js 22 or newer
- Supabase project `bnvpnjrddrfzcekkwenz`
- A MongoDB Atlas cluster only if the legacy MongoDB-backed endpoints are needed

## Windows PowerShell setup

From the project root, do not overwrite an existing `server/.env`:

```powershell
Set-Location D:\CustomAppStudio\CustomAppStudio\server
npm install
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

The Supabase-backed subscription and quota operations require:

- `SUPABASE_URL=https://bnvpnjrddrfzcekkwenz.supabase.co`
- `SUPABASE_PUBLISHABLE_KEY` (or `SUPABASE_ANON_KEY`) for verifying user sessions through Supabase Auth
- `SUPABASE_SERVICE_ROLE_KEY` for server-only PostgreSQL operations

The service-role key must remain only in the private backend environment. Never put it in Expo configuration, source code, logs, or chat. The backend checks that `SUPABASE_URL` matches the confirmed project and fails closed if it does not.

The `supabase/migrations/20261109010000_billing_and_downloads.sql` migration is already applied to the confirmed Supabase project; do not rerun it or apply another migration for this integration. It adds Stripe customer mappings, Stripe subscription state, download reservation history, RLS read-only policies, and server-only atomic RPC operations. It does not import or alter MongoDB data. For a separate new Supabase project, review and apply the migration through that environment's normal controlled process; repository tests do not apply SQL.

The subscription API validates each bearer token against Supabase Auth's `/auth/v1/user` endpoint; it does not decode or trust an unverified JWT. Stripe and quota records are keyed by the verified Supabase UUID and are stored in Supabase PostgreSQL. MongoDB remains only for legacy backend routes and is not required for these new subscription endpoints once their Supabase schema and backend configuration are ready.

## Gemini AI Design Assistant

The authenticated `POST /api/ai/generate` endpoint uses Google Gemini for text and design suggestions. Configure the private backend variables:

- `GEMINI_API_KEY`: Google AI Studio server-side API key. Never place this value in Expo, `EXPO_PUBLIC_*` variables, app configuration, source code, or logs.
- `GEMINI_MODEL`: provider model name supported by the Gemini API key. `gemini-3.5-flash` was verified with `generateContent` for this integration.

The route verifies the Supabase bearer token, validates the module/task payload, limits prompts and selected text, and applies a per-user free-tier usage limit. Gemini quota, authentication, model, invalid-request, timeout, unavailable-service, malformed-response, and network failures are returned as distinct JSON errors. Backend logs include sanitized provider diagnostics but never API keys or prompt content. Redeploy or restart the backend after changing these settings.

In `.env`, replace the example `MONGODB_URI` with your own Atlas connection string. In Atlas, create a database user, configure Network Access to allow the IP address you are testing from, then open **Connect → Drivers** and copy the connection string. Replace its username, password, cluster host, and database placeholders. URL-encode any special characters in the database user's password. Do not use your Atlas website login password, and do not commit `.env`.

Generate and set a private access-token signing secret in PowerShell without printing it:

```powershell
$accessSecret = node -p "require('node:crypto').randomBytes(48).toString('base64url')"
$envText = Get-Content .env -Raw
$envText = $envText -replace '(?m)^JWT_ACCESS_SECRET=.*$', "JWT_ACCESS_SECRET=$accessSecret"
$utf8NoBom = New-Object System.Text.UTF8Encoding $false
[System.IO.File]::WriteAllText((Join-Path $PWD '.env'), $envText, $utf8NoBom)
Remove-Variable accessSecret, envText, utf8NoBom
```

`JWT_ACCESS_SECRET` (or the compatibility alias `JWT_SECRET`) must be at least 32 characters. Keep `.env` private and use a different random secret in each environment. The refresh token is an opaque random value; only its SHA-256 hash is stored in MongoDB, so no refresh signing secret is required.

`CLIENT_ORIGIN` accepts one or more exact browser origins separated by commas, for example `http://localhost:8081`. Native app requests and command-line requests generally do not send a browser `Origin` header; browser requests are allowed only for configured origins.

## Stripe test-mode subscriptions

These instructions describe the legacy Express Stripe integration only. The current mobile app uses the Supabase `stripe-billing` and `stripe-webhook` Edge Functions; deployment preparation for those functions is documented in the root [README](../README.md#supabase-stripe-edge-functions-test-mode).

The app offers Monthly Pro and Yearly Pro through Stripe-hosted Checkout. The backend accepts only an `sk_test_` secret key, active USD recurring test prices, and non-live Stripe events. Never add Stripe secrets to the Expo app, `EXPO_PUBLIC_*` variables, source control, or client requests. The server reports which variable names are missing; it never needs secret values in chat or logs.

In the Stripe Dashboard with **test mode enabled**, create an active recurring USD Price of **$10.00/month** and one of **$99.00/year**, in the same Stripe account as the test secret key. Add their `price_...` IDs to the private backend environment as `STRIPE_MONTHLY_PRICE_ID` and `STRIPE_YEARLY_PRICE_ID`. Set `STRIPE_SECRET_KEY` to a test secret key. The server checks that each Price ID resolves to an active Test-mode Price with the expected amount, currency, and interval before enabling Checkout. The app can show the configured plan amounts when Stripe is unavailable, but Checkout remains disabled until those checks pass. Copy the four variable names from `server/.env.example` into the existing private `server/.env` without replacing that file; fill values only in the private file or deployment secret manager.

For local webhook forwarding, install and authenticate Stripe CLI using Stripe's official instructions, then run:

```powershell
stripe listen --events checkout.session.completed,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,invoice.paid,invoice.payment_failed --forward-to https://boats-legislation-employment-whether.trycloudflare.com/api/stripe/webhook
```

Set `STRIPE_WEBHOOK_SECRET` to the signing secret printed by the currently running CLI listener in the private backend environment, then restart the API so it loads that value. A restarted listener can issue a different secret. In Stripe Dashboard, configure the endpoint `/api/stripe/webhook` (the legacy `/api/subscriptions/webhook` path is also accepted) and subscribe to `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, and `invoice.payment_failed`. Use a separate test-mode webhook signing secret for each endpoint/environment. Do not copy secret values into tickets, source files, mobile configuration, or this documentation. Unsigned requests are rejected.

The mobile app opens the hosted Checkout page in the system browser and returns a test-mode Checkout Session ID to the authenticated API. The API retrieves that session and checks its owner, paid status, and mapped customer, but this return check does not write subscription state. Only a verified raw-body webhook can update subscriptions: the handler retrieves the canonical Stripe subscription, validates its Test-mode Price and customer-to-Supabase-user mapping, then calls the idempotent database RPC. The app briefly polls backend entitlements after a paid return and refreshes them on app resume; both read the database and never grant Pro from client-provided payment data. `GET /api/subscriptions/me` returns backend-authoritative entitlements. Checkout and subscription-management routes require the authenticated user's access token. The optional `POST /api/subscriptions/portal` route requires Customer Portal to be enabled/configured in the Stripe Dashboard; without it, Checkout still works and the API reports that management is unavailable.

The entitlement policy grants Pro only for an unexpired `active` subscription, or a Stripe `canceled` subscription whose paid period has not ended. `past_due`, `unpaid`, `incomplete`, `trialing`, and expired states use Free limits until a verified update makes the subscription eligible again.

Run the backend's automated unit/mocked webhook tests with `npm test` from `server`. They do not contact Stripe or MongoDB and are not an actual Stripe test-mode payment. For an end-to-end test, use Stripe test-mode card details from Stripe's official testing documentation and confirm the signed webhook reaches the server and the user's `/api/subscriptions/me` response changes. No real-money payment or live-mode integration has been tested.

Stripe test Checkout does not establish Google Play billing compliance. For digital subscriptions in a Google Play distributed app, use Google Play Billing unless an applicable alternative-billing program or exception is available and the app has explicitly qualified and enrolled. Verify the current Play policy and target-country rules before release; do not enable Stripe live mode or assume this test integration is suitable for Play production.

## Gmail support email

The public support form sends messages through the server; SMTP credentials are never included in the Expo app. Copy the SMTP placeholders from `.env.example` into the existing local `server/.env` without replacing that file. Set `SMTP_USER`, `SMTP_FROM`, and `SUPPORT_EMAIL` to the support mailbox already used by the app operator. The example uses Gmail on port 587 with STARTTLS.

To create the password, enable 2-Step Verification on the existing Google account and generate an App Password in that account’s Google Security settings. Paste that App Password into the local `server/.env` value after `SMTP_PASS=` (omit spaces; do not put it in source code or any `EXPO_PUBLIC_` variable). Keep `.env` private and never share or commit it. The API reports email support as unavailable until all required SMTP values are valid; no message is claimed as sent unless the SMTP send completes.

`GET /api/support/config` returns only whether support is configured and the public support address. `POST /api/support/messages` accepts a reply email and a 10–4,000 character message, and is limited to three submissions per IP per 15 minutes. A valid SMTP configuration and successful delivery are required for an HTTP 202 response.

## Start the server

For development with automatic restarts:

```powershell
npm run dev
```

For a normal start:

```powershell
npm start
```

The API listens on port `5000` by default, or on Render's `PORT` value, and binds to `0.0.0.0`. Set `PORT` in `.env` to use another port. The server still starts if `MONGODB_URI` is missing or MongoDB cannot be reached; `/health` remains a lightweight `{ "ok": true }` liveness route, while `/api/health` reports database status and returns HTTP 503 until Supabase is connected. Missing backend environment variables are listed by name in the startup log.

## Test the health endpoint

In a second PowerShell window:

```powershell
Invoke-RestMethod -Uri https://boats-legislation-employment-whether.trycloudflare.com/api/health -Method Get
```

When MongoDB is connected, the endpoint responds with HTTP 200 and JSON similar to:

```json
{
  "status": "ok",
  "service": "customstudio-app-api",
  "database": {
    "status": "connected",
    "connected": true
  },
  "timestamp": "2026-01-01T00:00:00.000Z"
}
```

When MongoDB is not connected, it responds with HTTP 503 and `"status": "degraded"`; database credentials and connection details are never included in the response.

## Authentication and profile API

The current user's public profile includes name, email, phone, and job title. `PATCH /api/users/me` accepts those permitted fields; phone is limited to 40 characters and job title to 80. Empty phone and job-title strings clear those optional values.

Authentication responses contain a public `user` object with `id`, `name`, `email`, `phone`, `jobTitle`, `googleLinked`, `passwordLoginEnabled`, `role`, and timestamps. Password hashes, Google subject IDs, and raw refresh-token values are never returned in JSON. Access tokens are returned in auth responses for authorization. Refresh tokens are sent only as an `HttpOnly`, `SameSite=Strict` cookie scoped to `/api/auth`, and are stored in MongoDB only as SHA-256 hashes.

| Method | Route | Request body / auth | Success |
|---|---|---|---|
| `POST` | `/api/auth/register` | `{ "name", "email", "password", "legalVersion" }`; legal version must match the one explicitly accepted in the app | `201`; public user, access token, and refresh cookie |
| `POST` | `/api/auth/login` | `{ "email", "password" }` | `200`; public user, access token, and refresh cookie |
| `POST` | `/api/auth/google` | Legacy MongoDB route; not used by the current Expo Supabase client |
| `POST` | `/api/auth/google/link` | Legacy MongoDB route; not used by the current Expo Supabase client |
| `POST` | `/api/auth/password-reset/request` | `{ "email" }` | `202`; generic response; requires working SMTP configuration |
| `POST` | `/api/auth/password-reset/verify` | `{ "email", "code" }` | `200`; short-lived, single-use reset authorization |
| `POST` | `/api/auth/password-reset/reset` | `{ "email", "resetAuthorization", "newPassword", "confirmPassword" }` | `200`; changes password and revokes refresh sessions |
| `POST` | `/api/auth/change-password` | Authenticated token; `{ "currentPassword", "newPassword", "confirmPassword" }` | `200`; changes password and revokes refresh sessions |
| `POST` | `/api/auth/refresh` | Refresh cookie | `200`; new access token and rotated refresh cookie |
| `POST` | `/api/auth/logout` | Refresh cookie | `204`; revokes refresh token and clears cookie |
| `GET` | `/api/users/me` | `Authorization: Bearer <accessToken>` | `200`; current user's public profile |
| `PATCH` | `/api/users/me` | Authenticated token; permitted `{ "name"?, "email"?, "phone"?, "jobTitle"? }` fields | `200`; updated public profile |
| `DELETE` | `/api/users/me` | Authenticated token; `{ "password" }` | `204`; re-authenticates with the current password and deletes the account and its refresh-token, download-usage, and subscription records in a MongoDB transaction |

Emails are trimmed and lowercased. Passwords must be at least 8 characters and at most 72 UTF-8 bytes. Registration does not accept a `role`; new accounts always get the `user` role. Authentication routes are rate-limited to 10 requests per IP per 15 minutes. Access tokens expire after 15 minutes. Refresh cookies expire after 30 days, rotate on refresh, and are revocable on logout. Logging out revokes the refresh token; any already-issued access token remains usable until its short expiration. Cookie `Secure` is enabled when `NODE_ENV=production`; production deployment must use HTTPS. CORS allows credentials only for the configured exact `CLIENT_ORIGIN` values.

Validation errors return HTTP 400 with field details. Duplicate email returns 409. Invalid credentials/tokens return 401. Authentication/profile routes return 503 when MongoDB is not connected.

Password recovery uses a cryptographically generated four-digit email code with a five-minute expiry, five verification attempts, a 60-second resend cooldown, and per-IP rate limits. Only an HMAC hash of the code and reset authorization is stored, and each can be used once. Four digits provide limited entropy; therefore the short expiry and strict attempt, resend, and request rate limits are essential. Reset/change-password operations revoke refresh-token records in a MongoDB transaction. Existing access tokens remain usable only until their 15-minute expiry.

### Google Sign-In setup

The current Expo Android client obtains a Google ID token with `@react-native-google-signin/google-signin`. Before exchanging it with Supabase Auth using `signInWithIdToken`, it sends the token and current legal version to `POST /api/auth/google/consent`. The backend verifies the token with Google and uses its service-role-only Supabase RPC to store a short-lived consent receipt bound to the verified Google subject; the Auth-user trigger consumes that receipt when creating a new Google profile. This endpoint does not create a MongoDB user or send the token to the legacy MongoDB `/api/auth/google` route. Supabase persists the resulting session using the app's encrypted SecureStore adapter. Supabase automatically links identities only when their email is verified and matches an existing account; the app does not merge accounts itself. The app requires explicit current Terms/Privacy acceptance before opening Google sign-in. Apply both `20261110010000_allow_google_auth_profiles.sql` and `20261110020000_require_verified_google_consent.sql` before enabling first-time Google registration. Google-only profiles have password login disabled until the user completes the verified password setup flow.

The consent endpoint requires the backend's `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (or `SUPABASE_ANON_KEY`), `SUPABASE_SERVICE_ROLE_KEY`, and `GOOGLE_WEB_CLIENT_ID` configuration. The Google Android app also needs a reachable `EXPO_PUBLIC_API_URL` pointing to that backend.

In Google Cloud Console, configure the OAuth consent screen and create:

1. An **Android** OAuth client for package `com.customapp.studio`. Add the SHA-1 fingerprints for every signing certificate used by the app. Register the local debug certificate for local debug builds; obtain the EAS build certificate fingerprint from EAS credentials before creating an EAS/preview OAuth client. If the app is distributed through Google Play, also register the Play App Signing SHA-1 shown in Play Console.
2. A **Web application** OAuth client. Its client ID is the `webClientId` used by the Android native sign-in library. Configure the Google provider in Supabase with the Web client ID and keep its client secret only in Supabase's provider settings. Never place the client secret in the mobile app or any `EXPO_PUBLIC_` variable.

The app config restores the earlier application ID `com.customapp.studio`. Android treats `com.customstudio.app` and `com.customapp.studio` as different apps: an APK using the restored ID cannot update an installation using the other ID, and their local data remains separate. Confirm the application ID used by any distributed APK/Play Console listing before release; do not uninstall an old installation until its local designs have been backed up or exported.

For local Android development, set the public Web client ID in the root `.env`; set the same client ID in the EAS **development**, **preview**, and **production** environments used for builds. The EAS CLI command for each environment is:

```powershell
npx eas-cli env:set development --name EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID --value "<WEB_OAUTH_CLIENT_ID>" --visibility plaintext
npx eas-cli env:set preview --name EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID --value "<WEB_OAUTH_CLIENT_ID>" --visibility plaintext
npx eas-cli env:set production --name EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID --value "<WEB_OAUTH_CLIENT_ID>" --visibility plaintext
```

`EXPO_PUBLIC_` values are bundled into the app and must never contain a client secret. Configure only the public Web client ID in the mobile/EAS environment; keep backend configuration in the backend deployment environment.

The Android implementation uses `@react-native-google-signin/google-signin` 13.2.0, compatible with Expo 50+ and therefore Expo SDK 52. This native module does not work in Expo Go; use an EAS development build or another custom development client after the OAuth client IDs and signing fingerprints are registered. No Android signing credentials are generated or replaced by this setup. EAS credential inspection requires an interactive CLI session and has not been completed in this environment.

## Connect the Expo mobile app

The mobile app reads the public API origin from `EXPO_PUBLIC_API_URL`. This value is bundled into the app and must contain only the server's reachable URL; never put MongoDB credentials, JWT secrets, or other private server values in Expo configuration.

From the project root, copy the example and edit the URL:

```powershell
Set-Location D:\CustomAppStudio\CustomAppStudio
Copy-Item .env.example .env
notepad .env
```

Set `EXPO_PUBLIC_API_URL` according to where Expo is running:

| Runtime | Example |
|---|---|
| Android emulator | `http://10.0.2.2:4000` |
| iOS simulator | `https://boats-legislation-employment-whether.trycloudflare.com` |
| Physical Android or iOS device | `http://<computer-LAN-IP>:4000` (replace the placeholder with the development computer's LAN IP) |
| Production build | Your deployed API origin using `https://` |

For a physical device, the phone and computer must be able to reach each other on the same network, the server must listen on a reachable interface, and the computer firewall must allow the API port. Do not use `localhost` for a physical phone: it refers to the phone itself. Set production values through the build environment (for example, an EAS environment variable) and restart Expo after changing local `.env`.

The app stores only the short-lived access token in Expo SecureStore. It sends `credentials: 'include'` for the backend's HttpOnly refresh cookie and falls back to sign-in if refresh fails. Native React Native cookie persistence is runtime-dependent and has not been verified on every target device; do not treat successful login as proof that refresh cookies will persist. Verify login, app restart, refresh after the 15-minute access-token expiry, and logout on each target runtime. If the cookie is not persisted, the app will require another sign-in rather than storing the refresh token insecurely.

If target-runtime testing shows that native cookie persistence is consistently unavailable, a compatible alternative is a native-specific refresh response that returns the opaque refresh token over TLS and stores it only in SecureStore, while the backend continues to store only its hash, rotate it, and revoke it on logout. That requires an explicit backend/API contract change and device testing; this implementation does not enable that flow.

### Test the API

Run the local automated checks (they deliberately do not connect to or write to MongoDB):

```powershell
npm test
```

With the server running, test malformed registration data:

```powershell
$body = @{ name = 'A'; email = 'not-an-email'; password = 'short' } | ConvertTo-Json
try {
  Invoke-RestMethod -Uri https://boats-legislation-employment-whether.trycloudflare.com/api/auth/register -Method Post -ContentType 'application/json' -Body $body
} catch {
  $_.Exception.Response.StatusCode
}
```

To exercise the MongoDB-dependent auth flows manually, first configure a real test database and enter a test account that you control. The commands below prompt for identity/password input and keep access/refresh tokens in PowerShell variables rather than printing them:

```powershell
$name = Read-Host 'Name for test account'
$email = Read-Host 'Email for test account'
$password = Read-Host 'Password (at least 8 characters)'
$registerBody = @{ name = $name; email = $email; password = $password } | ConvertTo-Json
$session = Invoke-RestMethod -Uri https://boats-legislation-employment-whether.trycloudflare.com/api/auth/register -Method Post -ContentType 'application/json' -Body $registerBody -SessionVariable webSession
$session.user
```

Duplicate registration should return HTTP 409. Log in using the same account, then check the protected profile:

```powershell
$loginBody = @{ email = $email; password = $password } | ConvertTo-Json
$session = Invoke-RestMethod -Uri https://boats-legislation-employment-whether.trycloudflare.com/api/auth/login -Method Post -ContentType 'application/json' -Body $loginBody -WebSession $webSession
$headers = @{ Authorization = "Bearer $($session.accessToken)" }
Invoke-RestMethod -Uri https://boats-legislation-employment-whether.trycloudflare.com/api/users/me -Headers $headers
```

To rotate and revoke the refresh token:

```powershell
$session = Invoke-RestMethod -Uri https://boats-legislation-employment-whether.trycloudflare.com/api/auth/refresh -Method Post -WebSession $webSession
Invoke-WebRequest -Uri https://boats-legislation-employment-whether.trycloudflare.com/api/auth/logout -Method Post -WebSession $webSession
```

For cookie-preserving PowerShell requests, use `-SessionVariable webSession` on the register/login `Invoke-RestMethod` command. The old refresh cookie must no longer work after rotation, and the rotated cookie must no longer work after logout. Login with an incorrect password should return HTTP 401. The `/api/users/me` route only operates on the identity in the validated access token and has no user-ID parameter; arbitrary `/api/users/:id` profile access is not exposed.

The default automated suite does not connect to MongoDB. The optional download-quota integration test is skipped unless `CAS_RUN_MONGODB_INTEGRATION=1` and `CAS_TEST_MONGODB_URI` point to an isolated disposable database whose name contains `test`, `testing`, or `integration`. It does not use `MONGODB_URI` as its test target and cleans up only the uniquely identified test users and their quota/subscription records. This test was not run for this phase; never use a production database.

## Legal documents and account deletion

The Privacy Policy is served publicly at `/privacy-policy`; Terms & Conditions are at `/terms`. Both routes work without authentication. Deploy the server on a publicly reachable HTTPS host, then verify both routes return HTTP 200 and `/legal-assets/legal.css` loads. Configure the app's production `EXPO_PUBLIC_API_URL` to that deployed API origin; the Play Console privacy-policy URL is then `https://<deployed-api-origin>/privacy-policy`. This repository does not configure or claim a public domain.

Registration requires explicit acceptance of the current legal version. The server stores that version and its own acceptance timestamp on the account. Account deletion requires a valid signed-in session and current account password. Login and refresh issue refresh-token records in MongoDB transactions that increment the user record's `sessionRevision`; deletion removes that same user record in its transaction. The shared write ensures token issuance conflicts with a concurrent deletion, so a retried login or refresh observes the deleted account rather than inserting an orphan token afterward. Deletion is idempotent and removes only records owned by the authenticated account, in a MongoDB transaction. It does not clear local designs, media, profile files, or exports. MongoDB transactions require a replica set or compatible cluster. The app clears its access token only after a successful deletion response.

The legal documents are launch drafts. Before submitting the app, configure a working privacy/support contact, confirm the legal entity and jurisdictions, identify hosting/database providers and their retention practices, and obtain jurisdiction-specific legal review. Do not publish a local or development API address as the Play Store URL.

## Local design storage

The Expo app stores designs in AsyncStorage on the device. It does not upload designs, synchronize them between accounts/devices, or expose a cloud design API. Sign-in remains optional and is used only for account profile, subscription-entitlement, and server-side download-quota features. Guest editing and local storage continue to work without an account. Removing cloud sync code does not modify existing device data; any legacy `cloudSync` metadata in stored design JSON or existing MongoDB design documents is left untouched and ignored. No automatic database cleanup or migration is performed.

## Subscription plan preparation

`GET /api/subscriptions/plans` returns the backend-owned Monthly Pro and Yearly Pro catalog in integer USD minor units. Yearly savings are calculated from the monthly and yearly catalog amounts. The mobile app reads this endpoint for display; it does not send prices or payment results to the server.

`GET /api/subscriptions/me` requires authentication and returns the signed-in user's entitlement, subscription summary, and server-tracked download usage. Pro access is derived only from an account-owned subscription with `status: active` and a future `currentPeriodEnd`. The subscription schema is preparation only: no route or payment provider can create or activate a subscription.

All templates and editor tools are available on Free and Pro. Free users can save up to five local designs and complete ten downloads per UTC month; Pro users have unlimited local designs and downloads. The local design limit is enforced by AsyncStorage logic in the app; the server does not store or count designs.

`POST /api/subscriptions/downloads/reservations` authenticates the account and reserves one of the ten Free downloads for the current UTC month before the app starts creating a PDF/image. After the file has been written and checked on-device, the app calls the idempotent `/complete` endpoint; export failures call `/fail`. Reservations expire after 30 minutes and unused reservations do not become completed downloads. The unique `(userId, requestId)` index prevents duplicate completion from double counting. `GET /api/subscriptions/me` reports completed and pending usage. Pro accounts have no quota. Guest usage is counted in an AsyncStorage ledger and is not server authoritative.

The backend cannot verify the bytes or integrity of a file generated on-device. A modified client can skip reservation or falsely complete a reservation, and guest data can be edited locally; therefore this is reliable for the shipped app flow, not tamper-proof against modified clients. Signed-in download quotas are server-side and owner-scoped. Download reservation transactions require MongoDB replica-set support; a standalone MongoDB deployment cannot run those endpoints successfully. Expired reservation records are removed through a partial TTL index; completed usage records are retained.

Google Play purchases are not available. The catalog's `$10` monthly and `$99` yearly amounts are planned USD price targets, not prices confirmed by Play Console. `recurringCheckoutEnabled` is `false`; there is no purchase button, Google Play verification endpoint, purchase-token storage, subscription notification endpoint, or code that acknowledges/restores a Google Play purchase. The subscription schema's `google_play` provider value is only a placeholder and does not prove a purchase. Do not create or mark a Google Play subscription active until the complete verification flow below is implemented and tested.

### Google Play Billing readiness

The Android application ID is `com.customapp.studio` (`app.json`). The intended subscription product IDs are `pro_monthly` and `pro_yearly`; the backend plan catalog currently maps them conceptually to Monthly Pro (`$10 USD`) and Yearly Pro (`$99 USD`). No Google Play Billing code or local service-account/Pub/Sub configuration is present in the repository. External Play Console configuration and credentials were not inspected and must be confirmed by the project owner.

Complete these manual setup steps before implementing purchases:

1. In Play Console, create the app using the exact package name `com.customapp.studio`. Confirm developer account, merchant/payment profile, tax details, and distribution eligibility. Keep the application ID stable after publishing.
2. Create and activate subscription products with the exact IDs `pro_monthly` and `pro_yearly`. Configure their recurring billing periods as one month and one year, respectively. Set `$10 USD` and `$99 USD` as the intended US base-region price targets, then review and configure regional availability/prices. Google Play product details must supply the actual localized display prices in the app; the current backend USD catalog is not a substitute.
3. Configure the app's internal testing track, add licensed tester accounts, and make the products available to the testers. Test with a Play-installed build; Expo Go does not contain a native Google Play Billing integration.
4. Choose a Google Play Billing client library compatible with this Expo SDK and add its native configuration through an Expo config plugin/development build. Build and sign an Android app bundle with the same package name. Query Play product details and render the store-provided price; do not make a purchase or show a working purchase action until product retrieval and backend verification are available.
5. In Google Cloud, enable the Google Play Android Developer API for the project linked to Play Console. Create a least-privilege service account, grant it the required Play Console permissions for subscription lookup/management, and keep its credentials in the backend deployment's secret manager. Never embed them in the mobile app, Expo public variables, source control, or client requests.
6. Implement an authenticated server verification path that accepts the signed-in user's selected product ID and purchase token, then queries Google's subscription purchase API (`purchases.subscriptionsv2.get`) using the configured package name. Verify the package, product/base plan, purchase state, expiry, and account binding before creating/updating the account's subscription. Make token handling idempotent and prevent one purchase token from being attached to multiple accounts. Pending purchases must remain Free; acknowledge eligible purchases only after verification and within Google's required timeframe. A client success callback alone must never grant Pro.
7. Configure Real-time developer notifications (RTDN) to a Pub/Sub topic and a secured HTTPS push endpoint. Authenticate incoming push messages, deduplicate notification message IDs, and treat notifications as a signal to re-query Google rather than as proof by themselves. Reconcile renewal, cancellation (access may continue to period end), expiration, grace period, account hold, pause, refund/revocation, and restoration from Google's current subscription state. Keep entitlement changes server-authoritative and idempotent.
8. Test purchase, pending, cancellation, renewal, expiry, restore-on-another-device, duplicate notifications, invalid/replayed tokens, and verification/API outages on an internal track. Do not claim real-purchase readiness until these tests pass and backend secrets/notifications are deployed securely.

Before that work is complete, the app may be used for non-billing internal testing, but it is **not ready for internal testing of Google Play subscriptions**. The current `npx expo export --platform android` command only exports the JavaScript bundle; it does not produce a signed Play-installable app bundle or verify native billing. The server also requires a reachable HTTPS deployment and a replica-set MongoDB for its existing quota transactions; neither production deployment nor Play Console setup was verified here.

Google Play-distributed builds should use Google Play Billing for digital subscriptions and app functionality unless the app qualifies for and enrolls in an applicable exception or program. No Safepay or Stripe purchase flow is included or planned for Play distribution.

Official references: [Play Billing integration](https://developer.android.com/google/play/billing/integrate), [secure backend integration](https://developer.android.com/google/play/billing/backend), [purchase lifecycle](https://developer.android.com/google/play/billing/lifecycle), [Real-time developer notifications](https://developer.android.com/google/play/billing/rtdn-reference), and the [subscriptionsv2 purchase lookup API](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptionsv2/get).

## Current scope

This project includes optional authentication/profile APIs and Stripe **test-mode-only** subscription Checkout and webhook synchronization. Designs and local design quotas remain on-device; the backend retains subscription entitlement evaluation and authenticated download accounting. Google Play subscription purchase verification and lifecycle synchronization remain unimplemented; do not use Stripe Checkout for a Google Play distributed build unless a currently applicable program explicitly permits it and the app qualifies.

## Vercel serverless deployment preparation

The backend can be deployed as one Express Node.js Function with the Vercel project root set to `server`. Vercel's Express discovery recognizes `src/app.js` as an app entry point; the local listener is named `local-server.js` so it is not another Vercel discovery candidate. `src/app.js` exports the existing Express app without opening a listening socket. The `npm run dev` and `npm start` scripts continue to launch the persistent local server. The Vercel function configuration includes the existing `public/` legal pages and stylesheet in the `src/app.js` function bundle.

Before deploying, configure the backend environment variables in Vercel by name: `MONGODB_URI`, `JWT_ACCESS_SECRET`, `GOOGLE_WEB_CLIENT_ID`, optionally `GOOGLE_ANDROID_CLIENT_ID`, `CLIENT_ORIGIN`, and the required `SMTP_*` and `SUPPORT_EMAIL` variables for support/password-reset email. Do not copy backend secrets into Expo or any `EXPO_PUBLIC_*` setting. Configure `EXPO_PUBLIC_API_URL` separately in EAS Preview and Production to the corresponding public HTTPS API origin.

Database-dependent routes and `/api/health` establish or await one cached Mongoose connection per warm function instance. The connection uses a small pool and does not print the URI. MongoDB transaction routes still require an Atlas topology that supports transactions. Atlas IP allowlisting and Vercel egress must be reviewed before deployment; Vercel static egress IPs are not available on Hobby. No Atlas connection or deployment was performed during this preparation.

Authentication and support rate limits currently use the in-memory `express-rate-limit` store. It is suitable only as a per-instance limit; requests routed to separate serverless instances do not share counters. Do not trust arbitrary forwarded IP headers or claim globally consistent limits. If deployment requires cross-instance enforcement, configure a shared rate-limit store through an approved service in a separate change.
