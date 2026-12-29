---
type: Persisted Store
title: Extension repos
description: The repos the user added to install extensions from; the app ships with none.
resource: ../../apps/expo/src/features/extensions/state/repos.ts
tags: [extensions, preferences, persistence]
generated: { by: claude-code/claude-sonnet-5-5, at: 2026-10-18T00:00:00Z }
---

Section `extensions.repos` of [settings](settings.md): the list of repos [extensions](../concepts/extension.md) come from.

| Field | Meaning |
|---|---|
| `baseUrl` | The folder that holds the repo's index; where a legacy repo's `index.min.json` and APKs live. |
| `name` | The repo's own name, read when it was added. |
| `signingKey` | The key the repo's APKs must be signed with (lowercase); the user accepts it when adding the repo. |
| `indexUrl` | The file the repo was read from: a v2 store's index, or a legacy repo's `repo.json`. The repo's identity: a second repo with the same one is ignored, and two stores in one folder stay apart. |
| `legacy` | Whether it is a legacy repo (`repo.json` + `index.min.json`) rather than a v2 store. |
| `extensionListUrl` | A v2 store's separate extension list, when it has one. |
| `website` | The repo's own site, when it names an http(s) one: a legacy repo's `meta.website`, a v2 store's `contact.website`. A repo saved before it existed has none until it is added again. |

- **Default**: empty. The app ships with no repo; the user adds each one by its URL.
- **Adding** a repo reads it first (an address that isn't a repo, or isn't `https`, is
  rejected: over plain http someone on the network could swap in their own key), then asks
  the user to trust its signing key: its extensions run inside the app.
- **Formats**: see [repository formats](../concepts/extension.md#repository-formats).
- A repo saved before `indexUrl` and `legacy` existed is read as a legacy repo whose
  `indexUrl` is `<baseUrl>/repo.json`; it is rewritten on the next save.
- **Removing** a repo asks first, and only stops listing what it offers; an extension
  already installed from it stays installed.
- Signing out of AniList does not touch it: the repos belong to the device, not the account.
- **In the native apps** the same fields are kept under the key `extensions`, as
  `{ repos: [...] }`: the shape of the Expo app's section. They don't sync yet.
