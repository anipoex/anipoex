# Season offsets for sequels

How the app reads a sequel's chapters when a source numbers them on from the earlier season. The exact rule, with every threshold, lives in [okf/stores/season-offsets.md](../okf/stores/season-offsets.md); this page shows how the pieces fit.

## The idea

**The app counts a source's chapters the way AniList does.**

AniList numbers each season from 1. Some sources don't: they list the third season on the second season's page and keep counting, so AniList's chapter 1 is the source's Chapter 82. The app works out how many earlier chapters a page carries, the *offset*, and takes them off. With an offset of 81, the source's Chapter 82 reads as chapter 1, everywhere in the app.

Most pages need no offset. The app only looks when AniList says the manga has an earlier season.

## Where the data comes from

```mermaid
flowchart LR
    subgraph AL["AniList"]
        direction TB
        det["<b>1 · The manga</b><br/>when it started<br/>its chapters, once finished"]
        pre["<b>2 · Its earlier seasons</b><br/>up to 3 back<br/>titles, chapters, dates"]
    end
    subgraph DEV["Kept on the device, synced"]
        direction TB
        seasons[("<b>3 · Seasons</b>")]
        yours[("<b>4 · Offsets you set</b>")]
    end
    det & pre --> seasons
    seasons & yours --> offset["<b>5 · The offset</b><br/>for each source page"]

    classDef step fill:#dbe7f5,stroke:#6A8CAF,color:#141413
    classDef ask fill:#f7e8c4,stroke:#c9a13b,color:#141413
    classDef good fill:#788C5D,stroke:#5d6f47,color:#ffffff
    classDef bad fill:#D97757,stroke:#b65f42,color:#ffffff
    classDef calm fill:#ebe9e2,stroke:#87867F,color:#141413
    class det,pre calm
    class seasons,yours step
    class offset good
    style AL fill:#6a8caf1a,stroke:#6A8CAF
    style DEV fill:#78a35a1a,stroke:#788C5D
```

1. **The manga**: read from its AniList page. Its chapter count is kept only once it's finished; a running count is a guess.
2. **Its earlier seasons**: AniList's *prequel* links, followed one step at a time. A novel, an anime or a one-shot doesn't count, and neither does a "prequel" that started later (an origin story told afterwards). The chain stops at the first earlier season with no chapter count, since nothing can be counted past it.
3. **Seasons**: what 1 and 2 found, kept per manga. It syncs, so a device that never opened the manga counts the same way.
4. **Offsets you set**: from a source's *Chapter offset…*, one per source. They sync too.
5. **The offset**: worked out for each source page from 3, unless you set one in 4.

Code: `apps/expo/src/features/manga/state/season-offsets.ts`.

## How a page gets its offset

Each time a source page is read (a scan, opening the source, the offset sheet), the app decides its offset.

```mermaid
flowchart TD
    page(["A source page is read"]) --> hand{"1 · Did you set<br/>an offset?"}
    hand -->|yes| yours["<b>Your number</b><br/>Set by you"]
    hand -->|no| earlier{"2 · Earlier seasons<br/>on AniList?"}
    earlier -->|no| none["<b>Read as is</b><br/>no earlier season to count"]
    earlier -->|yes| count{"3 · Does AniList<br/>give a count?"}
    count -->|no| cant["<b>AniList can't tell</b><br/>see the next chart"]
    count -->|yes| weigh["<b>4 · Try each start</b><br/>keep the closest fit"]
    weigh -->|"a later start<br/>is clearly closer"| on["<b>Counts on from 81</b><br/>numbering continues"]
    weigh -->|"it ends where<br/>a season ended"| own["<b>The earlier season's page</b><br/>this page ends where it does"]
    weigh -->|"starting at 1 fits"| asis["<b>Read as is</b><br/>numbering starts at 1"]
    weigh -->|"nothing fits<br/>a running season"| cant

    classDef step fill:#dbe7f5,stroke:#6A8CAF,color:#141413
    classDef ask fill:#f7e8c4,stroke:#c9a13b,color:#141413
    classDef good fill:#788C5D,stroke:#5d6f47,color:#ffffff
    classDef bad fill:#D97757,stroke:#b65f42,color:#ffffff
    classDef calm fill:#ebe9e2,stroke:#87867F,color:#141413
    class page,weigh,yours calm
    class hand,earlier,count ask
    class none,asis good
    class on step
    class own bad
    class cant ask
```

Green is read as is, blue counts on, orange is dropped, yellow is not settled yet.

