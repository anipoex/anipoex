# Shared logic

Everything the native apps know and decide, written once in Kotlin. The screens are not here: Android and Windows draw theirs with Compose ([compose-ui](../compose-ui)), Mac, iPad and iPhone with SwiftUI ([apps/apple](../../apps/apple)). They show the state this package gives them and tell it what the user did.

```mermaid
flowchart LR
  A[Android] --> C[compose-ui]
  W[Windows] --> C
  C --> S[shared]
  M[Mac, iPad, iPhone] --> S
  S --> L[(AniList)]
  S --> U[(MangaUpdates)]
  S --> E[Extension engine]
  S --> G[(GitHub gist)]
```

## What is inside

Each app creates one [`Anipoex`](src/commonMain/kotlin/com/anipoex/shared/App.kt) when it opens, and reaches the rest through it.

| Folder | What it does |
|---|---|
| `session` | Signs in and out, and remembers who you are so the app opens offline. Signing out or changing account empties the local copy of AniList. |
| `library` | Your lists: search, filters, order, how many columns fit, and the text of each card. Also what is selected, your changes to one manga or many, and the custom lists. |
| `detail` | The page of one manga, the dates your activity says you read it, and the season that follows. |
| `home` | What Home shows and in which order: what you can go on reading, what to read next, your streak, and what is popular on AniList, each asked for again only when it is old. |
| `stats` | How much you read in a week or a month against the one before, your genres of all time and what you updated last. Shares the reads with Home's streak. |
| `search` | AniList's whole catalog: the text, the filters and the order you ask for, what it finds page by page, and the last ten texts you searched for. |
| `community` | What readers say of a manga: the figures, the reviews and the discussions, with what you write in them. Kept in memory only. |
| `layout` | How the library and the open manga share the window, and what dragging the divider does. |
| `tracking` | The rules of the tracking form, such as the last chapter marking it Completed. Also the changes still waiting to be sent. |
| `trackers` | Your list on MangaUpdates: the sign-in, which series each manga is linked to, and the saves that go there once AniList has them. Waits its turn between requests, as the site asks. |
| `anilist` | The only place that talks to AniList. Keeps its answers in a local database. |
| `sources` | Where a manga is read from: finds it in one source or scans them all, numbers the chapters as AniList does, even on a page that counts on from an earlier season, and keeps them. Also searches a title you type and remembers the page you choose. From that come which source is ahead, which are left out, the one picked for you and the new chapters your library shows. |
| `reader` | A chapter while it is read: its pages, the page each manga was left at, what reaching the end saves and which chapter comes next. Also what the Continue button opens, and where each page sits in the strip on Apple. |
| `downloads` | The chapters kept to read without a connection: the queue that fetches them, where their files live and the move from one place to another, and which ones each menu would take. |
| `activity` | All that runs or waits, from the scans, the downloads, the changes not sent and the syncs, in one list with what can be done to each. It keeps nothing: it reads the others and passes on what you ask. Also what each system shows of the work that goes on outside the app. |
| `notices` | What a scan found that is news to you, as the notifications each system shows, and the page one opens when it is pressed. |
| `settings` | The pages of Settings, and in a few words what each is set to. Also the theme, and when opening the app asks for your list again. |
| `extensions` | The repositories you trust, what they list and what is installed, with the changes on their way. Also asks the extension engine for sources, manga, chapters and pages: each app hands over its own engine, as each system runs it its own way. |
| `sync` | Carries your settings, sources, scans and extensions to your other devices through a private GitHub gist, a synced folder or both. Remembers when each thing changed here, so the newest change wins, and connects to GitHub with a code. |

The few files beside `App.kt` are what several folders need, such as `Connection`, which knows whether there is a connection and says when that changes. How long ago something was is always `timeAgo`: "5m" in a row of figures, "5m ago" in a sentence and "5 minutes ago" for a screen reader.

What a list entry, a status or a tracking rule *means* is in [okf/](../../okf/index.md).

## Why the folders repeat

The same names appear once per system, but the code doesn't. Each app gets `commonMain` and the folder of its system; Android and Windows also share `javaMain`:

| Folder | Holds |
|---|---|
| `commonMain` | The logic, for every system. Almost everything is here. |
| `javaMain` | What Android and Windows do alike, since both run on Java |
| `androidMain` | The few lines only Android does differently |
| `appleMain` | The same for Mac, iPad and iPhone, and what lets Swift follow a state |
| `jvmMain` | The same for Windows, and the process that runs extensions there |
| `commonTest`, `jvmTest` | The tests |

For example, `commonMain` says "I need the cache file in this folder" (`expect fun cacheFile`), and each system answers how it opens one (`actual fun cacheFile`).

## What happens when you save a change

```mermaid
sequenceDiagram
  participant Screen
  participant Library
  participant Device
  participant AniList
  Screen->>Library: save(manga, before, after)
  Library->>Device: keep the change
  Library-->>Screen: new state, shown at once
  Library->>AniList: only the fields that changed
  AniList-->>Library: the saved entry
  Library->>Device: forget the change
```

What happens next, for a manga linked to MangaUpdates, is in [its page](../../okf/stores/mangaupdates-sends.md).

- **No connection:** the change stays on the device and is tried again in a minute, or when AniList says. Coming back to the app tries it too.
- **AniList turns it down:** if you just made it, it is undone and the screen says so. If it had been waiting, it stays until you retry or discard it.
- **The entry was deleted elsewhere:** AniList's lists are read before sending what was waiting, so an old change doesn't bring it back.

## Where new code goes

| You are adding | Put it in |
|---|---|
| A rule, an order or a text both interfaces need | `commonMain`, in its folder, with a test in `commonTest` |
| A question to AniList | A `.graphql` in `commonMain/graphql` and a function in `AniList.kt` that returns one of our types: the generated ones stay inside the package |
| Files of the app, hashes or gzip | `commonMain`, with [Okio](https://square.github.io/okio/), which Apollo already brings |
| The same small thing, with another API on each system | `expect` in `commonMain` and an `actual` per system: one in `javaMain` when Android and Windows can share it |
| Something the app has to hand over: secure storage, a folder the user picked, the engine | An interface in `commonMain`, like `TokenStore`, `Saved`, `Engine` or `Notifier` |
| A state Swift has to follow | A `watch` in `appleMain`, since Swift can't collect a flow |
| Anything drawn | Not here |

The Java that runs extensions isn't in `javaMain`: it is in [extension-runtime](../extension-runtime).

## Good to know

- Call it from the main thread. Only `Library.genres` and `Library.browse` may leave it.
- The schema is the Expo app's, [`schema.graphql`](../../apps/expo/schema.graphql).
- The build reads the AniList addresses and the AniList and GitHub client ids from `.env.local` at the repo root: see [CONTRIBUTING.md](../../CONTRIBUTING.md#-build-and-run).
- Run the tests with `moon run shared:test`.
