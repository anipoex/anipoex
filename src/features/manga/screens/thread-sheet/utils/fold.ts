/** The fold row's label. */
export const foldLabel = (count: number, open: boolean) =>
  open
    ? "Hide replies"
    : `View ${count} more ${count === 1 ? "reply" : "replies"}`;
