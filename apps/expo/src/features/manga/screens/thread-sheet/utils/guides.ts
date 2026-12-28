import {
  ELBOW_Y,
  INDENT,
  LINE,
  lineX,
  REPLY_AVATAR,
  ROOT_AVATAR,
  ROW_TOP,
} from "../constants";

/** A piece of a row's thread lines; `fill` runs from `y` to the row's foot. */
export interface Segment {
  x: number;
  y: number;
  width: number;
  height: number | "fill";
}

/**
 * The lines a row draws for itself, so they survive recycling: ancestors'
 * lines that run on (`guides`, one "1" or "0" per level), the elbow into its
 * avatar, and the start of its replies' line when `opens`.
 */
export function guideSegments(
  indent: number,
  guides: string,
  opens: boolean,
): Segment[] {
  const segments: Segment[] = [];
  for (let level = 0; level < indent; level++) {
    const x = lineX(level) - LINE / 2;
    const runsOn = guides[level] === "1";
    if (level < indent - 1) {
      if (runsOn) segments.push({ x, y: 0, width: LINE, height: "fill" });
      continue;
    }
    segments.push(
      { x, y: 0, width: LINE, height: runsOn ? "fill" : ELBOW_Y + LINE / 2 },
      {
        x,
        y: ELBOW_Y - LINE / 2,
        width: indent * INDENT - x,
        height: LINE,
      },
    );
  }
  if (opens)
    segments.push({
      x: lineX(indent) - LINE / 2,
      y: ROW_TOP + (indent === 0 ? ROOT_AVATAR : REPLY_AVATAR),
      width: LINE,
      height: "fill",
    });
  return segments;
}
