import { NativeModule, requireNativeModule } from "expo";
import { AppState, PermissionsAndroid, Platform } from "react-native";
import { notificationLimiter } from "../widget-updates";
import { useOpenedLinks } from "./hooks/use-opened-links";
import type {
  GroupSummary,
  LocalNotification,
  ShownNotification,
} from "./local-notifications";

declare class LocalNotificationsModule extends NativeModule<{
  onOpen: (event: { url: string }) => void;
}> {
  allowed(): boolean;
  post(notification: LocalNotification): Promise<void>;
  postSummary(summary: GroupSummary): Promise<void>;
  shown(group: string): ShownNotification[];
  cancel(id: string): void;
  cancelSummary(group: string): void;
  openSettings(): void;
}

const native =
  requireNativeModule<LocalNotificationsModule>("LocalNotifications");

export async function requestNotifications() {
  if ((Platform.Version as number) >= 33)
    await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    ).catch(() => null);
  return native.allowed();
}

export const checkNotifications = async () => native.allowed();

// Asked as it's read: the check is synchronous here.
export const notificationsAllowed = () => native.allowed();

export const appOnScreen = () => AppState.currentState === "active";

// Android sheds an app's posts past ~5 a second, the scans' own included.
const paced = (send: () => Promise<void>) =>
  new Promise<void>((resolve) =>
    notificationLimiter.run(() => send().finally(resolve)),
  );

// Android lists a cancelled notification for a moment after the call.
const cancelled = new Set<string>();

export const notify = (notification: LocalNotification) =>
  paced(() => {
    // As it's sent: a clear while it waited didn't reach it.
    cancelled.delete(notification.id);
    return native.post(notification);
  }).catch(() => {});

export const shownNotifications = (group: string) =>
  native.shown(group).filter((n) => !cancelled.has(n.id));

export const notifySummary = (
  group: string,
  build: (shown: ShownNotification[]) => GroupSummary | undefined,
) =>
  paced(async () => {
    const summary = build(shownNotifications(group));
    if (summary) await native.postSummary(summary);
    else native.cancelSummary(group);
  }).catch(() => {});

export const cancelNotification = (id: string) => {
  cancelled.add(id);
  native.cancel(id);
};

export const openNotificationSettings = () => native.openSettings();

export const useNotificationLinks = () => useOpenedLinks(native);
