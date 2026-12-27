# Shopkeeper reel maker app PRD

Dec 26, 2026 · FORGE

A shopkeeper records about 15 seconds of talking, adds 2 to 3 product photos, and gets back a finished vertical reel. One app serves Android and iOS.

## Product

A shopkeeper who has never edited a video gets a reel worth posting, in three steps: speak, add photos, check. The working name is Dukaan Reel (दुकान रील).

This is a separate product from Learnuit, with its own repository, accounts and keys.

**Who uses it**

| Person | What they do | Where |
| --- | --- | --- |
| Shop owner | Records, adds photos, shares the reel | Mobile app |
| Field helper | Visits shops and makes reels for them; one login holds many shops | Mobile app |
| Admin | Sees jobs, failures, refunds, users and templates | Small web panel with its own login and address |

**In version 1**

- Record 10 to 30 seconds in the app, or pick a video from the phone
- Lines to read on screen while recording
- 2 to 6 product photos, with the background removed
- Pauses cut, Hindi, English or mixed captions, music, price tag, shop name and end card
- One check screen where the shopkeeper corrects the product, price and phone number
- 3 templates, credits, sharing to WhatsApp and Instagram, saving to the phone

**Not in version 1**

- A timeline editor, AI avatars or voice cloning
- Posting to Instagram automatically
- Languages other than Hindi, English and their mix

**Targets**

- A first-time user reaches "रील बनाओ" within 3 minutes without help
- 9 of 10 reels are ready within 5 minutes of tapping it
- 8 of 10 finished reels are shared or saved

## Open source choice

