import ExpoModulesCore
import UniformTypeIdentifiers
import UserNotifications
import os

struct NotificationRecord: Record {
  @Field var id: String = ""
  @Field var title: String = ""
  @Field var body: String = ""
  @Field var image: String?
  @Field var url: String = ""
  @Field var group: String = ""
  @Field var silent: Bool = false
}

private let log = Logger(subsystem: "expo.modules.localnotifications", category: "attachment")

/// Standard notifications, grouped by thread, with an image and a deep link
/// that JS opens through `onOpen`, the one that launched the app included.
public class LocalNotificationsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LocalNotifications")

    Events("onOpen")

    OnStartObserving {
      LocalNotificationsAppDelegate.observe { [weak self] url in
        self?.sendEvent("onOpen", ["url": url])
      }
    }

    OnStopObserving {
      LocalNotificationsAppDelegate.observe(nil)
    }

    AsyncFunction("requestPermission") { (promise: Promise) in
      UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) {
        granted, _ in promise.resolve(granted)
      }
    }

    AsyncFunction("allowed") { (promise: Promise) in
      UNUserNotificationCenter.current().getNotificationSettings { settings in
        promise.resolve([.authorized, .provisional, .ephemeral].contains(settings.authorizationStatus))
      }
    }

    AsyncFunction("post") { (record: NotificationRecord, promise: Promise) in
      let content = UNMutableNotificationContent()
      content.title = record.title
      content.body = record.body
      content.threadIdentifier = record.group
      content.userInfo = [LocalNotificationsAppDelegate.urlKey: record.url]
      content.sound = record.silent ? nil : .default
      // A burst in the background lands quietly in the list, but its newest.
      content.interruptionLevel = record.silent ? .passive : .active
      if let image = record.image, let attachment = Self.attachment(image) {
        content.attachments = [attachment]
      }
      let request = UNNotificationRequest(identifier: record.id, content: content, trigger: nil)
      UNUserNotificationCenter.current().add(request) { _ in promise.resolve() }
    }

    Function("cancel") { (id: String) in
      UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: [id])
    }
  }

  /// iOS moves an attachment's file into its own store: it gets a copy, so
  /// the widgets' cached cover stays.
  private static func attachment(_ uri: String) -> UNNotificationAttachment? {
    guard let source = URL(string: uri), source.isFileURL else { return nil }
    let copy = FileManager.default.temporaryDirectory
      .appendingPathComponent(UUID().uuidString)
      .appendingPathExtension(source.pathExtension)
    do {
      try FileManager.default.copyItem(at: source, to: copy)
      // The file name's extension may not match its bytes: say what it should be.
      let hint = UTType(filenameExtension: source.pathExtension).map {
        [UNNotificationAttachmentOptionsTypeHintKey: $0.identifier]
      }
      return try UNNotificationAttachment(identifier: "image", url: copy, options: hint)
    } catch {
      log.error("No image for \(uri, privacy: .public): \(error.localizedDescription, privacy: .public)")
      return nil
    }
  }
}
