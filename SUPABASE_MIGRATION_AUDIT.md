# Supabase Migration: Architecture Audit and Gated Plan

**Project:** CustomApp Studio
**Audit phase:** Phase 1 plus authorized read-only inventory and backup/restore smoke test
**Scope:** Source review, read-only Mongo inventory, private backup, and isolated restore test
**Implementation, migration, and deployment:** Not performed

## Executive summary

The current app is a local-first Expo application with an optional Express/MongoDB account service. It does not currently synchronize saved designs to the cloud. The mobile app uses the Express API for authentication, profile updates, account operations, subscription status and billing, download quotas, support email, and legal pages. MongoDB is also the source of truth for Stripe subscriptions and webhook receipts.

There is no Supabase client dependency, Supabase project configuration, SQL schema, Edge Function, or migration tooling in the repository. The `src/sync/` directory is empty. The app’s default environment example targets an Android emulator URL, not a public HTTPS cloud service. The backend README still documents Vercel deployment, which conflicts with the requested target architecture.

Replacing Express/MongoDB therefore requires more than changing a database driver: it includes identity migration, profile and quota services, subscription/webhook processing, support email, legal hosting, app configuration, and a new design-sync protocol. The existing Expo UI and local data can remain in place while these services are built and validated. No production cutover should occur until the migration is backed up, tested, and explicitly approved.

## Current architecture

### Mobile API and authentication

`src/api/client.js` is the shared client. It reads `EXPO_PUBLIC_API_URL`, sends JSON requests to `/api/...`, stores short-lived access tokens in Expo SecureStore, and retries authenticated calls once after refreshing the HTTP-only refresh cookie.

The client currently calls these backend capabilities:

| Capability | Current API routes |
|---|---|
| Email/password and Google identity | `POST /api/auth/register`, `/login`, `/google`, `/google/link` |
| Password recovery and change | `POST /api/auth/password-reset/request`, `/verify`, `/reset`, `/change-password` |
| Session lifecycle | `POST /api/auth/refresh`, `/logout` |
| Current profile | `GET`, `PATCH`, and `DELETE /api/users/me` |
| Subscription catalog and entitlement | `GET /api/subscriptions/plans`, `/me` |
| Stripe billing | `POST /api/subscriptions/checkout`, `/checkout/complete`, `/refresh`, `/portal` |
| Download allowance | `POST /api/subscriptions/downloads/reservations` and reservation `/complete` or `/fail` |
| Support email | `GET /api/support/config`, `POST /api/support/messages` |
| Health and legal content | `GET /api/health`, `/privacy-policy`, `/terms`, `/legal-assets/legal.css` |
| Stripe webhooks | `POST /api/stripe/webhook` and legacy `/api/subscriptions/webhook` |

Authentication is implemented by Express, bcrypt, JWT, and MongoDB. Access JWTs last 15 minutes; opaque refresh tokens last 30 days, are stored hashed in MongoDB, and are issued in an HTTP-only cookie. Password reset uses expiring, hashed one-time codes and reset authorizations. Google sign-in verifies a Google ID token server-side and links accounts using a verified Google subject/email. Existing account deletion uses a MongoDB transaction to remove the user and related refresh-token, download-usage, and subscription records.

**Migration implication:** Existing Mongo IDs, password hashes, Google subject links, legal-consent records, refresh sessions, and account-deletion behavior need explicit mapping. Do not assume bcrypt hashes or existing sessions can be imported into Supabase Auth. The client must use Supabase Auth sessions after a planned migration, while old accounts need a verified recovery path.

### Local storage and designs

`src/storage/designs.js` stores the design array in AsyncStorage under `cas.designs.v1`. Writes are serialized, preserve unrecognized document properties, and retain existing design IDs when updating a document. Settings, local profile data, export counters, download usage, and pending download confirmations are stored separately. Exported files and media are stored in the app’s document directory.

