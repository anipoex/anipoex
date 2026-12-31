import Shared
import SwiftUI

/// Under the last page: what reading it saves, and where to go on.
struct ChapterEnd: View {
  let model: ReaderModel

  var body: some View {
    if let state = model.state {
      let confirming = state.ending?.step == .confirm
      VStack(alignment: .leading, spacing: 24) {
        VStack(alignment: .leading, spacing: 4) {
          Text("END OF").font(.app(.caption)).foregroundStyle(.secondary)
          Text(state.name).font(.app(.headline, .semibold))
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
        if let ending = state.ending, confirming { confirm(ending) }
        VStack(spacing: 8) {
          if let next = state.next {
            // One main button at a time: the card above asks first.
            if confirming {
              Wide(title: next, action: model.reader.next)
            } else {
              Wide(title: next, action: model.reader.next).modifier(MainAction())
            }
          }
          Wide(title: "Back to chapters", action: model.reader.close)
        }
        if let ending = state.ending, !confirming { saved(ending) }
      }
      .buttonStyle(.bordered)
      .controlSize(.large)
      .font(.app(.body))
      // Clear of the page count.
      .padding(EdgeInsets(top: 32, leading: 16, bottom: 80, trailing: 16))
    }
  }

  private func confirm(_ ending: Ending) -> some View {
    VStack(alignment: .leading, spacing: 12) {
      said(ending)
      Text("Add it to your list?").font(.app(.callout))
      HStack(spacing: 8) {
        Wide(title: "Add to list", action: model.reader.add).modifier(MainAction())
        Wide(title: "Not now", action: model.reader.notNow)
      }
    }
    .modifier(Card())
  }

  private func saved(_ ending: Ending) -> some View {
    HStack(alignment: .top, spacing: 12) {
      if ending.step == .saving {
        ProgressView().controlSize(.small)
      } else {
        Image(systemName: "checkmark.circle").foregroundStyle(.tint).accessibilityHidden(true)
      }
      VStack(alignment: .leading, spacing: 4) { said(ending) }.frame(maxWidth: .infinity, alignment: .leading)
      if ending.step == .saved {
        Button(app: "Undo", font: .app(.body, .semibold), action: { model.reader.undo() })
          .buttonStyle(.borderless)
          .accessibilityLabel(ending.spokenUndo)
      }
    }
    .modifier(Card())
  }

  @ViewBuilder private func said(_ ending: Ending) -> some View {
    Text(ending.title).font(.app(.headline, .semibold))
      .onChange(of: ending.title, initial: true) { AccessibilityNotification.Announcement(ending.title).post() }
    VStack(alignment: .leading, spacing: 4) {
      ForEach(ending.changes, id: \.self) { Text($0).font(.app(.caption)).foregroundStyle(.secondary) }
    }
  }
}

private struct Wide: View {
  let title: String
  let action: () -> Void

  var body: some View {
    Button(action: action) { Text(title).font(.app(.body, .medium)).frame(maxWidth: .infinity) }
  }
}

private struct Card: ViewModifier {
  func body(content: Content) -> some View {
    content.padding(16).frame(maxWidth: .infinity, alignment: .leading)
      .background(.fill.quaternary, in: .rect(cornerRadius: 16))
  }
}
