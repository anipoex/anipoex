---
type: Persisted Store
title: MangaUpdates account
description: The MangaUpdates sign-in on this device: its session token and the username.
resource: ../../src/features/trackers/mangaupdates/state/account/
tags: [persistence, mangaupdates, tracker, auth]
generated: { by: claude-code/claude-opus-5-6, at: 2026-12-23T00:00:00Z }
---

- **Token**: on iOS and Android in the Keychain / Keystore (SecureStore key
  `mangaupdates_session_token`); on desktop under `mangaupdates-token`. Never synced,
  logged or put in an error. MangaUpdates doesn't say how long it lasts.
- Key `mangaupdates-user`: `{ name }`, the username from its profile.
- **The password is never stored**: it is sent once, to get the token.
- **A user with no token** was signed out by the site and has to sign in again.

The user signs in and out in Settings › Account, on the phone and desktop apps only. Signing
out with saves waiting asks first, AniList's sign-out too.

Signing out forgets both and the [waiting saves](mangaupdates-sends.md) at once, then ends the session on MangaUpdates if it answers.
Signing out of [AniList](../concepts/tracker.md) does the same.
