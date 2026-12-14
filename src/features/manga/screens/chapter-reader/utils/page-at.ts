/** The page under the list's top edge, from 1, and how far down it (0–0.99). */
export function pageAt(
  scroll: number,
  count: number,
  positionAt: (index: number) => number | undefined,
  sizeAt: (index: number) => number | undefined,
) {
  // Only a drawn page has a size; the list places the rest by its estimate,
  // and none past its window yet (NaN stops the walk there).
  const top = (i: number) => positionAt(i) ?? Number.NaN;
  const end = (i: number) =>
    i < count - 1 ? top(i + 1) : top(i) + (sizeAt(i) ?? 0);
  let index = 0;
  while (index < count - 1 && end(index) <= scroll) index++;
  const size = end(index) - top(index);
  const into = size > 0 ? (scroll - top(index)) / size : 0;
  return {
    page: index + 1,
    offset: Math.round(Math.min(Math.max(into, 0), 0.99) * 100) / 100,
  };
}
