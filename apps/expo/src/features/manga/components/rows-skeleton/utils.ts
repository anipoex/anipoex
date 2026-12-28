/** Body lines under a row's name: a thread's opening post runs longer. */
export const lineCount = (row: number, post?: boolean) =>
  post && row === 0 ? 4 : 2;

/** 0 … n - 1, for placeholder rows that never reorder. */
export const range = (n: number) => Array.from({ length: n }, (_, i) => i);
