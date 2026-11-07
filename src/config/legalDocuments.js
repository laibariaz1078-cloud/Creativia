import { LEGAL_EFFECTIVE_DATE, LEGAL_VERSION } from './legalConfig.cjs';

export { LEGAL_EFFECTIVE_DATE, LEGAL_VERSION };

export const PRIVACY_SECTIONS = [
  {
    title: 'Information stored on your device',
    paragraphs: [
      'Designs and their text, layout, colors, and local image references are stored on this device in the existing cas.designs.v1 local store. The app does not upload designs or selected photos to its account API.',
      'Profile details used for autofill, selected profile photos, chosen media, exported files, settings, and guest download counts are also kept in app storage on this device. The sign-in access token is stored using the device SecureStore facility.',
      'Selected images are copied into the app document directory for local use. Your designs and media can be lost if you uninstall the app, clear its app data, or use Settings to clear local data. Account deletion does not remove them.',
    ],
  },
  {
    title: 'Information processed by the account service',
    paragraphs: [
      'If you register, the service processes your name, email address, and a password hash. You may also provide a phone number or job title when updating your profile. Passwords are not stored as plain text.',
      'For signed-in accounts, the service stores hashed refresh-token records and download-usage records, including request identifiers and reservation/completion status and timestamps, to manage sign-in sessions and the free download limit.',
      'The backend data model also supports subscription status and period records. Checkout and Pro purchases are disabled in this version; the app does not collect payment-card details or initiate a purchase.',
      'The service records the version of the Privacy Policy and Terms you explicitly accepted at registration, together with the server-recorded acceptance time.',
    ],
  },
  {
    title: 'How information is used and transmitted',
    paragraphs: [
      'Account and profile information is sent to the configured account API for registration, sign-in, profile management, quota enforcement, and account deletion. Production app configuration requires an HTTPS API URL. The deployed API host and its infrastructure providers depend on your deployment and are not identified in this app configuration.',
      'The Android image picker is used to let you choose media. The selected file is copied to app storage; the app does not send that file or your design to its account API.',
      'No advertising or analytics integration was identified in the application code inspected for this policy. The Android operating system, network operator, API host, database host, and any deployment-level service providers may process information under their own terms. Their identities and retention practices require confirmation by the service operator.',
    ],
  },
  {
    title: 'Retention and deletion',
    paragraphs: [
      'Local designs and files remain on your device until you remove them, clear app data, uninstall the app, or use the separate Clear all local data action in Settings. That action has its own warning and confirmation.',
      'You can request account deletion from Profile or Settings. Deletion removes the account and its associated refresh-token, download-usage, and subscription records from the application database in a database transaction. Local designs, media, profile files, and exports are not cleared by account deletion.',
      'Completed server-side download records have no automatic expiry in the current data model. Database backups, infrastructure logs, and any legal retention duties are controlled by deployment and applicable law; their retention periods have not been verified. Deletion from live database records does not establish immediate removal from backups.',
    ],
  },
  {
    title: 'Your choices and requests',
    paragraphs: [
      'You can review or update account profile details in Profile and request account deletion in the Account & Privacy section. You can separately clear local data in Settings after reviewing its warning.',
      'Contact Us can submit a support request when the operator has configured server-side email. The reply address and message are sent to the configured server and forwarded to its support mailbox. The app does not save support messages in its local design store or account database, but the operator and email providers may process or retain them under their own practices. Do not send passwords or payment credentials.',
    ],
  },
  {
    title: 'Security and limitations',
    paragraphs: [
      'The implementation hashes passwords and refresh tokens, stores the app access token using the platform SecureStore facility, and uses short-lived access tokens. These measures do not guarantee that data is secure in every circumstance.',
      'Encryption at rest for the deployed database, backup security, hosting controls, and security certifications have not been verified and are not promised by this policy. Account deletion requires a valid signed-in session and the current account password.',
    ],
  },
  {
    title: 'Contact and policy details',
    paragraphs: [
      `Effective date: November 6, 2026. Policy version: ${LEGAL_VERSION}.`,
      'This draft does not identify a legal entity, jurisdiction, or verified postal/email contact. Those details and the deployment-specific data processors must be confirmed before publication.',
    ],
  },
];

export const TERMS_SECTIONS = [
  {
    title: 'Using the app',
    paragraphs: [
      'You may use Custom App Studio to create resumes, business cards, invitations, and other supported designs for lawful purposes. Do not misuse the service, interfere with its operation, or use it to violate another person’s rights or applicable law.',
      'You are responsible for the information, photos, and other material you enter or select, including having the rights and permissions needed to use it.',
    ],
  },
  {
    title: 'Templates and content',
    paragraphs: [
      'The app provides templates and editing tools. The app code does not establish a comprehensive license for every template or third-party asset. Check any applicable attribution or usage terms and obtain required permissions before distributing your work.',
      'You are responsible for reviewing resumes, invitations, and other documents for accuracy, completeness, and suitability before sharing or relying on them.',
    ],
  },
  {
    title: 'Local data and availability',
    paragraphs: [
      'Designs and selected media are stored locally on your device and are not backed up or synchronized by the account service. Uninstalling the app, clearing app data, device loss, or storage failure may permanently remove them. Keep your own exported copies of important work.',
      'Features depend on your device, available storage, operating system, network connection, and the availability of the account service. Continuous or error-free availability is not promised.',
    ],
  },
  {
    title: 'Free plan and purchases',
    paragraphs: [
      'The current free plan permits up to five distinct locally saved designs and ten downloads per UTC calendar month. Applicable limits are enforced by the app and, for signed-in accounts, the account service.',
      'Paid features may be described in the app, but checkout and Pro activation are not available in this version. No purchase can be completed through the app.',
    ],
  },
  {
    title: 'Responsibility and changes',
    paragraphs: [
      'To the extent permitted by applicable law, the app is provided without a promise that it will meet every particular need. Nothing in these terms excludes rights or remedies that cannot lawfully be excluded, and nothing limits liability where such a limit is prohibited.',
      'These terms may be updated as the app changes. The version and effective date shown here identify this draft; material changes should be presented to users as required by applicable law.',
    ],
  },
  {
    title: 'Contact and review',
    paragraphs: [
      `Effective date: November 6, 2026. Terms version: ${LEGAL_VERSION}.`,
      'Contact Us can submit support messages when server-side email is configured. Delivery depends on the service configuration and network availability. These terms are a draft and require review by qualified counsel for the jurisdictions where the app will be offered.',
    ],
  },
];