1. **Did you set an offset?** Yours always wins, 0 included. *Use automatic* in the sheet gives the choice back to the app.
2. **Earlier seasons on AniList?** No earlier season means nothing to take off.
3. **Does AniList give a count?** How many chapters this season should have by now. A finished season gives its final count. A running one gives a guess: the time since it began, at the earlier season's own pace (a long break between seasons doesn't count). With no dates there's no count.
4. **Try each start**: the page could start at 1, or after each earlier season (after 81, or after 81 + 40 with two). The app keeps the start that leaves the page closest to AniList's count.
   - **Counts on from 81**: a later start leaves the page clearly closer to the count than starting at 1. "Clearly" means about 10% closer for a finished season, and half again for a running one, whose count is only a guess. The source sheet then says "This season starts at chapter 82".
   - **The earlier season's page**: the page ends where an earlier season ended, or a few chapters short of it (5%), and that fits better. When both fit about as well, the page's title decides: under the earlier season's title, it's that season's page. For a finished season, only if the page also ends closer to where the earlier season ended than to its own count. The source becomes *no match* and stops being the pick. A source you picked by hand, or whose offset you set, stays.
   - **Read as is**: starting at 1 fits. A page with no whole chapter numbers is read as is too.
   - **AniList can't tell**: a running season's guess that even starting at 1 misses by more than 3×. Twelve days into a season, a page of 30 chapters fits no count.

## When AniList can't tell

With no count, or a guess that fits nothing, the page's own numbers and title decide.

```mermaid
flowchart TD
    start(["AniList can't tell"]) --> past{"1 · Does the page start<br/>after a season ended?"}
    past -->|yes| after["<b>Counts on from that season</b><br/>this page starts after it"]
    past -->|no| titled{"2 · Does it carry an<br/>earlier season's title?"}
    titled -->|yes| title["<b>Counts on from that season</b><br/>this page carries its title"]
    titled -->|no| unsure["<b>3 · Starts at 1, unsure</b><br/>AniList can't tell yet"]

    classDef step fill:#dbe7f5,stroke:#6A8CAF,color:#141413
    classDef ask fill:#f7e8c4,stroke:#c9a13b,color:#141413
    classDef good fill:#788C5D,stroke:#5d6f47,color:#ffffff
    classDef bad fill:#D97757,stroke:#b65f42,color:#ffffff
    classDef calm fill:#ebe9e2,stroke:#87867F,color:#141413
    class start calm
    class past,titled ask
    class after,title step
    class unsure ask
```

1. **Does the page start after a season ended?** A page that begins at Chapter 82, after a season of 81, counts on from 81.
2. **Does it carry an earlier season's title?** Compared the way a title search matches, an edition tag aside. Not when the page ends short of a running season's guess: that's more likely a source that's behind.
3. **Starts at 1, unsure**: nothing tells. The page is read as is and marked unsure. While another source that AniList could place has matched, an unsure one counts for nothing: no pick, no `+N`, no switch-source hint, no new-chapter notification.

## What the offset drives

Every number the app reads from a source goes through the offset.

```mermaid
flowchart LR
    off(["Offset 81"])
    subgraph READ["What you read"]
        direction TB
        rows["<b>1 · Chapter rows</b>"]
        prog["<b>2 · Progress</b>"]
        dl["<b>3 · Downloads</b>"]
    end
    subgraph PICK["What the app decides"]
        direction TB
        picks["<b>4 · Picks and +N</b>"]
        notes["<b>5 · New-chapter notifications</b>"]
        nomatch["<b>6 · No match</b>"]
    end
    off --> rows & prog & dl
    off --> picks & notes & nomatch

    classDef step fill:#dbe7f5,stroke:#6A8CAF,color:#141413
    classDef ask fill:#f7e8c4,stroke:#c9a13b,color:#141413
    classDef good fill:#788C5D,stroke:#5d6f47,color:#ffffff
    classDef bad fill:#D97757,stroke:#b65f42,color:#ffffff
    classDef calm fill:#ebe9e2,stroke:#87867F,color:#141413
    class off calm
    class rows,prog,dl,picks,notes step
    class nomatch bad
    style READ fill:#78a35a1a,stroke:#788C5D
    style PICK fill:#6a8caf1a,stroke:#6A8CAF
```