Design documents are created from bundled templates and can contain arbitrary editor state, including dimensions, element arrays, styling, image URIs, and historical or unsupported properties. Current design operations read/write local storage; no cloud design API is called. `src/sync/` has no implementation.

**Migration implication:** Treat local documents as the source of truth until a successful cloud write is confirmed. Cloud sync must be additive, preserve each JSON document and stable design ID, carry a revision/update marker, and never clear or replace local data after failed upload/download. Local media URIs need a separate, explicit upload and path-mapping design; they cannot be assumed to be reusable cloud URLs.

### MongoDB models and server responsibilities

The repository declares these Mongoose models. A later, explicitly authorized read-only inventory found the actual collections listed in the audit status below.

| Model | Important data |
|---|---|
| `User` | Name, unique email, phone, job title, bcrypt hash, Google subject, login flags, role, legal consent, quota/session revision counters, timestamps |
| `Subscription` | User ObjectId, plan/interval/amount/currency/status, Stripe identifiers, period dates, cancellation state |
| `StripeWebhookEvent` | Unique Stripe event ID/type and processing timestamp |
| `DownloadUsage` | User ObjectId, idempotency request ID, reservation/completion/failure timestamps and expiry |
| `RefreshToken` | User ObjectId, token hash, expiry and revocation timestamp |
| `PasswordResetChallenge` | User ObjectId, OTP/reset-token hashes, attempts, cooldown and expiry |

No Mongo design or profile-photo model is declared. Profile data is held on the `User` record; designs are local to the app.

### Stripe and entitlement source of truth

The Express Stripe service uses a private test-mode secret, configured monthly/yearly Price IDs, and a webhook signing secret. Checkout metadata links a session/subscription to an application user. Session verification retrieves data from Stripe; subscription writes use an idempotent provider/subscription key. The webhook route is mounted before JSON parsing and uses `express.raw()` to verify the signature. Entitlements and download quotas are calculated server-side from subscriptions and usage records.

**Migration implication:** Preserve the existing Stripe account, test Price IDs, session ownership checks, event idempotency, and entitlement rules. Move private-key operations only to server-side Supabase Edge Functions (or keep the Express API during a validated transition). The mobile app must never receive Stripe secrets or write subscription status. Validate raw-body signature verification in the chosen Edge Function runtime before redirecting webhook traffic.

### Other Express dependencies

- Support email and password-reset mail use SMTP credentials and rate limits in Express.
- Legal pages and CSS are served from `server/public`.
- Auth and support endpoints have rate limits and schema validation.
- Download quotas use transactional MongoDB writes, idempotency keys, and server-calculated entitlements.
- `server/README.md` documents Vercel deployment, while the app README says the public API origin must be deployed and reachable.

These features need tested replacements or must remain available until replacements work. Supabase alone does not provide the app’s current mail, legal hosting, quota, account-deletion, and billing workflows.

## Proposed target data and access model

This is a proposal, not an applied schema.

| Supabase object | Proposed ownership and access |
|---|---|
| `profiles` | Primary key references `auth.users.id`; user may select/update only their own row. Carry profile, consent, timestamps, and a migration-only legacy Mongo ID during reconciliation. |
| `designs` | UUID row ID plus `user_id`, stable legacy `design_id`, name/type/template, full JSONB content/metadata, revision, created/updated timestamps. RLS restricts reads/writes to owner. Resolve conflicts through revision comparison, not blind last-write overwrite. |
| `subscriptions` | User ID and Stripe customer/subscription/Price identifiers, status, interval, periods, cancellation, amount/currency, update time. Client may read only their own rows; client writes denied. Edge Functions/service role only write authority. |
| `subscription_events` | Unique Stripe event ID/type, processing state/timestamp and safe metadata. No client table access. Webhook function verifies raw bytes, test mode and event idempotency before updating subscriptions. |
| `download_usage` | User-scoped reservation/completion/failure records and idempotency key. Clients call a server-authoritative function; they cannot change entitlement or quota state directly. |
| `templates` (optional) | Only if future requirements need remotely managed templates. Preserve existing bundled templates until parity and entitlement behavior are proven. |
| Private Storage bucket (optional) | Per-user object paths for uploaded design media; owner-only RLS. Keep local files until upload and reference rewriting are verified. |

