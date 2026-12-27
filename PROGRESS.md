# Progress

A short note for whoever continues this work.

Rules: work only inside `quick-video/`, only on branch `claude/project-thread-pj3kbd`. Nothing of Learnuit is touched.
Code is JavaScript with JSDoc types on purpose: the repository's root `tsconfig.json` picks up every `.ts` and `.tsx` file.

- [x] Reel engine (`server/src/engine`)
- [x] API, queue, worker, tests
- [x] Mobile app (`mobile`)
- [x] Super admin panel (`admin`)
- [x] App to finished reel, checked in a browser
- [x] English first, Hindi as a choice
- [x] Buying credits with Razorpay, refunds, payments in the admin panel (tested with a stand-in, never with real keys)
- [x] Setup guide and docs
- [x] Public website (`website`): phone sign in, then the Android download

Left for later: real phone testing, Google Play and Apple billing for store builds, resumable uploads, following faces in wide clips, and a try with real shop recordings.
