#if os(iOS)
  import Foundation

  /// The engine on a JVM inside the app, where the system allows no other process.
  public final class HostedEngine {
    // The Expo app's folder, whose extensions this app will take over.
    private let data = URL.applicationSupportDirectory.appending(path: "extensions")

    public init() {
      AnipoexSetHostHandler { method, args in
        if method == "renderImage" { return GraphicsHost.answer(args) }
        if method.hasPrefix("pdf") { return PdfHost.answer(method, args) }
        if method.hasPrefix("wv") { return WebViewHost.answer(method, args) }
        return method.hasPrefix("js") ? ScriptHost.answer(method, args) : ChallengeHost.answer(method, args)
      }
    }

    public func call(method: String, args: String, reply: @escaping (String) -> Void) {
      let app = Bundle.main.bundleURL
      let thread = Thread { [data] in
        reply(
          AnipoexJvmCall(
            method, args, app.appending(path: "Frameworks/AnipoexJDK.framework"),
            app.appending(path: "ExtensionRuntime.bundle"), data))
      }
      // The JVM crashes on a stack overflow, and refuses less than this.
      thread.stackSize = 8 << 20
      thread.start()
    }
  }
#endif