Use [HyperFrames](https://github.com/heygen-com/hyperframes) to make the video. It turns an ordinary web page into an MP4, so a template is HTML and CSS that is easy to design and change. Its Apache 2.0 licence allows a paid product.

It was run for this PRD with version 0.10.75. A 16.5 second, 1080 × 1920 reel rendered in 54 seconds on a 4-core machine with no graphics card.

| Part | Tool | Licence | Tested here |
| --- | --- | --- | --- |
| Video from templates | HyperFrames | Apache 2.0 | Yes |
| Motion inside templates | GSAP | [Free for commercial use](https://gsap.com/standard-license), but not inside a no-code animation builder | Yes |
| Cutting, sound, export | FFmpeg | LGPL or GPL, depending on the build | Yes |
| Hindi speech to text, self-hosted | Whisper turbo | MIT | Yes: most of a clean test voice came out right, but the run stopped before the last line. This build gives no word timings |
| Removing photo backgrounds | rembg | MIT; check the licence of the model it loads | No |
| Keeping the face in frame | MediaPipe | Apache 2.0 | No |

**Looked at and not chosen**

- **Remotion:** a good tool, but [free only up to 3 people](https://www.remotion.dev/docs/license/pricing). Automated video products then pay $0.01 a render, at least $100 a month.
- **Video Wizard and OpenCut (floomhq):** both run on Remotion, so the same licence applies.
- **`hyperframes auto`:** it edits talking clips by itself, but uses HeyGen’s paid service. The app must not call it.

## Screens and UX

![Main app screens](app-screens.png)

Every screen has one yellow button, and that button is always the next step. The app speaks simple Hindi by default, with English in settings.

| Screen | What is on it | Main button |
| --- | --- | --- |
| Login | Phone number, then a 6-digit code that fills itself where the phone allows | कोड भेजो |
| Shop setup, once | Shop name, area, WhatsApp number, optional logo | दुकान बनाओ |
| Home | New reel card, recent reels, credits left | नई रील बनाओ |
| What are you selling | Product name and price; can be skipped | रिकॉर्ड करो |
| Record | Camera, lines to read, timer, stop, record again, pick from gallery | रोकने के लिए दबाओ |
| Photos | Camera or gallery, reorder, delete, warning for a dark or blurred photo | आगे बढ़ो |
| Check | Product, price, good points and phone number, filled in from the recording; template choice | रील बनाओ (1 क्रेडिट) |
| Making | Real progress by step; safe to close the app | होम पर जाओ |
| Ready | Player with share, save and change | WhatsApp पर भेजो |
| Change | Edit words, price, photo order, template or music | फिर से बनाओ |
| Credits | Packs, purchase history, restore | खरीदो |
| Shop | Shop details, switch shop, language, notifications, help, sign out, delete account | सेव करो |

**Rules for every screen**

- Three bottom tabs only: होम, रील, दुकान. No side menu.
- Tap areas are at least 48 dp and text at least 16 sp. Layouts hold at 130% system text size.
- Ask for the camera and microphone only when Record opens, and for notifications only after the first reel starts.
- Save the draft after every step. A call, a closed app or a lost network never loses a recording.
- Show skeletons while lists load. Every error says what happened, in Hindi, with a फिर से कोशिश करो button.
- Changing words or price re-renders without a new recording. The first 2 changes to a reel are free.
- If a reel fails, the credit comes back by itself and the user is told.

**Look**

| Item | Value |
| --- | --- |
| Main yellow | #FFC21A |
| Ink, for text and dark areas | #17120D |
| Price red | #D92B1F |
| Quiet text | #665E54 |
| Done green | #1C7C45 |
| Headings | Baloo 2, weight 800 |
| Body | Mukta, weights 400 and 700 |

## Reel design

The design comes from fixed templates, never from an AI drawing each video. The AI only picks words and moments, so every reel keeps the same quality.

A sample reel was made this way. Its shoe, voice and shop are stand-ins, not a real shopkeeper. Its captions used a known script with estimated word timings, so real recordings still need testing.

**Scenes, in order**

| Scene | Shows | Used when |
| --- | --- | --- |
| Opening | The recording, with the shop name on a board | Always |
| Product | Large product name behind the cut-out photo | Always |
| Good points | A photo with up to 3 ticks | The speaker names any |
| Colours or range | 2 or 3 photos in colour bands | At least 2 suitable photos |
| Price | A counting price tag | A price was confirmed |
| End card | Shop name, area, WhatsApp number | Always |

**Quality rules**

- 1080 × 1920, 30 frames a second, H.264 and AAC, 12 to 35 seconds long.
- A scene starts 0.3 seconds before its line is spoken.
- Pauses over 0.35 seconds are cut, leaving 0.10 before and 0.14 after the speech. In the sample, 22.4 seconds became 15.6.
- Captions light up word by word, on at most 2 lines, with no single word alone on a line.
- Keep important text out of the top 220 and bottom 320 pixels, where Instagram puts its own buttons.
- Loudness is about -14 LUFS, and music drops while someone speaks.
- Long names shrink to fit. Test with 4 and 40 letter names, in Hindi and English.
- Show the speaker for at least 40% of the reel when a face is in the recording.
- Never add a claim, discount or old price that the shopkeeper did not say or type.
- Music must be licensed for resale inside customers’ videos. Keep the proof of licence for each track.

**Templates for version 1**

- **Bazaar:** yellow, bold and loud, as in the sample. For shoes, clothes, mobiles and groceries.
- **Shringar:** calm, large photos, slow movement. For jewellery, sarees and salons.
- **Saaf:** white and simple. For services, clinics and coaching.

## How a reel is made

The phone only records, uploads and plays. All video work runs on the server, so a cheap phone gets the same result as an expensive one.

Record and upload → speech to text with word times → AI fills product, price, good points and scenes → shopkeeper checks and spends 1 credit → cut pauses, frame face, remove photo backgrounds → template + reel plan gives one page → HyperFrames and FFmpeg render → check the file → deliver, or refund if it failed.

1\. Phone · Records and picks photos · Uploads, resumes if cut off\
2\. Listen · Speech to text · with a time for each word\
3\. Understand · AI fills product, price, · good points and scenes\
4\. Shopkeeper checks · Corrects anything wrong, · then spends 1 credit\
5\. Prepare · Cut pauses, frame the face, · remove photo backgrounds\
6\. Build the page · Template + reel plan · gives one web page\
7\. Render · HyperFrames and FFmpeg · make the MP4\
8\. Check the file · Size, length, sound, · no blank frames\
9\. Deliver · Notification, then share · or refund if it failed

Each step saves its result, so a retry starts from the step that failed. Steps 2 and 3 run before the credit is spent.

**The reel plan** is the one JSON object that joins the AI to the template. Check it against a schema, and reject any price, phone number or claim that is not in the transcript or the confirmed fields.

```json
{
  "template": "bazaar",
  "shop": "शर्मा शू हाउस",
  "place": "सदर बाज़ार",
  "phone": "98XXXXXXXX",
  "product": ["नया", "स्नीकर"],
  "price": 999,
  "features": ["हल्का", "पूरे दिन आराम"],
  "cta": "आज ही आइए",
  "cuts": [[0.73, 4.27], [5.27, 7.63]],
  "scenes": [{"type": "opening", "start": 0}, {"type": "product", "start": 3.53, "photo": "p1"}],
  "words": [{"t": "नमस्ते", "s": 0.1, "e": 0.6, "key": false}]
}
```

## Tech stack, data and API

Build the app with Expo (React Native) in TypeScript. One codebase gives both Android and iOS, and camera, upload and notifications are native. There is no existing web app to wrap, so Capacitor has no advantage here.

| Part | Choice |
| --- | --- |
| Mobile app | Expo SDK 58, Expo Router, expo-camera, expo-video, TanStack Query |
| API | Node 22.19 or newer, Fastify, Zod |
| Database | PostgreSQL with Drizzle migrations |
| Queue | Redis and BullMQ |
| Files | Any S3-compatible storage, such as Cloudflare R2 |
| Render worker | Docker image with Chromium, FFmpeg, HyperFrames and Python tools |
| Admin panel | Small React web app, separate login and address |
| Local setup | Docker Compose for PostgreSQL, Redis and storage |

**Repository folders:** `apps/mobile`, `apps/api`, `apps/worker`, `apps/admin`, `packages/shared` (schemas and types), `packages/templates`, `docs`.

**Tables**

| Table | Holds |
| --- | --- |
| users | Phone, language, role, status |
| sessions | Hashed refresh token, device, expiry |
| shops | Owner, name, area, WhatsApp number, logo |
| reels | Shop, status, template, confirmed fields, reel plan, output file, error code |
| media | Reel, kind, storage key, size, checksum, delete date |
| jobs | Reel, step, attempts, timings, error |
| credit\_entries | User, amount, reason, reel or purchase; rows are only added, never edited |
| purchases | Store, product, transaction id (unique), status |
| devices | User, push token, platform, app version, last seen |
| audit\_log | Admin, action, target, time |

Reel status moves through `draft`, `uploading`, `analysing`, `needs_check`, `queued`, `rendering`, then `ready` or `failed`.

**API, all under `/v1`**

| Method and path | Does |
| --- | --- |
| POST /auth/otp, /auth/verify, /auth/refresh, /auth/logout | Login by phone code |
| GET, PATCH, DELETE /me | Profile and account deletion |
| GET, POST, PATCH /shops | Shops owned by the user |
| POST /reels, GET /reels, GET /reels/:id | Create, list by page, read status |
| POST /reels/:id/uploads | Signed upload address for one file |
| POST /reels/:id/analyse | Start speech to text and the plan |
| PATCH /reels/:id | Save corrections |
| POST /reels/:id/render | Spend a credit and queue; needs an idempotency key |
| GET /reels/:id/download | Short-lived signed link |
| GET /credits, POST /purchases/verify | Balance and store receipt check |
| POST, DELETE /devices | Push token |
| GET /health, /ready | Service checks |

Errors always return `{ code, message_hi, message_en, request_id }`.

## Third-party services and .env.example

The whole app must run locally with no outside keys. Each service sits behind one interface with a mock, chosen by a `*_PROVIDER` setting.

| Service | For | Without a key |
| --- | --- | --- |
| Sarvam AI | Hindi and mixed speech to text with word times | Mock transcript |
| Google Gemini, OpenAI as fallback | Turning the transcript into the reel plan | Rule-based plan from the typed fields |
| MSG91 | Login code by SMS | Code is printed in the API log, development only |
| Cloudflare R2 | Videos and photos | Local storage in Docker |
| Google Play Billing and Apple In-App Purchase | Credit packs | Test credits, development only |
| Expo push, with Firebase and Apple keys | “Your reel is ready” | In-app status only |
| Sentry | Crash reports | Off |

[Sarvam’s saaras:v4](https://docs.sarvam.ai/api/getting-started/models/saaras.md) handles mixed Hindi and English and gives word times. Its direct API takes up to 30 seconds, which is why recordings stop there. At [₹29.40 an hour before GST](https://docs.sarvam.ai/api/getting-started/pricing.md), a 30 second recording costs about ₹0.25.

**Payments**

- On iPhone, credits must be sold through [Apple In-App Purchase](https://developer.apple.com/app-store/review/guidelines/), and purchased credits may not expire.
- On Android, start with Google Play Billing. Google allows [another payment system beside it in India](https://support.google.com/googleplay/android-developer/answer/13306652) after enrolment, with its fee cut by 4%. Razorpay can be added that way later.

**The file.** Put `.env.example` in the repository root, exactly as supplied with this PRD. It lists every setting, what it does and whether it is required. Real `.env` files, signing keys and service-account files stay out of Git.

No secret goes in the mobile app. Only `EXPO_PUBLIC_` settings reach it, and anyone can read those.

## Production rules

These come from the two master prompts, kept where they fit a new mobile app. Items about auditing an old codebase, web sidebars and WebView settings do not apply.

**Security**

- The server checks ownership on every shop, reel and file. Tests prove one user cannot open another’s.
- Login codes last 5 minutes, work once, allow 5 tries and are limited by phone, device and IP.
- Access tokens last 15 minutes. Refresh tokens change on each use and are stored hashed on the server, and in the Keychain or Keystore on the phone.
- Uploads are checked for real file type, size and length: video up to 200 MB and 30 seconds, photos up to 15 MB. FFmpeg runs with time, memory and network limits.
- All files are private, opened only by short-lived signed links.
- Shopkeeper text is escaped before it enters a template, because the renderer is a browser. The render page has no network access.
- The admin panel uses separate accounts, two-step login and an audit log.
- HTTPS only, strict CORS, rate limits, dependency scanning, no secrets in logs or Git.

**Reliability**

- Uploads resume after a network drop and continue in the background where the system allows.
- Creating a reel, spending a credit and checking a purchase are idempotent. A double tap never charges twice.
- Each job step has a timeout, 3 tries with growing gaps, and a failed-jobs list for the admin.
- Speech, AI and render work have separate queues, and one user can have at most 2 active reels.
- API versions stay backward compatible, because old apps stay installed. The app can show an update message or require an update.
- PostgreSQL is backed up daily, and a restore is tested before launch.

**Mobile behaviour**

- Android back closes an open sheet first, then goes back one screen. While recording, it asks before discarding.
- Login survives closing the app and restarting the phone. Sign out also removes the push token.
- Tapping a notification opens that reel, whether the app is open, in the background or closed.
- Missing Firebase settings or a refused permission never crash the app.
- Safe areas, keyboard, reduced motion, screen-reader labels and 320 to 820 dp widths all work.
- Lists load by page, with small thumbnails. Polling stops in the background.
- Haptics are light and optional. Changes that show at once roll back if the server refuses.

**Privacy**

- Raw recordings are deleted after 30 days and finished reels after 180, with a warning first.
- Users can delete their account in the app and on a web page.
- Before recording anyone else, the app asks the user to confirm that person agreed.
- The privacy policy names each service that receives a recording or transcript.

**Monitoring**

- Structured logs carry a request id and reel id, never phone numbers or transcripts.
- Track time per step, failure rate, queue wait, API P95 and cost per reel. Alert when failures pass 5% in an hour.

## Build order

Prove the video on real shop recordings first, then build the app around it. Commit in small steps, and keep the app running after each one.

1. **Repository and local setup.** Folders, Docker Compose, `.env.example`, checks on every pull request. Done when a new developer starts everything from `SETUP_GUIDE.md`.
2. **Reel engine.** A command turns a clip, photos and shop details into a finished reel with the Bazaar template. Done when 10 real shop recordings give reels that meet the quality rules.
3. **API and worker.** Login, shops, uploads, queue, credits. Done when the whole flow passes with mock services.
4. **Mobile app.** All screens, drafts, resumable upload, progress, sharing. Done when a reel is made on a real Android phone and in the iOS simulator.
5. **Quality and money.** The other two templates, changes, push, purchases, admin panel.
6. **Release.** Tests, documents, signed builds and store listings.

Work on steps 3 and 4 can begin while the real recordings for step 2 are being collected.

**Tests**

- Unit: cut points, caption grouping, reel plan checks, credit rules, price reading in Hindi and English.
- API: access between users, code limits, repeated requests, purchase checks, refunds.
- Render: compare set frames of each template with approved pictures, using short, long, Hindi and English text.
- App: full flow on a cheap Android phone, a recent Android phone and an iPhone, including airplane mode, slow network, refused permissions, killed app and 130% text.
- Load: 50 reels queued at once.

Report each item as tested on a device, tested in a simulator, not tested, or waiting for a key. Never report a test that was not run.

**Documents to deliver:** `README`, `SETUP_GUIDE`, `ARCHITECTURE`, `API`, `DATABASE`, `SECURITY`, `TEMPLATES`, `NOTIFICATIONS_SETUP`, `RELEASE_GUIDE` with rollback, `QA_MATRIX`, `CHANGELOG`.

**Before the stores**

- A personal Google Play account opened after 13 November 2023 must first run a [closed test with 12 testers for 14 days](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en-IN).
- iPhone release needs an Apple Developer account. An APK does not run on iPhone.
- Back up the Android signing key.
- Prepare a privacy policy page, a web page for account deletion and data safety answers.

## Open questions

None of these stops the build. The default is used until FORGE decides.

| Question | Default |
| --- | --- |
| What is the final app name? | Dukaan Reel |
| Who is the first customer, the shopkeeper or a field helper? | Both, with the same app |
| What does a reel cost? | First reel free; pack prices set later in the admin panel |
| Where will the servers run? | One API machine and one 4-core render worker to begin with |
| Can we get 10 real shop recordings? | Needed to finish step 2 |

## Sources

- [JustDrop](https://justdrop.video/), the product this idea started from. Use its workflow as a reference; do not copy its name, design or text.
- [HyperFrames](https://github.com/heygen-com/hyperframes) and the [GSAP licence](https://gsap.com/standard-license)
- [Remotion prices](https://www.remotion.dev/docs/license/pricing)
- [Sarvam speech to text](https://docs.sarvam.ai/api/getting-started/models/saaras.md) and [prices](https://docs.sarvam.ai/api/getting-started/pricing.md)
- [Google Play billing in India](https://support.google.com/googleplay/android-developer/answer/13306652) and [closed testing](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en-IN)
- [Apple review guidelines](https://developer.apple.com/app-store/review/guidelines/)
- The shoe in the sample is Shopify’s [Materials Variants Shoe](https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/MaterialsVariantsShoe/README.md), used under CC BY 4.0. Replace it before any public use.
