export const CELL = 24;
export const GAP = 4;
export const WEEKDAY_AXIS = 32;
/** panelui's chart axes stop growing their labels here. */
export const MAX_AXIS_SCALE = 1.353;

/** Where the ring over day `index` (0 is the oldest Monday) sits. */
export const ringAt = (index: number, axis = WEEKDAY_AXIS) => ({
  left: axis + Math.floor(index / 7) * (CELL + GAP),
  top: (index % 7) * (CELL + GAP),
  width: CELL,
  height: CELL,
});
