// Here, not in src/: the packaged desktop app holds only desktop/.
const NAME = /^anipoex-[a-z-]+(\.[a-z0-9]+)?\.json$/;

/** Exact on purpose: a cloud client's conflict copy holds stale records. */
export const isSyncFileName = (name) =>
  typeof name === "string" && NAME.test(name);
