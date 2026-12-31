import Shared
import SwiftUI

/// Which sections Home shows and in which order.
struct HomeLayoutSheet: View {
  let model: HomeModel
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    let layout = model.layout
    let on = layout.on
    NavigationStack {
      List {
        AppRows {
          Section {
            Segments(name: "Preset", labels: Preset.entries.map(\.label), picked: preset)
            Text(layout.note).font(.app(.footnote)).foregroundStyle(.secondary)
          }
          .listRowSeparator(.hidden)
          Section {
            ForEach(Array(layout.order.enumerated()), id: \.element) { at, section in
              HStack {
                Toggle(isOn: Binding(get: { on.contains(section) }, set: { _ in model.saved.toggle(section: section) }))
                {
                  VStack(alignment: .leading, spacing: 2) {
                    Text(section.title)
                    if let source = section.source {
                      Text(source).font(.app(.footnote)).foregroundStyle(.secondary)
                    }
                  }
                  .frame(maxWidth: .infinity, alignment: .leading)
                }
                .toggleStyle(.switch)
                MoveMenu(name: section.title, at: at, last: layout.order.count - 1) { move(section, to: $0) }
              }
              #if os(macOS)
                .controlSize(.small)
                .padding(.vertical, 4)
              #endif
            }
            .onMoveOne { from, to in move(layout.order[from], to: to) }
          }
        }
      }
      .font(nil)
      #if os(macOS)
        .listStyle(.inset)
        .scrollContentBackground(.hidden)
      #endif
      .sheetTitle("Home layout")
      .toolbar { ToolbarItem(placement: .confirmationAction) { Button(app: "Done") { dismiss() } } }
      .onChange(of: layout.note) { AccessibilityNotification.Announcement(layout.note).post() }
    }
    #if os(macOS)
      .frame(width: 440, height: 560)
    #endif
  }

  private var preset: Binding<Int?> {
    Binding(
      get: { model.layout.preset.flatMap(Preset.entries.firstIndex(of:)) },
      set: { at in
        guard let at else { return }
        withAnimation { model.saved.choose(preset: Preset.entries[at]) }
      })
  }

  private func move(_ section: SectionId, to: Int) {
    withAnimation { model.saved.move(section: section, to: Int32(to)) }
  }
}
