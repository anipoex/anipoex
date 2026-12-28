---
type: Persisted Store
title: Moved manga
description: The moves this device has carried its own per-manga data for, by the manga's old key.
resource: ../../apps/expo/src/features/local-catalog/state/move-data.ts
tags: [persistence, local-catalog]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-23T00:00:00Z }
---

Key `moved-manga`: `{ [oldKey]: true }`. Device only, never synced.

The device that moves a manga takes all its data from the old key to the new one: its
source pick and manual matches, offsets and prequels, exclusions, pins and probes,
reading position and sequel marks (all synced, so the change reaches other devices as
any edit), plus what stays on the device. Every other device, once it reads the move
in the [local catalog](local-catalog.md), takes only what stays on it: its
[seen reach](seen-reach.md), stored chapter lists, queued downloads (a running one is
paused, moved and queued again) and the downloaded files, whose manga folder is renamed
for the new key. Records it kept to itself under the old key (an automatic source pick)
start over. What the new key already has stays; a queued chapter it already has is
dropped. A file that can't be copied (a cloud placeholder) stays under the old folder;
a move that can't list the downloads, or meets a downloads-folder move, runs again
later. A key leaves this map once its tombstone is gone.
