import { useValue } from "@legendapp/state/react";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { AppState } from "react-native";
import { settings$ } from "@/state/settings";
import {
  checkNotifications,
  notificationsAllowed,
  requestNotifications,
} from "@/utils/local-notifications";

const notifyOn = () => settings$.device.newChapterNotifications.get() !== false;

/**
 * The New chapter notifications setting, and whether the system blocks it
 * while on: checked as the screen shows, as the app comes back from system
 * settings and as it's turned on.
 */
export function useNewChapterNotifications() {
  const on = useValue(notifyOn);
  // Known at mount: a change that lands as the screen mounts never showed
  // in its Compose rows until something else redrew them.
  const [allowed, setAllowed] = useState(notificationsAllowed);
  useFocusEffect(
    useCallback(() => {
      const check = () => void checkNotifications().then(setAllowed);
      check();
      const sub = AppState.addEventListener("change", (state) => {
        if (state === "active") check();
      });
      return () => sub.remove();
    }, []),
  );
  const setOn = useCallback((next: boolean) => {
    settings$.device.newChapterNotifications.set(next);
    if (next) void requestNotifications().then(setAllowed);
  }, []);
  return { on, blocked: on && !allowed, setOn };
}
