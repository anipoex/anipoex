import Shared
import SwiftUI

/// What the user's sources go on into after the last chapter.
struct SequelsCard: View {
  let card: SequelCard
  let onOpen: (Int32) -> Void
  let onAdd: (SequelRow) -> Void
  let onHide: (SequelRow) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack {
        Text(card.heading).font(.app(.subheadline, .semibold)).foregroundStyle(.secondary)
          .accessibilityAddTraits(.isHeader)
        Spacer()
        if let target = card.target {
          Button {
            onHide(target)
          } label: {
            Label("Hide \(target.title)", systemImage: "xmark").labelStyle(.iconOnly).foregroundStyle(.secondary)
              #if os(iOS)
                .frame(width: 44, height: 44)
              #endif
              .contentShape(.rect)
          }
          .buttonStyle(.plain)
          #if os(iOS)
            .padding(-12)
          #endif
        }
      }
      ForEach(card.rows, id: \.id, content: row)
      if let target = card.target {
        Button(app: "Add to Planning", font: .app(.subheadline, .medium)) { onAdd(target) }
          .buttonStyle(.bordered).buttonBorderShape(.capsule)
          .accessibilityLabel("Add \(target.title) to Planning")
      }
    }
    .padding(16)
    .background(.quaternary, in: .rect(cornerRadius: 20))
  }

  private func row(_ row: SequelRow) -> some View {
    let height: CGFloat = card.rows.count == 1 && card.target != nil ? 84 : 48
    return Button {
      onOpen(row.id)
    } label: {
      HStack(spacing: 12) {
        Cover(url: row.cover, color: nil, height: height)
          .frame(width: height / 1.5, height: height)
          .clipShape(.rect(cornerRadius: 8))
        VStack(alignment: .leading, spacing: 2) {
          Text(row.title).font(.app(.callout, .semibold)).lineLimit(2)
          Text(row.line).font(.app(.footnote)).foregroundStyle(.secondary).lineLimit(2)
        }
        .multilineTextAlignment(.leading)
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityLabel(row.spoken)
  }
}

struct HiddenSequelsRow: View {
  let hidden: HiddenSequels
  let onShow: () -> Void

  var body: some View {
    HStack {
      VStack(alignment: .leading, spacing: 2) {
        Text("Hidden: \(hidden.text)").font(.app(.subheadline))
        if let titles = hidden.titles { Text(titles).font(.app(.caption)).lineLimit(2) }
      }
      .foregroundStyle(.secondary)
      .frame(maxWidth: .infinity, alignment: .leading)
      .accessibilityElement()
      .accessibilityLabel(hidden.spoken)
      Button(app: "Show", font: .app(.subheadline)) { onShow() }.buttonStyle(.borderless)
        .accessibilityLabel(hidden.show)
    }
  }
}
