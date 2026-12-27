# App security

- Sign-in: a 6 digit SMS code, five tries, five minutes. The access token lasts 15 minutes and stays in memory. The refresh token is in Keychain or Keystore and changes at every use; using an old one later ends the session.
- The server checks ownership, limits and credits on every request. Nothing in the app decides them.
- Files are private. Each address is signed and runs out after 15 minutes. Uploads must match the promised size.
- Permissions: camera, microphone and, when saving a reel, adding to the gallery. Photos come through the phone's own picker, so the app never sees the whole gallery.
- Store builds use https only and hide the server address setting. Android backup is off.
- No key or secret is in the app or in Git. `EXPO_PUBLIC_` values can be read by anyone.
- People can sign out everywhere and delete their account inside the app.
- Logs hold no phone numbers, codes, tokens or signed addresses.

Not done yet: outside security testing, rooted phone checks, certificate pinning.
