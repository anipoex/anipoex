import { PARALLEL } from "@/features/trackers/definitions";

/** Stores nothing else can bring back, by the name each is persisted under. */
export const EXPORTED = [
  "settings",
  "source-matches",
  "source-manual-matches",
  "source-exclusions",
  "source-pins",
  "source-probes",
  "source-challenged",
  "prequels",
  "chapter-offsets",
  "sequel-marks",
  "sequel-details-asked",
  "tracker-links",
  "search-history",
  "extension-installs",
  "reading-positions",
  "seen-reach",
  "pending-progress",
  "download-queue",
  "downloads-paused",
  "local-catalog",
  "moved-manga",
  "sync-meta",
  "sync-state",
  "github-account",
  ...PARALLEL.flatMap(({ id }) => [`${id}-user`, `${id}-sends`, `${id}-sent`]),
];

/** Tokens, which never go in a readable file, and what is fetched again. */
export const NOT_EXPORTED = [
  "session-token",
  "github-token",
  "session-user",
  "home-fetched",
  "reading-stats",
  ...PARALLEL.flatMap(({ id }) => [`${id}-token`, `${id}-series`]),
];
