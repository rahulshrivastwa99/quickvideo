# What was tested, and what was not

Tested on 27 December 2026 in a Linux container, with the free test settings.

| Check | How | Result |
| --- | --- | --- |
| Sign in, shop, new reel, pick video and photos, style, upload, check, make, watch the finished reel | App in Chromium at 390 x 844, real server, database, queue and engine | Passed |
| Same screens up to style, then shop, settings, credits | 320 x 640 and 820 x 1180 | Passed, nothing cut off sideways |
| Camera screen and lines to read | Chromium's pretend camera | Opens. Recording itself not tested |
| Super admin: wrong and right login, features, credits, pause question, prices, reels, settings | Chromium at 1280 and 360 wide | Passed |
| Money: many messages at once, double tap on Buy, paying twice, forged signatures, wrong amount, late bank, refund in part and in full, refund refused, Razorpay down, bank complaint, deleted account | 13 payment tests on real PostgreSQL and Redis, against a stand-in for Razorpay | Passed |
| Buying in the app: failed, paid, credits arrive, history | Chromium at 390 x 844 in English and 320 x 640 in Hindi | Passed |
| Admin: payments list, returning money, prices, buying switch shown | Chromium at 1280 and 360 wide | Passed |
| Sign-in limits, ownership, double taps, refunds, stuck reels, account deletion, admin limits | 11 server tests on real PostgreSQL and Redis | Passed |
| Prices in Hindi and English, cuts, scenes, page safety | 8 engine tests | Passed |
| After the design pass: sign in to rendering, camera screen, home with an unfinished reel, two shops, photo order, finished reel, change, failed reel, wrong code | App in Chromium at 390 x 844 in English; sign in to rendering also at 320 x 640 in Hindi | Passed. Android's back button was not tested, it needs a phone |
| Words in both languages, permissions, store settings, small sums | 9 app tests | Passed |
| Android test build (APK, arm64) | Gradle release build, permissions read from the file | Builds, 43 MB. Not opened on a phone |
| All three styles, wide clip, long names, big price, no script | Real renders, looked at by eye | Passed |

## Not tested

- **Any real phone.** Recording, sharing, saving to the gallery, background use, calls in the middle, keyboards, TalkBack and VoiceOver, battery and heat.
- **iPhone at all.** It needs a Mac or Expo's cloud build. HDR recordings from iPhones may look pale and need a check.
- **Real services:** Razorpay (neither test nor live keys were available, so its real page and bank windows were never opened), MSG91, Sarvam, Gemini, R2, Expo push, Turnstile. The code follows their documents, but no key was available.
- **Real shop recordings:** noise, several people, dialects. The test voice was made by a computer.
- Many customers at the same time.

## Try these first on a phone

1. Record 15 seconds, take a call in the middle, record again.
2. Turn off the internet while sending, turn it on, press "Try again".
3. Close the app while the reel is being made, open it after three minutes.
4. Share to WhatsApp and Instagram, save to the gallery.
5. Buy credits with Razorpay's test keys and a UPI app, and check that the phone comes back to Quick Video by itself.
6. Set the phone's text to the largest size and go through every screen.
