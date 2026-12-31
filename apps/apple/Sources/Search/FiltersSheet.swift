import Shared
import SwiftUI

/// Closing it asks for them, however it closes: one search, not one for each touch.
struct FiltersSheet: View {
  @Bindable var model: SearchModel

  /// Goes up as they are cleared, for the fields that keep what is typed.
  @State private var cleared = 0
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    let draft = model.draft ?? .all
    NavigationStack {
      Form {
        Section {
          MenuPicker(
            title: "Publishing status", symbol: "book.pages", value: draft.status?.label ?? "Any",
            selection: Binding(get: { draft.status }, set: { model.draft = draft.with(status: $0) })
          ) {
            Text("Any").tag(Publication?.none)
            ForEach(Publication.entries, id: \.name) {
              Label($0.label, systemImage: $0.symbol).tag(Publication?.some($0))
            }
          }
          MenuPicker(
            title: "Country of origin", symbol: "globe", value: draft.country?.label ?? "Any",
            selection: Binding(get: { draft.country }, set: { model.draft = draft.with(country: $0) })
          ) {
            Text("Any").tag(Country?.none)
            ForEach(Country.entries, id: \.code) { Text($0.label).tag(Country?.some($0)) }
          }
          MenuPicker(
            title: "Year", symbol: "calendar", value: draft.year.map { "\($0)" } ?? "Any",
            selection: Binding(
              get: { draft.year?.int32Value },
              set: { model.draft = draft.with(year: .some($0.map { KotlinInt(int: $0) })) })
          ) {
            Text("Any").tag(Int32?.none)
            ForEach((SearchRange.years.min...SearchRange.years.max).reversed(), id: \.self) {
              Text(String($0)).tag(Int32?.some($0))
            }
          }
        }
        Section {
          ForEach(SearchRange.entries, id: \.name) { range in
            RangeFields(range: range, span: draft.get(range: range)) { span in
              model.draft = (model.draft ?? .all).with(range: range, span: span)
            }
          }
        } header: {
          Text("Ranges").font(.app(.subheadline, .semibold))
        }
        .id(cleared)
      }
      .formStyle(.grouped)
      .sheetTitle("Filters")
      .toolbar {
        ToolbarItem(placement: clearing) {
          Button(app: "Clear") {
            model.draft = draft.unfiltered()
            cleared += 1
          }
          .disabled(draft.filters.isEmpty)
        }
        ToolbarItem(placement: .confirmationAction) { Button(app: "Done") { dismiss() } }
      }
    }
    #if os(macOS)
      .frame(width: 440, height: 460)
      .onExitCommand { dismiss() }
    #else
      .presentationDetents([.medium, .large])
    #endif
  }

  private var clearing: ToolbarItemPlacement {
    #if os(macOS)
      .destructiveAction
    #else
      .topBarLeading
    #endif
  }
}

/// Two numbers, in any order; an empty one is open.
private struct RangeFields: View {
  let range: SearchRange
  let onChange: (Span_?) -> Void
  @State private var from: String
  @State private var to: String

  init(range: SearchRange, span: Span_?, onChange: @escaping (Span_?) -> Void) {
    self.range = range
    self.onChange = onChange
    _from = State(initialValue: span?.min.map { "\($0)" } ?? "")
    _to = State(initialValue: span?.max.map { "\($0)" } ?? "")
  }

  var body: some View {
    LabeledContent(range.label) {
      HStack {
        field("From", $from)
        Text("–").accessibilityHidden(true)
        field("To", $to)
      }
    }
    .onChange(of: [from, to]) {
      onChange(range.span(one: Int32(from) ?? range.min, other: Int32(to) ?? range.max))
    }
  }

  private func field(_ side: String, _ text: Binding<String>) -> some View {
    TextField("\(range.label), \(side.lowercased())", text: text, prompt: Text(side))
      .labelsHidden()
      .multilineTextAlignment(.center)
      .frame(width: 72)
      #if os(iOS)
        .keyboardType(.numberPad)
      #endif
  }
}
