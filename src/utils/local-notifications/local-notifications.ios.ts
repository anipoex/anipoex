import { NativeModule, requireNativeModule } from "expo";
import { AppState, Linking } from "react-native";
import { useOpenedLinks } from "./hooks/use-opened-links";
import type {
  GroupSummary,
  LocalNotification,
  ShownNotification,
} from "./local-notifications";

declare class LocalNotificationsModule extends NativeModule<{
  onOpen: (event: { url: string }) => void;
}> {
  requestPermission(): Promise<boolean>;
  allowed(): Promise<boolean>;
  post(notification: LocalNotification): Promise<void>;
  cancel(id: string): void;
}

const native =
  requireNativeModule<LocalNotificationsModule>("LocalNotifications");

let allowed = false;
const keep = (answer: boolean) => {
  allowed = answer;
  return answer;
};

export const requestNotifications = () =>
  native
    .requestPermission()
    .catch(() => false)
    .then(keep);

export const checkNotifications = () =>
  native
    .allowed()
    .catch(() => false)
    .then(keep);

export const notificationsAllowed = () => allowed;
void checkNotifications();

export const appOnScreen = () => AppState.currentState === "active";

export const notify = (notification: LocalNotification) =>
  native.post(notification).catch(() => {});

// iOS groups a thread itself.
export const notifySummary = async (
  _group: string,
  _build: (shown: ShownNotification[]) => GroupSummary | undefined,
) => {};

export const shownNotifications = (_group: string): ShownNotification[] => [];

export const cancelNotification = (id: string) => native.cancel(id);

// The app's page, which holds its Notifications row.
export const openNotificationSettings = () => void Linking.openSettings();

export const useNotificationLinks = () => useOpenedLinks(native);
