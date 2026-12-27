# Releasing the app

You need: `APP_ID` (can never change later), an https API, a Google Play Console account, an Apple Developer account, and an expo.dev account.

1. In `mobile/`: `npx eas-cli login`, then `npx eas-cli init`.
2. Put `EXPO_PUBLIC_API_URL`, `APP_ID`, `EAS_PROJECT_ID` in expo.dev under Environment variables, and `google-services.json` there as a file variable named `GOOGLE_SERVICES_JSON`.
3. Test build: `npx eas-cli build -p android --profile preview` gives an APK.
4. Store build: `npx eas-cli build -p all --profile production`. Expo creates and keeps the signing keys. Never commit a keystore.
5. `npx eas-cli submit -p android` and `-p ios`. Use closed testing and TestFlight first.

Before the stores accept it:

- Privacy policy page, support contact, screenshots, final name and icon.
- Data safety forms: phone number, videos, photos, voice, shop details; shared with the SMS, speech, AI and storage services you turn on.
- A way for reviewers to sign in without your SMS.
- **Payments:** credits bought inside the app must use Google Play Billing and Apple in-app purchase. This is not built. Until then keep `PAYMENTS_PROVIDER=off`.
- To force an update, raise `MIN_APP_VERSION` on the server, and put your App Store link in `mobile/src/app/_layout.jsx`.
