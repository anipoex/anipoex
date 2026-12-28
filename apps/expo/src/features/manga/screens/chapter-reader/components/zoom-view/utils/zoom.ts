export const MAX_SCALE = 3;

export const clamp = (value: number, min: number, max: number) => {
  "worklet";
  return Math.min(max, Math.max(min, value));
};

/**
 * What a double tap zooms to: the next whole scale, then back to 1x. A pinch
 * that stopped just short of one counts as there.
 */
export const nextScale = (scale: number) => {
  const next = Math.floor(scale + 0.1) + 1;
  return next > MAX_SCALE ? 1 : next;
};

/**
 * A point at `local` shows at `scale × local + translateX` across and
 * `scale × local` down; vertically the list scrolls, keeping native momentum.
 */
export interface Zoom {
  scale: number;
  translateX: number;
  /** The list's scroll offset, in its own (unscaled) pixels. */
  scroll: number;
}

/** The pinch point: x in the unscaled viewport, y in the list's content. */
export interface PinchAnchor {
  scale: number;
  x: number;
  y: number;
}

export function pinchAnchor(
  { scale, translateX, scroll }: Zoom,
  focalX: number,
  focalY: number,
): PinchAnchor {
  "worklet";
  return {
    scale,
    x: (focalX - translateX) / scale,
    y: scroll + focalY / scale,
  };
}

/**
 * The zoom after a pinch of `factor` from `anchor`, with its point under the
 * fingers at (`focalX`, `focalY`).
 */
export function pinchTo(
  anchor: PinchAnchor,
  {
    factor,
    focalX,
    focalY,
    width,
    maxScroll,
  }: {
    factor: number;
    focalX: number;
    focalY: number;
    width: number;
    maxScroll: number;
  },
): Zoom {
  "worklet";
  const scale = clamp(anchor.scale * factor, 1, MAX_SCALE);
  return {
    scale,
    translateX: clamp(focalX - scale * anchor.x, (1 - scale) * width, 0),
    scroll: clamp(anchor.y - focalY / scale, 0, maxScroll),
  };
}
