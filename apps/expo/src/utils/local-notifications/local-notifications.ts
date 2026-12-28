export interface LocalNotification {
  /** Posting again with the same id replaces it. */
  id: string;
  title: string;
  body: string;
  /** The image's file uri, shown beside the text. */
  image?: string;
  /** The deep link a tap opens. */
  url: string;
  group: string;
  /**
   * Its place in the group, top first.
   * @platform android
   */
  sortKey: string;
  /** Posted without sound or vibration. */
  silent: boolean;
}

/**
 * The line over a group's notifications.
 * @platform android
 */
export interface GroupSummary {
  group: string;
  title: string;
  body: string;
  url: string;
}

/** A notification of a group still showing. */
export interface ShownNotification {
  id: string;
  title: string;
  sortKey: string;
}

/** Asks once for permission to notify; whether notifications may show. */
export const requestNotifications = async () => false;

/** Whether notifications may show now, as system settings say. */
export const checkNotifications = async () => false;

/** The last answer of `checkNotifications`, for a first render. */
export const notificationsAllowed = () => false;

/** Whether the app is in the foreground, where its own screens show a result. */
export const appOnScreen = () => false;

export const notify = async (_notification: LocalNotification) => {};

/**
 * Posts the group's summary, or clears it when `build` gives none. It's built
 * from what shows as it's sent, after the posts and cancels queued before it.
 * @platform android
 */
export const notifySummary = async (
  _group: string,
  _build: (shown: ShownNotification[]) => GroupSummary | undefined,
) => {};

/**
 * The group's notifications still showing, summary aside.
 * @platform android
 */
export const shownNotifications = (_group: string): ShownNotification[] => [];

export const cancelNotification = (_id: string) => {};

/** Opens the system settings where the app's notifications are turned on. */
export const openNotificationSettings = () => {};

/**
 * Opens the deep link of a tapped notification, the one that launched the
 * app included; call once at the root.
 * @platform ios
 * @platform android
 */
export const useNotificationLinks = () => {};
