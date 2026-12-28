---
type: Persisted Store
title: Session
description: The AniList access token and the cached viewer — SecureStore plus MMKV on native, localStorage on web.
resource: ../../apps/expo/src/state/session/
tags: [auth, session, persistence]
generated: { by: claude-code/claude-opus-5-5, at: 2026-10-18T00:00:00Z }
---

| Field | Native | Web |
|---|---|---|
| `token` | SecureStore key `anilist_access_token` | localStorage `session-token` |
| `user` | MMKV `session-user` | localStorage `session-user` |

- `token` is the one-year credential from the [tracker](../concepts/tracker.md). Its
  presence alone decides whether the app is signed in.
- `user` is the normalized [viewer](../concepts/viewer.md); read synchronously at
  launch, so there is no loading state.
- The native apps save the token in the same SecureStore entry on Android and in the
  same Keychain entry on Apple, so replacing the Expo app keeps the session. Windows
  encrypts it with DPAPI in `%LOCALAPPDATA%`. They don't persist the viewer yet, and
  sign out by themselves when AniList answers `Invalid token`; any other failure keeps
  the session.
- **Sign-out** sets both to undefined and clears the persisted user, then clears the
  [Apollo cache](apollo-cache.md). A failure to clear the cached user is logged; any
  other failure is toasted.
