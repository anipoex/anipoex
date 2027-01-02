import Shared
import SwiftUI
import UserNotifications

private let link = "link"

/// The system's notifications, which it groups by thread.
@MainActor
final class Notifications: NSObject, @preconcurrency Notifier, UNUserNotificationCenterDelegate {
  /// Set as the app starts, before the system hands over the one that opened it.
  var open: (String) -> Void = { _ in }
  private let center = UNUserNotificationCenter.current()

  override init() {
    super.init()
    center.delegate = self
  }

  var perManga: Bool { true }

  func ask(then: @escaping (KotlinBoolean) -> Void) {
    nonisolated(unsafe) let then = then
    center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
      DispatchQueue.main.async { then(KotlinBoolean(bool: granted)) }
    }
  }

  func check(then: @escaping (KotlinBoolean) -> Void) {
    nonisolated(unsafe) let then = then
    center.getNotificationSettings { settings in
      let allowed = [.authorized, .provisional].contains(settings.authorizationStatus)
      DispatchQueue.main.async { then(KotlinBoolean(bool: allowed)) }
    }
  }

  func show(notices: [Notice], then: @escaping () -> Void) {
    #if os(iOS)
      // The scan of one manga is over by now, and its time off screen with it.
      let time = BriefTime()
    #endif
    Task {
      // One by one, so that the newest ends on top.
      for notice in notices { await show(notice) }
      then()
      #if os(iOS)
        time.end()
      #endif
    }
  }

  private func show(_ notice: Notice) async {
    let content = content(notice.title, notice.body, link: notice.link)
    content.threadIdentifier = "new-chapters"
    content.sound = notice.loud ? .default : nil
    content.interruptionLevel = notice.loud ? .active : .passive
    if let cover = notice.cover, let file = await coverFile(cover),
      let picture = try? UNNotificationAttachment(identifier: "cover", url: file)
    {
      content.attachments = [picture]
    }
    try? await center.add(UNNotificationRequest(identifier: notice.id, content: content, trigger: nil))
  }

  func clear(id: String) { center.removeDeliveredNotifications(withIdentifiers: [id]) }

  func ended(work: Work, text: String) {
    let content = content(work.ended, text, link: work.link)
    center.add(UNNotificationRequest(identifier: "ended-\(work.name)", content: content, trigger: nil))
  }

  private func content(_ title: String, _ body: String, link address: String) -> UNMutableNotificationContent {
    let content = UNMutableNotificationContent()
    content.title = title
    content.body = body
    content.userInfo = [link: address]
    return content
  }

  func openSettings() {
    #if os(macOS)
      let page =
        "x-apple.systempreferences:com.apple.Notifications-Settings.extension?id=\(Bundle.main.bundleIdentifier!)"
      NSWorkspace.shared.open(URL(string: page)!)
    #else
      UIApplication.shared.open(URL(string: UIApplication.openNotificationSettingsURLString)!)
    #endif
  }

  nonisolated func userNotificationCenter(
    _ center: UNUserNotificationCenter, willPresent notification: UNNotification,
    withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void
  ) {
    // Of many at once only the last, the one with a sound, pops up.
    done(notification.request.content.sound == nil ? [.list] : [.banner, .list, .sound])
  }

  nonisolated func userNotificationCenter(
    _ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
    withCompletionHandler done: @escaping () -> Void
  ) {
    if let address = response.notification.request.content.userInfo[link] as? String {
      DispatchQueue.main.async { self.open(address) }
    }
    done()
  }
}

#if os(iOS)
  /// A little time off screen, given back when iOS asks for it: an app that keeps it is ended.
  @MainActor
  private final class BriefTime {
    private var task = UIBackgroundTaskIdentifier.invalid

    init() {
      task = UIApplication.shared.beginBackgroundTask { [weak self] in self?.end() }
    }

    func end() {
      guard task != .invalid else { return }
      UIApplication.shared.endBackgroundTask(task)
      task = .invalid
    }
  }
#endif

/// Whether a scan's finds are notified, and the way to allow it.
struct NoticeRows: View {
  let notices: Notices
  let options: NoticeOptions

  var body: some View {
    Section {
      Toggle(isOn: Binding(get: { options.on }, set: { notices.setOn(on: $0) })) {
        Text(options.title)
        Text(options.note).font(.app(.footnote)).foregroundStyle(Color.secondary)
      }
      if options.on, options.blocked {
        Button(app: "Open settings") { notices.openSettings() }
      }
    }
  }
}
