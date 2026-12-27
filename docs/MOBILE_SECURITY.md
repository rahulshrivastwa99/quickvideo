# App security

- Sign-in: a 6 digit SMS code, five tries, five minutes. The access token lasts 15 minutes and stays in memory. The refresh token is in Keychain or Keystore and changes at every use; using an old one later ends the session.
- The server checks ownership, limits and credits on every request. Nothing in the app decides them.
- Files are private. Each address is signed and runs out after 15 minutes. Uploads must match the promised size.
- Permissions: camera, microphone and, when saving a reel, adding to the gallery. Photos come through the phone's own picker, so the app never sees the whole gallery.
- Store builds use https only and hide the server address setting. Android backup is off.
- No key or secret is in the app or in Git. `EXPO_PUBLIC_` values can be read by anyone.
- Payments: the app sends only which pack it saw. The server makes the order with its own price, checks every Razorpay signature, and then still asks Razorpay what was paid before giving credits. Card and UPI details never touch our app or server.
- One open order per customer and pack, credits once per payment, and a second payment for the same order is sent back by itself. Unfinished payments and refunds are checked every minute.
- Refunds take the credits back first. Every payment, refund and complaint is in the admin's log.
- Production refuses to start with pretend payments or Razorpay test keys.
- People can sign out everywhere and delete their account inside the app.
- Logs hold no phone numbers, codes, tokens or signed addresses.

Not done yet: outside security testing, rooted phone checks, certificate pinning.
