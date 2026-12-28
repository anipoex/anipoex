export interface LikeState {
  liked: boolean;
  count: number;
}

interface Held {
  /** What AniList last said. */
  server: LikeState;
  want: boolean;
  timer?: ReturnType<typeof setTimeout>;
  flying: boolean;
}

/**
 * Likes shown per tap, sent once taps pause: AniList's like only flips, so an
 * even count sends nothing, and a failure puts back what AniList last said.
 */
export function likeBatcher({
  delay,
  send,
  show,
  failed,
}: {
  delay: number;
  /** Flips the like on AniList and gives what it now says. */
  send: (key: string) => Promise<LikeState>;
  show: (key: string, state: LikeState) => void;
  failed: (key: string, error: unknown) => void;
}) {
  const held = new Map<string, Held>();

  const shown = ({ server, want }: Held): LikeState => ({
    liked: want,
    count: server.count + (want === server.liked ? 0 : want ? 1 : -1),
  });

  const fire = async (key: string) => {
    const entry = held.get(key);
    // One in flight: it checks again when it lands.
    if (!entry || entry.flying) return;
    if (entry.want === entry.server.liked) {
      held.delete(key);
      return;
    }
    entry.flying = true;
    try {
      entry.server = await send(key);
    } catch (error) {
      held.delete(key);
      show(key, entry.server);
      failed(key, error);
      return;
    }
    entry.flying = false;
    show(key, shown(entry));
    // Taps while it flew: a pending timer sends what they left.
    if (entry.timer !== undefined) return;
    if (entry.want !== entry.server.liked) return void fire(key);
    held.delete(key);
  };

  return {
    /** `current` is what the like shows now, read only on a first tap. */
    tap(key: string, current: LikeState) {
      const entry = held.get(key) ?? {
        server: current,
        want: current.liked,
        flying: false,
      };
      entry.want = !entry.want;
      held.set(key, entry);
      show(key, shown(entry));
      clearTimeout(entry.timer);
      entry.timer = setTimeout(() => {
        entry.timer = undefined;
        void fire(key);
      }, delay);
    },
  };
}
