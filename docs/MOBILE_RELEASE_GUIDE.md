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
- **Payments:** see below. A `production` build hides buying unless `SOLD_THROUGH=direct` is set, so leave that unset for the stores.
- To force an update, raise `MIN_APP_VERSION` on the server, and put your App Store link in `mobile/src/app/_layout.jsx`.

## Selling credits: what each way of giving out the app allows

Rules read on 27 December 2026. They change often, so read them again before a release.

| The app comes from | How credits can be sold | State |
| --- | --- | --- |
| Your own link (APK) | Razorpay, any price | Built. Set `SOLD_THROUGH=direct` |
| Google Play, India | Google Play's billing. Your own payment may stand **beside** it after you enrol in Play Console, certify PCI DSS, use the alternative billing APIs and report each sale within 24 hours. The service fee is then 4% lower ([Google's page](https://support.google.com/googleplay/android-developer/answer/13306652)) | Not built. Buying is hidden |
| App Store | Apple's in-app purchase. Outside the United States the app may not even point to another way of paying unless Apple gave a special permission for that country. Credits bought this way may never expire ([guideline 3.1.1](https://developer.apple.com/app-store/review/guidelines/)) | Not built. Buying is hidden on iPhone in every production build |

In a store build people still see and use the credits they have. The super admin can give credits by hand.
