import Shared
import SwiftUI

/// Sums the entry up, or invites one; the sheet edits it.
struct TrackingCard: View {
  let library: LibraryModel
  let detail: DetailModel
  let manga: MangaDetail

  @State private var editing = false

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let form = library.tracking(manga.id) {
        Button { editing = true } label: { summary(form) }.buttonStyle(.plain)
      } else {
        Button { editing = true } label: { Text("Add to list").frame(maxWidth: .infinity) }
          .buttonStyle(.borderedProminent)
          .controlSize(.large)
      }
      if let waiting = library.state.waiting.first(where: { $0.manga == manga.id }) {
        WaitingNote(waiting: waiting, library: library)
      }
    }
    .sheet(isPresented: $editing) { TrackingSheet(library: library, detail: detail, manga: manga) }
  }

  private func summary(_ form: TrackingForm) -> some View {
    let total = manga.total?.intValue
    return VStack(alignment: .leading, spacing: 10) {
      HStack {
        Text(form.status?.label ?? "").font(.maple(.headline, .bold))
        Spacer()
        Text(total.map { "\(form.progress)/\($0)" } ?? "\(form.progress)").monospacedDigit()
      }
      if let total {
        // VoiceOver would call the whole card a progress bar instead of a button.
        ProgressView(value: min(Double(form.progress), Double(total)), total: Double(total)).accessibilityHidden(true)
      }
      if let scale = library.state.scale, form.score > 0 {
        Text("Score \(scale.label(score: form.score))").font(.subheadline).foregroundStyle(.secondary)
      }
    }
    .padding(16)
    .background(.quaternary, in: .rect(cornerRadius: 20))
    .contentShape(.rect(cornerRadius: 20))
    .accessibilityElement(children: .combine)
  }
}

/// A change AniList doesn't have yet, here and in Settings.
struct WaitingNote: View {
  let waiting: Waiting
  let library: LibraryModel

  var body: some View {
    HStack {
      Text(waiting.refused ? "AniList didn't accept this change" : "Waiting to reach AniList")
        .font(.subheadline)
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
