export interface Span {
  text: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  spoiler?: boolean;
  href?: string;
}

export type Block =
  | { kind: "paragraph" | "quote"; spans: Span[] }
  | { kind: "image"; url: string; spoiler?: boolean };

type Style = Omit<Span, "text">;

/** Earliest match wins; on a tie, the first rule. */
const INLINE: { pattern: RegExp; style: (match: RegExpExecArray) => Style }[] =
  [
    {
      pattern: /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/,
      style: (m) => ({ href: m[2] }),
    },
    { pattern: /\*\*(.+?)\*\*|__(.+?)__/, style: () => ({ bold: true }) },
    { pattern: /~~(.+?)~~/, style: () => ({ strike: true }) },
    {
      pattern: /\*(?!\s)(.+?)\*|(?<!\w)_(?!\s)(.+?)_(?!\w)/,
      style: () => ({ italic: true }),
    },
  ];

const inner = (match: RegExpExecArray) =>
  match.slice(1).find((group) => group !== undefined) ?? "";

// Closed spoilers become these marks first: a lone `~!` ("kawaii~!") stays
// text, and `~~!~` can't close one early.
const OPEN = "\uE000";
const CLOSE = "\uE001";

interface State {
  spoiler: boolean;
}

/** Plain text, its spoiler marks switching the state as they're met. */
function plain(text: string, style: Style, state: State): Span[] {
  const spans: Span[] = [];
  text.split(/([\uE000\uE001])/).forEach((part, i) => {
    if (i % 2) state.spoiler = part === OPEN;
    else if (part)
      spans.push({
        text: part,
        ...style,
        ...(state.spoiler && { spoiler: true }),
      });
  });
  return spans;
}

/** Left to right, so a spoiler mark inside a bold run is met in order. */
function spansOf(text: string, style: Style, state: State): Span[] {
  let first: { at: number; match: RegExpExecArray; style: Style } | undefined;
  for (const rule of INLINE) {
    const match = rule.pattern.exec(text);
    if (match && (!first || match.index < first.at))
      first = { at: match.index, match, style: rule.style(match) };
  }
  if (!first) return plain(text, style, state);
  const { at, match } = first;
  return [
    ...spansOf(text.slice(0, at), style, state),
    ...spansOf(inner(match), { ...style, ...first.style }, state),
    ...spansOf(text.slice(at + match[0].length), style, state),
  ];
}

// `img(url)`, `img220(url)` and `img50%(url)` are AniList's image tags.
const IMAGE = /img\d*%?\((https?:\/\/[^)\s]+)\)/i;

/**
 * AniList's forum markdown, one block per line: bold, italic, strike, links,
 * `~! spoilers !~` (which may span lines), images and `>` quotes; `~~~`
 * centering is dropped. Any other markup shows as its text.
 */
export function parseAniListMarkdown(markdown: string): Block[] {
  const blocks: Block[] = [];
  const state: State = { spoiler: false };
  for (const raw of markdown
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/~~~/g, "")
    .replace(/~!([\s\S]*?)!~/g, `${OPEN}$1${CLOSE}`)
    .split(/\r?\n/)) {
    const quote = /^\s*>\s?(.*)$/.exec(raw);
    const line = quote ? quote[1] : raw;
    let spans: Span[] = [];
    const flush = () => {
      if (spans.some((span) => span.text.trim()))
        blocks.push({ kind: quote ? "quote" : "paragraph", spans });
      spans = [];
    };
    // split() puts each image's URL at an odd index.
    line.split(IMAGE).forEach((part, i) => {
      if (!(i % 2)) {
        spans.push(...spansOf(part, {}, state));
        return;
      }
      flush();
      blocks.push({
        kind: "image",
        url: part,
        ...(state.spoiler && { spoiler: true }),
      });
    });
    flush();
  }
  return blocks;
}
