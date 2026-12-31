---
type: GraphQL Query
title: Prequels
description: A prequel's own relations, to follow a manga's prequels past the nearest one.
resource: ../../apps/expo/src/features/manga/graphql/manga-detail.gql
tags: [manga, sources]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-02T00:00:00Z }
---

```graphql
query Prequels($id: Int!) {
  Media(id: $id, type: MANGA) { id ...MangaPrequels }
}
```

- **Returns** the manga's relations, each with its type, format, chapters, status, smallest
  cover, titles and start and end dates (a prequel that started after the one it precedes is a spin-off, skipped; its
  run from start to end sets the pace a sequel is expected to keep): the
  same selection [MangaDetail](manga-detail.md) brings for the manga itself.
- Asked once for each prequel kept, the nearest included, for that prequel's own prequel,
  up to the third (so two requests at most); none past a prequel with no chapter total, where
  the chain stops. Cache first, so a chain already seen asks nothing. Its answer goes to
  [season offsets](../stores/season-offsets.md). No toast on failure: the record stays as it
  was.
- One step at a time, not nested: three nested levels score 175 of AniList's 500, but every
  detail would carry each relation's relations twice over.
- Also asked, cache first, for a finished manga's sequel when a source runs past that
  sequel's total too, to find the season after it ([next seasons](../stores/next-seasons.md)):
  only from the open detail, one step per sequel passed, three at most. Home and the
  scan's notice never ask: they read what is cached.

The native apps ask it the same way for a manga's prequels and for a sequel's own sequel from
the open detail. Their Home asks too: at most three finished manga each time the app runs, those
whose sources go on past the end and whose page was never opened, since no scan asks for them.
