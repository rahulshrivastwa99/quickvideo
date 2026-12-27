# App architecture

Expo SDK 58, React Native 0.88, Expo Router, plain JavaScript.

| Part | File | What it does |
| --- | --- | --- |
| Screens | `src/app` | One file for each screen |
| Server calls | `src/lib/api.js` | Timeouts, one shared sign-in renewal, stable error codes |
| Sign-in and messages | `src/lib/session.jsx` | Who is signed in, language, toasts, questions |
| Draft | `src/lib/draft.js` | The reel being prepared, saved after every change |
| Files | `src/lib/files.js` | Keeps recordings, uploads with progress, share, save |
| Sending | `src/lib/send.js` | Creates once, uploads what is missing, starts the work |
| Notifications | `src/lib/push.js` | Fails quietly; the app works without it |
| Words | `src/lib/words.js` | Every sentence, in Hindi and English |
| Look | `src/lib/theme.js`, `src/lib/ui.jsx` | Colours, Baloo 2, shared parts |
| Small sums | `src/lib/format.js` | Time, phone numbers, price for each reel, photo order. No imports, so tests load it alone |

- Server data is kept by TanStack Query. The profile and reel list are saved on the phone for up to 7 days and shown with an "offline" note when there is no internet.
- **Slow or lost internet:** each reel has a key made on the phone. Sending twice gives the same reel. After a stop, finished files are not sent again. A file that was cut in the middle starts from its own beginning.
- **Credits:** each press of "make" has its own key, so a double tap never charges twice.
- `*.web.js` files exist only for the browser preview.