Every table and Storage policy must be tested with two authenticated users and an unauthenticated client. Do not put a service-role key in the app. Do not rely on UI visibility for authorization.

## Safe account and data migration strategy

1. **Inventory first:** The configured Mongo database and its actual collections, estimated counts, and indexes have been inventoried read-only with explicit authorization. Schema variants and document contents have not been inspected. Do not copy credentials into chat or this repository.
2. **Back up and prove restore:** A timestamped backup was created outside the repository and restored to an isolated localhost instance. Collection counts and index counts matched. The source server reports 8.0.37, while the available local restore server was 8.3.7; MongoDB warned that cross-version restore is unsupported. Repeat the restore test with a matching 8.0 server before relying on it for cutover.
3. **Map identities:** Create an explicit legacy Mongo user ID ↔ Supabase Auth UUID mapping. Resolve duplicate/case-variant emails and Google identity conflicts before import. Never match accounts by unverified client-supplied email.
4. **Do not import password hashes by assumption:** Prefer a staged reauthentication/verified password-reset flow. A legacy user may prove access through the still-running old auth service, then establish a new Supabase credential; otherwise require verified email recovery. Link Google only after validating the existing and new identity ownership. Retain the old auth path until account coverage and recovery testing pass.
5. **Migrate only verified server records:** Reconcile subscriptions to Stripe using existing subscription/session IDs and metadata; do not import a client claim as Pro. Preserve existing test-mode billing and never create another Checkout or charge.
6. **Keep local designs intact:** Add a user-initiated or safely queued upload path after cloud tests pass. Use stable IDs and retain local data on any error or conflict. Do not implicitly upload private designs without an appropriate user/data policy.
7. **Reconcile:** Compare counts, IDs, ownership, subscription fields, timestamps, revisions, and representative complete design JSON before switching any reads/writes.
8. **Stage cutover and rollback:** Use a test Supabase project and synthetic data first. Keep Mongo available read-only as a rollback source until explicit production approval and stability checks. No collection drops or destructive cleanup are part of this plan.

## Phased implementation plan and gates

| Phase | Work | Gate before proceeding |
|---|---|---|
| 1 — Architecture audit | Source audit completed; a subsequently authorized read-only Mongo inventory, backup, and isolated restore smoke test were also completed. | Owner reviews this report and approves the next phase. |
| 2 — Project/schema | Create Supabase project and migration SQL, RLS/storage policies, secrets/config templates, and repeatable tooling. | Project region, auth settings, schema, RLS tests, and backup/restore plan approved. |
| 3 — Client foundation | Add the Expo-compatible Supabase client and secure session persistence without changing screen UI. | HTTPS/project config supplied privately; install/build checks pass. |
| 4 — Authentication | Implement sign-up/in/out/session restore/password reset/profile APIs and tested legacy-account recovery/linking. | Existing account recovery and cross-user tests pass; no old account is stranded. |
| 5 — Profile and design storage | Add RLS-protected profile/design access while keeping local-first behavior and document shape. | Synthetic design round-trip and failed-upload preservation tests pass. |
| 6 — Offline sync | Add a durable sync queue, conflict/revision policy, reconnect handling, and safe media strategy. | Offline, duplicate, conflict, and no-data-loss tests pass on device. |
| 7 — Stripe Edge Functions | Implement server-only Checkout, verification, refresh, portal, and webhook paths; retain Test mode. | Signature, idempotency, ownership, price, cancellation, failure, and entitlement tests pass. |
| 8 — Data migration | Inventory, backup, isolated restore, repeatable import, and reconciliation. | Backup/restore and count/field comparisons pass; explicit migration/cutover approval. |
| 9 — Security/regression | RLS cross-user tests, app/server tests, secret/config audit, operational logging review. | All required tests pass; remaining failures explicitly accepted. |
| 10 — APK/device | Configure HTTPS EAS environments; export/build and validate auth, sync, billing and rollback on Android. | Owner approves release/cutover; no deploy or payment is implied by these tests. |

