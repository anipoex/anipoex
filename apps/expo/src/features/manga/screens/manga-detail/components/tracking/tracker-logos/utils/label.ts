import type { RowKind } from "@/features/trackers/utils/row-state";

export interface Site {
  name: string;
  kind: RowKind;
}

const NOTES: Partial<Record<RowKind, (name: string) => string>> = {
  waiting: (name) => `${name} waiting to send`,
  differs: (name) => `${name} has other values`,
  failed: (name) => `not sent to ${name}`,
  expired: (name) => `sign in to ${name} again`,
  "signed-out": (name) => `not signed in to ${name} on this device`,
};

/** What a screen reader says of the logos; `local` has no site as its base. */
export function logosLabel(sites: Site[], local: boolean) {
  const names = sites.map(({ name }) => name).join(" and ");
  const where = local
    ? `in the local catalog${names && ` and on ${names}`}`
    : `on ${names}`;
  const notes =
    sites.length === 2 && sites.every(({ kind }) => kind === "waiting")
      ? ["both waiting to send"]
      : sites.flatMap(({ name, kind }) => NOTES[kind]?.(name) ?? []);
  return [`Tracked ${where}`, ...notes].join(", ");
}
