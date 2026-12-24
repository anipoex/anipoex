/** The gap a tracker asks for between two requests. */
export const pause = (ms: number) =>
  new Promise<void>((done) => setTimeout(done, ms));
