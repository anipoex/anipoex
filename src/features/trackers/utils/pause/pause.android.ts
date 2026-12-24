import { AppState } from "react-native";

/** Ends as the app leaves: off screen Android stops JS timers. */
export const pause = (ms: number) =>
  new Promise<void>((done) => {
    if (AppState.currentState !== "active") return done();
    const end = () => {
      clearTimeout(timer);
      left.remove();
      done();
    };
    const left = AppState.addEventListener("change", end);
    const timer = setTimeout(end, ms);
  });
