/**
 * What a keystroke sends: nothing below `min`, so typing 2015 into a field
 * from 1940 passes through "2"; past `max`, `max`, since more digits only add.
 */
export function typedValue(text: string, min: number, max: number) {
  const typed = Number.parseInt(text, 10);
  if (!(typed >= min)) return undefined;
  return Math.min(typed, max);
}

/** The value once the field is done: the typed number clamped, or `value`. */
export function finalValue(
  text: string,
  value: number,
  min: number,
  max: number,
) {
  const typed = Number.parseInt(text, 10);
  return Number.isNaN(typed) ? value : Math.min(Math.max(typed, min), max);
}
