import Observation
import Shared

@MainActor @Observable
final class ReaderModel {
  @ObservationIgnored let reader: any Reader
  /// The open chapter; once closed the last one stays, as its page takes a moment to leave.
  private(set) var state: ReaderState?
  private(set) var open = false
  private(set) var resume: Resume?
  var said: Said?
  /// Whether the bar and the count show.
  var controls = true
  /// The first on screen, from 1.
  var page = 1

  init(reader: any Reader) {
    self.reader = reader
    WatchKt.watch(reader) { [weak self] in self?.show($0) }
    WatchKt.watchResume(reader) { [weak self] in self?.resume = $0 }
    WatchKt.watchSaid(reader) { [weak self] in self?.said = Said(text: $0, undo: nil) }
  }

  /// At once, for the page that comes next.
  func close() {
    open = false
    reader.close()
  }

  private func show(_ next: ReaderState?) {
    open = next != nil
    guard let next else { return }
    if next.visit != state?.visit {
      controls = true
      page = Int(reader.spot.page)
    }
    state = next
  }

  /// Without a source to read from, it takes choosing one first.
  func goOn(_ sources: SourcesModel) {
    if let chapter = resume?.chapter { reader.open(chapter: chapter.id) } else { sources.choosing = true }
  }

  /// The address of a page's file; nil when it couldn't be had.
  func image(_ index: Int) async -> String? {
    await withCheckedContinuation { done in WatchKt.image(reader, index: Int32(index)) { done.resume(returning: $0) } }
  }

  /// False when the source still doesn't answer.
  func reload() async -> Bool {
    await withCheckedContinuation { done in WatchKt.reload(reader) { done.resume(returning: $0.boolValue) } }
  }
}
