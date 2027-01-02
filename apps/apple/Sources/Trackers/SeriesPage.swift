import Shared
import SwiftUI

/// Finds the series of a manga there; a tap on one asks before linking it.
struct SeriesPage: View {
  let model: TrackerModel
  @State private var text = ""
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    VStack(spacing: 0) {
      HStack {
        TextField("Title", text: $text).textFieldStyle(.roundedBorder).submitLabel(.search).onSubmit(find)
        Button("Search MangaUpdates", systemImage: "magnifyingglass", action: find)
          .labelStyle(.iconOnly).buttonStyle(.borderless)
      }
      .padding(16)
      let choice = model.search.flatMap { model.choice(of: $0.manga) }
      if let note = choice?.note {
        Text(note).font(.app(.subheadline)).foregroundStyle(choice?.failed == true ? .red : .secondary)
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding([.horizontal, .bottom], 16)
      }
      if let search = model.search { results(search) } else { Spacer() }
    }
    .sheetTitle(model.search?.linked == nil ? "Link to MangaUpdates" : "Change series")
    .navigationBarBackButtonHidden()
    .toolbar { ToolbarItem(placement: .cancellationAction) { Button(app: "Cancel") { dismiss() } } }
    .onAppear { text = model.search?.text ?? "" }
  }

  @ViewBuilder private func results(_ search: LinkSearch) -> some View {
    if let note = search.note {
      EmptyPage(title: note.title, message: note.text ?? "") {
        if note.retry {
          Button(app: "Try again", font: .app(.subheadline)) { model.tracker.more(tapped: true) }
        }
      }
    } else {
      List {
        AppRows {
          ForEach(search.found.items as! [Series], id: \.id) { series in
            Button {
              model.tracker.pick(series: series)
            } label: {
              row(series, linked: series.id == search.linked)
            }
            .buttonStyle(.plain)
          }
          ListEnd(list: search.found, what: "from MangaUpdates", more: { model.tracker.more(tapped: $0) }) {
            EmptyView()
          }
        }
      }
      .font(nil)
      #if os(macOS)
        .listStyle(.inset)
      #else
        .listStyle(.plain)
      #endif
    }
  }

  private func row(_ series: Series, linked: Bool) -> some View {
    let facts = [series.type, series.year.map { "\($0)" }, linked ? "linked now" : nil].compactMap { $0 }
    return HStack(spacing: 12) {
      Cover(url: series.cover, color: nil, height: 48).frame(width: 34, height: 48).clipShape(.rect(cornerRadius: 6))
        .accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 2) {
        Text(series.title).lineLimit(2)
        if !facts.isEmpty { Text(facts.joined(separator: " · ")).font(.app(.footnote)).foregroundStyle(.secondary) }
      }
      Spacer(minLength: 0)
    }
    .contentShape(.rect)
    .accessibilityElement(children: .combine)
  }

  private func find() { model.tracker.find(text: text) }
}
