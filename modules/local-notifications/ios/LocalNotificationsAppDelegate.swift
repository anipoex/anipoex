import ExpoModulesCore
import UserNotifications

/// The notification center's delegate, set before launch ends so a tap that
/// started the app still arrives. Its deep link waits in `pending` until JS
/// listens: React Native's Linking only knows a launch URL from launchOptions.
/// Notifications that aren't ours go to the delegate it replaced.
public final class LocalNotificationsAppDelegate: ExpoAppDelegateSubscriber, UNUserNotificationCenterDelegate {
  static let urlKey = "localNotificationsURL"
  // Both only on the main queue.
  private static var pending: String?
  private static var listener: ((String) -> Void)?
  private weak var previous: UNUserNotificationCenterDelegate?

  /// Hands taps to `next` from now on, the one waiting first.
  static func observe(_ next: ((String) -> Void)?) {
    DispatchQueue.main.async {
      listener = next
      if let next, let url = pending {
        pending = nil
        next(url)
      }
    }
  }

  public func subscriberDidRegister() {
    let center = UNUserNotificationCenter.current()
    previous = center.delegate
    center.delegate = self
  }

  public func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    willPresent notification: UNNotification,
    withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
  ) {
    guard notification.request.content.userInfo[Self.urlKey] != nil else {
      if let previous, previous.responds(to: #selector(userNotificationCenter(_:willPresent:withCompletionHandler:))) {
        previous.userNotificationCenter?(center, willPresent: notification, withCompletionHandler: completionHandler)
      } else {
        completionHandler([])
      }
      return
    }
    // One banner for a burst: only its last, the one with a sound, pops up.
    let loud = notification.request.content.sound != nil
    completionHandler(loud ? [.banner, .list, .sound] : [.list])
  }

  public func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    didReceive response: UNNotificationResponse,
    withCompletionHandler completionHandler: @escaping () -> Void
  ) {
    guard let url = response.notification.request.content.userInfo[Self.urlKey] as? String else {
      if let previous, previous.responds(to: #selector(userNotificationCenter(_:didReceive:withCompletionHandler:))) {
        previous.userNotificationCenter?(center, didReceive: response, withCompletionHandler: completionHandler)
      } else {
        completionHandler()
      }
      return
    }
    DispatchQueue.main.async {
      if let listener = Self.listener { listener(url) } else { Self.pending = url }
    }
    completionHandler()
  }
}
