#if os(iOS)
  import ActivityKit
  import AppIntents

  /// What the app tells its Live Activity: iOS takes up to 4 KB in all.
  struct OngoingAttributes: ActivityAttributes {
    /// A `Work`'s name.
    let work: String

    struct ContentState: Codable, Hashable {
      var title: String
      var text: String
      var note: String?
      var progress: Double?
      var cover: Data?
      /// None once it is paused.
      var action: String?
      var link: String
    }
  }

  /// The card's button, which iOS runs in the app.
  struct StopWork: LiveActivityIntent {
    static let title: LocalizedStringResource = "Stop"
    static let isDiscoverable = false
    /// Set by the app as it starts.
    @MainActor static var stop: (String) -> Void = { _ in }

    @Parameter(title: "Work") var work: String

    init() {}

    init(_ work: String) { self.work = work }

    @MainActor func perform() async throws -> some IntentResult {
      Self.stop(work)
      return .result()
    }
  }
#endif