## Audit status and blockers

- **PASS — Source audit:** Existing client, local storage, declared Mongo models, Express route groups, auth/session logic, Stripe and entitlement ownership were reviewed.
- **PASS — Read-only Mongo inventory:** The configured database is `test`. Seven collections were found; counts below are estimates from MongoDB collection metadata, not record scans. Index definitions were listed without reading document contents.

| Collection | Estimated documents | Indexes |
|---|---:|---|
| `users` | 6 | `_id_`, `email_1`, `googleSubject_1` |
| `subscriptions` | 1 | `_id_`, `userId_1`, `provider_1_providerSubscriptionId_1`, `userId_1_status_1_currentPeriodEnd_-1` |
| `refreshtokens` | 23 | `_id_`, `user_1`, `tokenHash_1`, `expiresAt_1` |
| `designs` | 0 | `_id_`, `owner_1_clientId_1` |
| `downloadusages` | 0 | `_id_`, `userId_1_requestId_1`, `userId_1_status_1_completedAt_1`, `userId_1_status_1_expiresAt_1`, `expiresAt_1` |
| `passwordresetchallenges` | 0 | `_id_`, `user_1`, `expiresAt_1` |
| `stripewebhookevents` | 0 | `_id_`, `eventId_1` |

- **PASS WITH CAVEAT — Backup:** A 3,959-byte compressed `mongodump` archive was created in the owner-approved private directory outside the repository. Directory ACL inheritance is disabled and access is limited to the current user, SYSTEM, and local Administrators. The backup is to be retained for 30 days; no automated cleanup was configured.
- **PASS WITH CAVEAT — Restore smoke test:** All 30 documents restored with zero tool-reported failures. The isolated localhost restore contained all seven collections with counts and index counts matching the inventory. The source reports MongoDB 8.0.37, while the available local server was 8.3.7; the tool warned that cross-version restore is unsupported. This is not a version-matched restore certification.
- **PASS — UI/data preservation:** No application UI or implementation, local design data, or source database record was changed by the audit, inventory, backup, or restore test. The temporary restore database and temporary connection configuration were removed.
- **BLOCKED — Migration/implementation:** No Supabase project URL/configuration or project auth settings were present in source. Implementation is intentionally paused pending approval and project setup.
- **SKIPPED — Migration/cutover:** No records were migrated, and no schema changes, deployment, or cutover occurred.
- **SKIPPED — Integration tests/build/deploy:** No Supabase integration, Edge Function, APK build, Android-device test, payment, webhook delivery, or deployment was performed.

The repository was already modified before this audit. Those worktree changes were preserved and are not represented as part of this report.

## Approval required for the next phase

Phase 2 remains paused. Before it begins, approve the proposed staged approach and provide (through private project configuration, never chat/source control) the Supabase project URL and publishable/anon key after the project is created. The Mongo inventory and backup were separately authorized; the backup destination was supplied privately and is not recorded here. Before any production migration or cutover, approve that operation explicitly after reviewing isolated test results. A matching MongoDB 8.0 restore test is still required before relying on this backup as migration assurance.

## Credential exposure note

A Stripe webhook signing secret was included in the conversation/editor selection. Treat that value as compromised: stop the affected CLI listener, start a new listener to obtain a new signing secret, replace the local `STRIPE_WEBHOOK_SECRET` privately, and restart the API. Do not paste the replacement into chat, source code, or a committed file. For the authorized Mongo operations, the local server `.env` was loaded programmatically to use `MONGODB_URI`; its values were not printed or modified. The Stripe signing secret was not read from `.env`.
