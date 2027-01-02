#if os(iOS)
  @preconcurrency import ActivityKit
  import BackgroundTasks
  import Shared
  import UIKit

  /// Told apart from the shared code's `Activity`.
  private typealias Card = ActivityKit.Activity<OngoingAttributes>

  private let paused = "Paused · open the app to continue"

  /// Room for the last update before iOS freezes the app, in seconds.
  private let ahead = 5.0

  /// Keeps what the user started going off screen while iOS lets it, and shows it
  /// in Live Activities. They can only start with the app in front.
  @MainActor
  final class OffScreen {
    private let ongoing: OngoingWork
    private var now: [Ongoing] = []
    private var cards: [String: Card] = [:]
    private var covers: [String: Data] = [:]
    private var drawing: Task<Void, Never>?
    private var changed = false

    private var off = false
    private var expired = false
    private var task = UIBackgroundTaskIdentifier.invalid
    private var clock: Task<Void, Never>?
    private var longer: LongerTime?
    private var asked = false

    init(_ ongoing: OngoingWork) {
      self.ongoing = ongoing
      // Left by a run that was killed.
      for card in Card.activities {
        Task { await card.end(nil, dismissalPolicy: .immediate) }
      }
      StopWork.stop = { name in
        if let work = Work.entries.first(where: { $0.name == name }) { ongoing.stop(work: work) }
      }
      ongoing.watch { [weak self] in self?.take($0) }
    }

    func left() {
      off = true
      hold()
    }

    func back() {
      off = false
      expired = false
      clock?.cancel()
      endTask()
      // Refused or taken back: asked for again.
      asked = longer != nil
      hold()
      draw()
    }

    private func take(_ next: [Ongoing]) {
      now = next
      hold()
      if let whole = next.lazy.compactMap(\.whole).first { longer?.tell(whole.doubleValue) }
      draw()
    }

    private func hold() {
      guard !now.isEmpty, !expired else { return }
      if !asked, !off {
        asked = true
        longer = LongerTime(title: now[0].work == .scan ? "Scanning" : "Downloads") { [weak self] in
          guard let self else { return }
          longer = nil
          if off { expire() }
        }
      }
      guard off, task == .invalid else { return }
      task = UIApplication.shared.beginBackgroundTask(withName: "Work") { [weak self] in
        // The clock came late.
        if self?.expired == false { self?.expire() }
        self?.endTask()
      }
      clock = Task { [weak self] in
        while !Task.isCancelled, let self {
          // Right after the app leaves, iOS still says there is no limit.
          if longer == nil, UIApplication.shared.backgroundTimeRemaining < ahead { return expire() }
          try? await Task.sleep(for: .seconds(1))
        }
      }
    }

    private func expire() {
      guard !now.isEmpty else { return }
      expired = true
      ongoing.expired()
      draw()
    }

    private func letGo() {
      clock?.cancel()
      endTask()
      longer?.end()
      longer = nil
      asked = false
    }

    private func endTask() {
      guard task != .invalid else { return }
      UIApplication.shared.endBackgroundTask(task)
      task = .invalid
    }

    /// One update at a time, and what changes meanwhile goes in the next.
    private func draw() {
      changed = true
      guard drawing == nil else { return }
      drawing = Task {
        while changed {
          // Also what the app takes to go on with the downloads once it is back.
          try? await Task.sleep(for: .milliseconds(500))
          changed = false
          await show()
        }
        drawing = nil
        // Once the last update is out, and not at the last second: iOS ends an app that is late.
        if expired { endTask() } else if now.isEmpty { letGo() }
      }
    }

    private func show() async {
      if expired {
        for card in cards.values {
          var state = card.content.state
          (state.text, state.note, state.action) = (paused, nil, nil)
          await card.update(ActivityContent(state: state, staleDate: nil))
        }
        return
      }
      covers = covers.filter { url, _ in now.contains { $0.cover == url } }
      for one in now {
        if let url = one.cover, covers[url] == nil { load(url) }
        let state = OngoingAttributes.ContentState(
          title: one.title, text: one.text, note: one.note, progress: one.progress?.doubleValue,
          cover: one.cover.flatMap { covers[$0] }, action: one.action, link: one.link)
        let content = ActivityContent(state: state, staleDate: nil)
        let name = one.work.name
        if let card = cards[name] {
          if card.content.state != state { await card.update(content) }
        } else if !off {
          // Refused when they are off in Settings: Activity still shows it.
          cards[name] = try? Card.request(attributes: OngoingAttributes(work: name), content: content)
        }
      }
      for (name, card) in cards where !now.contains(where: { $0.work.name == name }) {
        cards[name] = nil
        await card.end(nil, dismissalPolicy: .immediate)
      }
    }

    private func load(_ url: String) {
      // Asked once.
      covers[url] = Data()
      Task {
        guard let picture = await smallCover(url), covers[url] != nil else { return }
        covers[url] = picture
        draw()
      }
    }
  }

  /// iOS 26's time for what the user started, past the usual half minute. None
  /// where iOS refuses it, as the simulator does.
  /// @see https://developer.apple.com/documentation/backgroundtasks/bgcontinuedprocessingtask
  @MainActor
  private final class LongerTime {
    /// Registering one twice ends the app.
    private let id = "\(Bundle.main.bundleIdentifier!).work.\(UUID().uuidString)"
    private var task: BGTask?
    private var progress = 0.0
    private var ended = false

    init?(title: String, expired: @escaping @MainActor () -> Void) {
      guard #available(iOS 26, *) else { return nil }
      let registered = BGTaskScheduler.shared.register(forTaskWithIdentifier: id, using: .main) { [weak self] task in
        nonisolated(unsafe) let task = task
        MainActor.assumeIsolated {
          guard let self, !self.ended else { return task.setTaskCompleted(success: false) }
          self.task = task
          self.tell(self.progress)
          // Also how a cancel from iOS's own card arrives.
          task.expirationHandler = {
            DispatchQueue.main.async {
              guard !self.ended else { return }
              self.ended = true
              self.task = nil
              expired()
              task.setTaskCompleted(success: false)
            }
          }
        }
      }
      let request = BGContinuedProcessingTaskRequest(identifier: id, title: title, subtitle: "In progress")
      // Later it would be of no use.
      request.strategy = .fail
      guard registered, (try? BGTaskScheduler.shared.submit(request)) != nil else { return nil }
    }

    func tell(_ progress: Double) {
      self.progress = progress
      guard #available(iOS 26, *), let task = task as? BGContinuedProcessingTask else { return }
      task.progress.totalUnitCount = 100
      task.progress.completedUnitCount = Int64((progress * 100).rounded())
    }

    func end() {
      guard !ended else { return }
      ended = true
      if let task {
        task.setTaskCompleted(success: true)
      } else {
        BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: id)
      }
      task = nil
    }
  }
#endif