1. **Chapter rows**: a renumbered row shows "c.1 on AniList" beside the source's own name. The earlier season's chapters, a .5 extra between seasons or a prologue go in a closed *Earlier seasons* group: shown read, never counted, never continued from.
2. **Progress**: Continue, the reader's title, the progress it saves and Home's continue reading all use AniList's number.
3. **Downloads**: *Download all*, what counts as missing and Next skip the earlier season's chapters. Opening one saves no reading position.
4. **Picks and `+N`**: a scan stores each source's result with the offset it was counted with. A result counted with no offset (an older build) or with another offset than the one you set reads *not scanned* until the source is read again. When the offset changes, the app renumbers a result from the chapters it stored, but only when they give back exactly the same numbers.
5. **New-chapter notifications**: a source whose offset changed since its last scan posts none: a lower offset raises every number with no new chapter. If any offset of the manga changed during the scan, it posts none at all.
6. **No match**: a page that holds only the earlier season's chapters isn't kept. Its row says "only earlier seasons", and the sheet "Nothing here is this season yet."

## Examples

In every example the earlier season, "Season One", has 81 chapters.

| Case | The page | AniList says | The app decides | You see |
|---|---|---|---|---|
| **Continued page** | Chapters 1 to 102 | Finished, 21 chapters | Counting from 81 leaves 21, a perfect fit. Counting from 1 leaves 102, five times too many. | Counts on from 81: "numbering continues from Season One (81 chapters)", "This season starts at chapter 82" |
| **Restarted page** | Chapters 1 to 121 | Finished, 121 chapters | Counting from 1 leaves 121, a perfect fit. Counting from 81 leaves 40, a third of it. | Read as is: "numbering starts at 1 here" |
| **Earlier season's page** | Chapters 1 to 81 | Started 12 days ago, about 1 chapter so far | The page ends exactly where Season One did. Counting from 1 would give 81 chapters to a season that has about 1. | No match, the source is dropped: "only earlier seasons" |
| **Source behind** | Chapters 1 to 15, under Season One's title | Running, about 61 chapters by now | Counting from 1 leaves 15, a quarter of the count: too far off to trust. The page doesn't start after 81, and it ends short of the count, so the title doesn't decide. | Unsure, read as is: "AniList can't tell yet, so numbering starts at 1 here" |
| **Close call** | Chapters 1 to 78, under Season One's title | Finished, 78 chapters | The page ends a few chapters short of 81, so it could be Season One's. But it ends exactly at its own season's count, closer than to 81. | Read as is: "numbering starts at 1 here" |
| **Stale synced result** | A result another device stored | Earlier seasons known | It was counted before results kept their offset, or with another offset than the one you set. | *Not scanned*: out of picks and `+N` until this device reads the source |

In the close call, a season of 85 instead of 78 changes the answer: the page fits both counts about as well, so the title decides, and under Season One's title it's Season One's page.

### A sequel on its own AniList entry

Some sequels get their own AniList entry, and sources give them their own page that starts at Chapter 1. AniList links the original as a prequel, so the app weighs every page it finds. Say the original finished with 201 chapters over about five years, and the sequel began a little over two years ago: AniList's count is about 90. Its sources list 74.

- **Its own page, chapters 1 to 74**, under either title: 74 is close enough to 90. Read as is.
- **The original's page, chapters 1 to 201**, found by searching the original's title: it ends where the original ended, and 201 is more than twice the count. The original's page: no match, dropped, whatever its title.
- **A page that kept counting, chapters 1 to 275** (or 202 to 275): counting from 201 leaves 74, near 90; counting from 1 leaves 275, three times too many. Counts on from 201.
- **Its own page far behind, chapters 1 to 20**: more than 3× short of 90, and too short for the title to count. Unsure, read as is.

If AniList linked the original another way (a side story, an alternative version), nothing counts as an earlier season: every page is read as is and the original's title is never searched.

## Fixing a wrong offset

Choose *Chapter offset…* in the menu on the source's name at the top of the manga, or in a source's menu in the source list. The sheet shows the number and why the app chose it ("Automatic: …"). Change it and it's yours on every device; *Use automatic* gives it back to the app. Both menus offer it on a matched source, for any manga with an earlier season or a source that already has an offset.

## Known limits

- **A shared title near the end of the earlier season.** On a running season, a sequel's page under the series' shared title that ends a few chapters short of where the earlier season ended reads as the earlier season's page, and the source is dropped. Set its offset by hand to bring it back.
- **Three seasons back.** The app follows at most three earlier seasons, and stops at one with no chapter count.
- **Upload dates say nothing.** Sources re-upload whole lists at once, so dates never help.
