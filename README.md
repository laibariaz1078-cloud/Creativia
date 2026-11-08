# CustomStudio App (React Native + Expo)

## Run
```
npm install
npx expo install --fix     # aligns native package versions with your Expo SDK
npx expo start             # scan QR with Expo Go, or press a / i
```

The mobile app reads its optional account and support API origin from `EXPO_PUBLIC_API_URL`. Copy `.env.example` to a root `.env` and set a URL reachable from the device. Use `http://10.0.2.2:4000` for the Android emulator; for a physical device, use the development computer's LAN address. Restart Expo after changing the value. Never put SMTP credentials in the mobile app environment.
Native modules used (view-shot, print, sharing, file-system, image-picker) work in Expo Go. If you use a bare RN project instead, install the same packages and run `npx pod-install`.

## Structure
src/screens, src/components, src/navigation, src/templates (config objects), src/editor (state + property panel), src/storage (AsyncStorage), src/utils (export, fonts, media).

## Local-first behavior
- Designs, settings, profile details and export counts use AsyncStorage. Picked images and generated files are stored in the app's local document directory.
- Guest use and local designs continue to work without an account. The Free plan permits five saved designs on-device. Exporting and sharing use the device file system and native share sheet.
- Resume exports are PDFs sized for A4 or US Letter. Taller custom resumes are split into sequential PDF pages. Card and invitation exports are PNG or JPEG.
- There are 20 configuration-driven templates per mini-app. Resume and card layouts include alternate compositions and orientations; invitation templates cover distinct occasions.

## Accounts and plan access
- Optional account authentication, profile, subscription-entitlement, and download-quota APIs are in `server/`; see [server/README.md](./server/README.md) for setup and endpoint details. Designs are stored only on-device and are never uploaded.
- All templates and editor tools are available on Free and Pro. Free users can save five designs on this device and complete ten downloads per UTC month; Pro users have unlimited local designs and downloads. Cloud design storage and synchronization are not supported.
- Free exports have a 10-per-UTC-month allowance. Signed-in exports require network access to reserve quota on the backend before file generation and complete an idempotent usage record only after the output file is verified. Guest usage is kept in a device-local ledger. Since the files are generated on-device, a modified client can bypass local enforcement; the server cannot independently inspect the generated file.
- Monthly and yearly subscriptions use server-configured Stripe test-mode prices and Stripe-hosted Checkout. Pro access is granted only after the server verifies Stripe webhook signatures and synchronizes the subscription. Set up is documented in [server/README.md](./server/README.md#stripe-test-mode-subscriptions); do not configure live Stripe keys. A success redirect does not activate Pro.
- Stripe Checkout is for test-mode development only and must not be assumed permitted for digital subscriptions in a Google Play distributed build. Review current Play Billing requirements and use Google Play Billing unless the app qualifies for and enrolls in an applicable exception or program. See [server/README.md](./server/README.md#google-play-billing-readiness) before any Play release.

## Editor notes
- Drag and resize use React Native PanResponder. Rotation is adjusted with the property controls rather than a multi-touch gesture.
- Profile autofill is an explicit editor action. Review the inserted text and image and adjust their placement before saving.
