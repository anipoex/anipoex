---
type: Persisted Store
title: Pending entries
description: Every change to an AniList list entry, kept on the device per manga until AniList has it.
resource: ../../apps/expo/src/features/manga/state/pending-entries.ts
tags: [tracking, offline, persistence]
generated: { by: claude-code, at: 2026-11-16T00:00:00Z }
---

Key `pending-progress` (the name it had when it only held reading progress): a record by
AniList media id of what was changed on that manga's entry and AniList hasn't confirmed yet.
Every change is written here first and sent from here, so closing the app in the middle of a
save, or losing the connection, never loses it. One record holds, any of:

- the reader's **progress**, and the status that came with it (kept but not sent: the
  rules set the status when it is sent);
- **hand edits**: the fields of the tracking sheet the user changed (status, progress,
  score, dates, custom lists), only those; the lists as the whole set picked;
- a **removal** from the list;
- whether its status came from a **batch** (the manga list's select mode), whose
  [tracking rules](../concepts/tracking-rules.md) run when it is sent;
- the AniList entry it changes (none for a manga **added offline**), what the cache showed
  before the first change (to put back), when it was written and the last send error.

Default empty. Stays on the device; it is not synced.

- **Batches**: select mode's Status, Lists and Remove go through here online too, one
  entry per manga, so they wait out AniList's rate limit (sending again once its wait
  ends, nothing dropped) and survive going offline. A
  status set by hand later replaces the batch's and its rules.
- **A save on screen** (the tracking sheet, the reader, Add to Planning and their Undo) goes
  out at once. When the entry is on the list and loaded, it is compared with the loaded one,
  so it takes one request. An add, and anything sent later, reads AniList first.
- **Kept for later**: with no connection, or during AniList's rate limit wait, nothing is
  tried and the change waits. One that gets no answer, or a rate limit or server error,
  waits too.
- **Refused by AniList**: a save on screen says so and puts back what AniList has. The
  reader's stays as not sent, and so does one made over a change that was already waiting.
- **Not through here**: moving a manga to AniList, linking a series keeping its site's data,
  and deleting a custom list, which go on only once AniList has confirmed.
- **Shown at once**: a kept edit, removal or read is written to the cache, so the entry,
  its list, the counts and the unread badges show it before it is sent. Shown progress is the higher of
  AniList's and the pending one; a progress set by hand is shown as it is.
- **At launch**: what waits is shown again over the saved copy of the lists, which can be a
  moment older when the app was killed, and then sent. A change kept without `before` is only
  sent: Discard couldn't put the old value back.
- **Reader's progress**: the higher wins, and a lower one never replaces the kept one.
  Over a progress set by hand it only raises that one. Reading a manga queued for removal
  cancels the removal.
- **Hand edits** merge over earlier ones, field by field. A progress set by hand replaces
  the reader's.
- **Removal**: drops whatever was queued for the manga; the entry stays in the cache to
  be put back.
- **Added offline**: a manga with no entry gets one with a status (Reading if the form
  had none) and keeps the form until sent.
- **Added again after a removal**: the edits start from a fresh entry (progress 0,
  score 0, no dates), so the removed entry's fields don't carry over. The record forgets the
  removed entry too: if the removal reaches AniList first, a new entry is created.
- **Undo**: the reader's notice for a kept save says "Saved on this device" and offers
  Undo, which puts back what that manga held before the keep (an earlier entry, or none)
  without calling AniList. If it was changed since, Undo leaves it alone. If it was sent,
  Undo is one more change, kept and sent like the rest.
- **Sent later**, while signed in and online: at launch, when the app comes back to the
  foreground, when the connection returns and a moment after any answer from AniList.
  Each entry goes in turn, over AniList's entry as it is now, never a copy saved on the
  device, so a change made elsewhere stays:
  - edited fields win and the rest keep AniList's values;
  - kept custom lists go out without any the account no longer has;
  - a batch's status runs its tracking rules over AniList's entry first, and the fields
    edited by hand go over those;
  - the reader's progress is sent only past AniList's, with the
    [tracking rules](../concepts/tracking-rules.md), which set the status: a pause made
    elsewhere stays;
  - nothing is sent when AniList already has it, so progress never goes down;
  - a removal deletes the entry; if it is already gone, nothing is sent;
  - an entry deleted elsewhere drops the edits, unless it was added offline, which is
    created again.
- **A save just made** isn't shown as waiting while its first send is out: the badge, Activity,
  the detail's AniList mark and the history count it only once it has to wait.
- **During a send**: one request at a time per manga. What the user writes meanwhile stays
  on screen and goes out right after, as one change over AniList's answer, without reading
  it again; Discard then puts back that answer.
- **Offline**: a dropped connection keeps the entry and stops the run. Any other failure
  keeps it with the error message and goes on to the next.
- **Turned down**: an entry with an error is not sent again until Retry clears it, or
  the user changes that manga again. Settings › Activity (To send) lists these under "Not sent",
  with Retry and Discard.
- **Discard** drops the entry and puts the cache back to what it showed before the first
  change.
- **Signing out** empties it: the next account must not receive this one's changes.

## In the native apps

The same idea with a smaller record, under `pending.<AniList user id>`: the edited fields,
a removal, whether it creates the entry and whether AniList refused it. The lists on
screen are AniList's last answer with these changes over it, so dropping a change is enough
to undo it. `before` only keeps the title, status, progress and score AniList had at the first
change: when an answer is lost and AniList turns out to have it, the
[MangaUpdates send](mangaupdates-sends.md) is queued from it.

- **Sent** at once, one manga at a time. With no answer it waits a minute, or the time
  AniList asks for, and also goes out when the app opens or comes back to the front. What
  is sent later asks for the library first, so an entry deleted elsewhere drops its edits.
- **Refused** on its first try: said and dropped. One that had already waited stays:
  Activity lists it, and there and on the manga's page it has Retry and Discard. The number on
  Settings is how many changes wait, refused or not, plus one while the gist sync has something to
  send. As above, a save just made counts only once its first send fails; a batch counts from the start.
- **Batches**: select mode writes all its manga at once, with the
  [tracking rules](../concepts/tracking-rules.md) already applied, and sends them one by
  one. A refused one stays and waits in Activity, even on its first try.
- **Custom lists**: a rename or delete on its way is kept apart, under
  `relisting.<AniList user id>`, with the lists of each manga a delete moves. Once AniList's
  names say it happened, the waiting changes speak of the lists as they are now, and those
  manga get a change that sends their lists even if AniList seems to have them already.
  Until then nothing else goes out, and discarding one of those changes gives up the user's
  part but still sends the lists.
- **Signing out** keeps it for that account, which finds it on signing in again; no other
  account sees or sends it.
- **The reader's progress** is kept apart from the edited fields, with the day it was read, and goes
  over AniList's entry when it is sent: it only ever raises the progress, and the status and dates
  come from the [tracking rules](../concepts/tracking-rules.md) then. A progress set by hand replaces
  it, and after a status picked by hand it no longer completes the entry. Refused, it waits in
  Settings. Undo is one more change.
- Not there yet: adding manga with no AniList id.
