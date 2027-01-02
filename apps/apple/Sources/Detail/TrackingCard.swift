import Shared
import SwiftUI

/// Sums the entry up, or invites one; the sheet edits it.
struct TrackingCard: View {
  let library: LibraryModel
  let tracker: TrackerModel
  let manga: MangaDetail

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let form = library.tracking(manga.id) {
        Button { library.editing = true } label: { summary(form) }.buttonStyle(.plain)
      } else {
        Button { library.editing = true } label: { Text("Add to list").font(.app(.body)).frame(maxWidth: .infinity) }
          .onAccent().buttonStyle(.borderedProminent)
          .controlSize(.large)
      }
      if let waiting = library.state.waiting.first(where: { $0.manga == manga.id }) {
        WaitingNote(waiting: waiting, library: library)
      }
    }
  }

  private func summary(_ form: TrackingForm) -> some View {
    let total = manga.total?.intValue
    let logos = TrackerLogosView(logos: tracker.state.logos(manga: manga.id, unsent: library.state.waiting))
    return VStack(alignment: .leading, spacing: 10) {
      HStack {
        Text(form.status?.label ?? "").font(.app(.headline, .bold))
        Spacer()
        if total == nil { logos }
        Text(total.map { "\(form.progress)/\($0)" } ?? "\(form.progress)").monospacedDigit()
      }
      if let total {
        // VoiceOver would call the whole card a progress bar instead of a button.
        HStack(spacing: 12) {
          ProgressView(value: min(Double(form.progress), Double(total)), total: Double(total)).accessibilityHidden(true)
          logos
        }
      }
      if let scale = library.state.scale, form.score > 0 {
        Text("Score \(scale.label(score: form.score))").font(.app(.subheadline)).foregroundStyle(.secondary)
      }
    }
    .padding(16)
    .background(.quaternary, in: .rect(cornerRadius: 20))
    .contentShape(.rect(cornerRadius: 20))
    .accessibilityElement(children: .combine)
  }
}

/// A change AniList doesn't have yet.
private struct WaitingNote: View {
  let waiting: Waiting
  let library: LibraryModel

  var body: some View {
    HStack {
      Text(waiting.refused ? "AniList didn't accept this change" : "Waiting to reach AniList")
        .font(.app(.subheadline)).fixedSize(horizontal: false, vertical: true)
        .foregroundStyle(waiting.refused ? AnyShapeStyle(.red) : AnyShapeStyle(.secondary))
      Spacer()
      if waiting.refused {
        Button("Discard") { library.library.discard(manga: waiting.manga) }
        Button("Retry") { _ = library.library.retry(manga: waiting.manga) }
      }
    }
    .buttonStyle(.borderless)
  }
}
