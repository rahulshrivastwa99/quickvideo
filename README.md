# Quick Video

A shopkeeper talks for 15 seconds, adds a few product photos, and gets a finished reel with captions, price, design and music.

| Folder | What it is |
| --- | --- |
| `mobile/` | The app for Android and iOS (Expo, React Native) |
| `server/` | The API, the queue worker and the reel engine (Node.js) |
| `admin/` | The super admin panel: customers, features, pricing (React) |
| `website/` | The public website: demo, prices, sign in, app download (React) |
| `docs/` | Setup guide (Hindi) and app guides |
| `documentation/` | Pitch deck, videos, workflow PDF, product plan and screenshots |

**Start here: [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md)**

This folder does not depend on anything outside it, so it can be moved to a repository of its own.

## Quick start

Needs Node.js 22.19 or newer, FFmpeg, Google Chrome, and Docker (or your own PostgreSQL 16 and Redis 7).

```bash
docker compose up -d
cd admin && npm install && npm run build && cd ..
cd server && npm install && npm run setup && npm run dev
```

Admin panel: http://localhost:4000/admin/ (the login is printed by `npm run setup` and saved in `.env`).

In another terminal:

```bash
cd mobile && npm install && npm run web
```

With the free test settings, the login code appears on the screen and buying is pretend.

## How a reel is made

1. The app sends the clip and photos straight to file storage with signed addresses.
2. The worker finds the speech, writes down the words, and reads the product, price and good points.
3. The shopkeeper checks them. Only then is a credit used.
4. The worker cuts the pauses, lifts the product and the speaker off their backgrounds, builds an animated page, and films it with [HyperFrames](https://github.com/heygen-com/hyperframes) into a 1080 x 1920 video.
5. The finished file is checked. If anything fails, the credit comes back by itself.

## Checks

```bash
cd server && npm test && npm run typecheck      # needs the quickvideo_test database, see the setup guide
cd server && npm run flow -- clip.mp4 photo.jpg  # acts like the app, from login to finished reel
cd mobile && npm test
```

The code is JavaScript with types in comments on purpose: the project this folder lives in type-checks every `.ts` and `.tsx` file it finds.

## Licences

- The three music tracks and the sounds were made for this project (`server/assets/sound/generate.py`).
- Fonts: Baloo 2, Mukta and Rozha One, SIL Open Font License.
- The shoe in `mobile/assets/styles` comes from "MaterialsVariantsShoe" by Shopify, CC BY 4.0. Replace these three pictures with frames of your own reels before launch.
- Photo model: `silueta` from the rembg project, downloaded by `npm run setup`.
