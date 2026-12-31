import Shared
import SwiftUI

/// The entry at rest, one cell per field; each opens its page, which saves on its own.
struct TrackingSheet: View {
  let library: LibraryModel
  let detail: DetailModel
  let manga: MangaDetail

  @State private var field: TrackingField?
  @State private var removing = false
  @State private var problem: String?
  @Environment(\.dismiss) private var dismiss
  @Environment(\.dynamicTypeSize) private var textSize

  var body: some View {
    let tracked = library.tracking(manga.id)
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: 12) {
          grid(tracked ?? TrackingForm.empty)
          if let problem { Text(problem).foregroundStyle(.red) }
        }
        .padding(16)
      }
      .sheetTitle(manga.title, lines: 2)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button(app: "Close") { dismiss() } }
        #if os(macOS)
          ToolbarItem(placement: .destructiveAction) {
            Button(app: "Remove from List", role: .destructive) { removing = true }.disabled(tracked == nil)
          }
        #else
          ToolbarItem(placement: .primaryAction) {
            Menu {
              Button("Remove from list", systemImage: "trash", role: .destructive) { removing = true }
                .disabled(tracked == nil)
            } label: {
              Label("More actions", systemImage: "ellipsis")
            }
          }
        #endif
      }
      .navigationDestination(item: $field) { field in
        TrackingFieldPage(library: library, detail: detail, manga: manga, field: field) { problem = nil }
      }
    }
    .alert("Remove from list?", isPresented: $removing) {
      Button("Remove", role: .destructive) {
        _ = library.library.remove(manga: manga.id)
        dismiss()
      }
      Button("Cancel", role: .cancel) {}
    } message: {
      Text("This action cannot be undone.")
    }
    #if os(macOS)
      .frame(width: 440, height: 460)
    #else
      // Tall enough for a month and the button under it.
      .presentationDetents([.height(530), .large])
    #endif
    .onChange(of: library.problem) { _, next in
      // One that arrives while it closes is the shell's to say.
      guard let next, library.editing else { return }
      problem = next
      library.problem = nil
      AccessibilityNotification.Announcement(next).post()
    }
  }

  private func grid(_ form: TrackingForm) -> some View {
    let scale = library.state.scale
    let row = textSize.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 8)) : AnyLayout(HStackLayout(spacing: 8))
    return VStack(spacing: 8) {
      row {
        let accent = Accent.shared.color
        tile("Status", "bookmark.fill", accent, form.status?.label, .status, fill: accent.opacity(0.15))
        tile("Progress", "book.fill", .green, "\(form.progress)", .progress)
        // Off until the account's scale is known: the same number means other things in each.
        tile("Score", "star.fill", .yellow, form.score > 0 ? scale?.label(score: form.score) : nil, .score)
          .disabled(scale == nil)
      }
      row {
        tile("Start date", "calendar", .red, form.startedAt?.label, .startedat)
        tile("Finish date", "flag.checkered", .orange, form.completedAt?.label, .completedat)
      }
      tile(
        "Custom lists", "list.bullet", .purple, form.lists.isEmpty ? nil : form.lists.joined(separator: ", "), .lists)
    }
  }

  private func tile(
    _ name: String, _ symbol: String, _ color: Color, _ value: String?, _ field: TrackingField,
    fill: Color = .primary.opacity(0.06)
  ) -> some View {
    Button { self.field = field } label: {
      VStack(alignment: .leading, spacing: 6) {
        HStack(spacing: 5) {
          Image(systemName: symbol).foregroundStyle(color)
          Text(name).foregroundStyle(.secondary)
        }
        .font(.app(.caption))
        Text(value ?? "–")
          .font(.app(.headline, .bold))
          .foregroundStyle(value == nil ? .secondary : .primary)
      }
      .lineLimit(1)
      .minimumScaleFactor(0.8)
      .padding(12)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(fill, in: .rect(cornerRadius: 16))
      .contentShape(.rect(cornerRadius: 16))
    }
    .buttonStyle(.plain)
    .accessibilityLabel(name)
    .accessibilityValue(value ?? "Not set")
  }
}

extension TrackingForm {
  static var empty: TrackingForm {
    TrackingForm(status: nil, progress: 0, score: 0, startedAt: nil, completedAt: nil, repeat: 0, lists: [])
  }

  /// A date given as nil is erased.
  func with(score: Double? = nil, startedAt: Day?? = nil, completedAt: Day?? = nil, lists: [String]? = nil) -> TrackingForm {
    doCopy(
      status: status, progress: progress, score: score ?? self.score, startedAt: startedAt ?? self.startedAt,
      completedAt: completedAt ?? self.completedAt, repeat: self.repeat, lists: lists ?? self.lists)
  }
}
