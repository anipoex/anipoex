import ActivityKit
import SwiftUI
import WidgetKit

@main
struct LiveActivities: WidgetBundle {
  var body: some Widget { OngoingCard() }
}

/// What goes on, on the Lock Screen and in the Dynamic Island.
struct OngoingCard: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: OngoingAttributes.self) { context in
      HStack(spacing: 12) {
        Picture(of: context, width: 44, height: 64)
        VStack(alignment: .leading, spacing: 6) {
          Words(state: context.state)
        }
        Spacer(minLength: 0)
        Stop(of: context)
      }
      .padding(16)
      .widgetURL(context.state.url)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) { Picture(of: context, width: 28, height: 40).padding(.leading, 6) }
        DynamicIslandExpandedRegion(.trailing) { Stop(of: context) }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(alignment: .leading, spacing: 4) { Words(state: context.state) }
            // Clear of the round corners.
            .padding(.horizontal, 6).padding(.bottom, 4)
        }
      } compactLeading: {
        Picture(of: context, width: 18, height: 24)
      } compactTrailing: {
        if let progress = context.state.progress {
          ProgressView(value: progress).progressViewStyle(.circular)
        }
      } minimal: {
        Picture(of: context, width: 16, height: 22)
      }
      .widgetURL(context.state.url)
    }
  }
}

extension OngoingAttributes.ContentState {
  /// The scheme only makes it an address: iOS hands it to this app.
  fileprivate var url: URL? { URL(string: "anipoex:///\(link)") }
}

private struct Words: View {
  let state: OngoingAttributes.ContentState

  var body: some View {
    Text(state.title).font(.app(.subheadline, .semibold)).lineLimit(1)
    if let progress = state.progress { ProgressView(value: progress).progressViewStyle(.linear) }
    Group {
      Text(state.text)
      if let note = state.note { Text(note) }
    }
    .font(.app(.footnote)).foregroundStyle(.secondary).lineLimit(1)
  }
}

private struct Picture: View {
  let work: String
  let cover: Data?
  let width: CGFloat
  let height: CGFloat

  init(of context: ActivityViewContext<OngoingAttributes>, width: CGFloat, height: CGFloat) {
    work = context.attributes.work
    cover = context.state.cover
    self.width = width
    self.height = height
  }

  var body: some View {
    if let cover, let image = UIImage(data: cover) {
      Image(uiImage: image).resizable().aspectRatio(contentMode: .fill).frame(width: width, height: height)
        .clipShape(.rect(cornerRadius: width / 6)).accessibilityHidden(true)
    } else {
      Image(systemName: work == "Downloads" ? "arrow.down.circle" : "magnifyingglass").accessibilityHidden(true)
    }
  }
}

private struct Stop: View {
  let work: String
  let action: String?

  init(of context: ActivityViewContext<OngoingAttributes>) {
    work = context.attributes.work
    action = context.state.action
  }

  var body: some View {
    if let action {
      Button(intent: StopWork(work)) {
        Label(action, systemImage: action == "Pause" ? "pause.fill" : "stop.fill").labelStyle(.iconOnly)
      }
      .buttonStyle(.bordered).buttonBorderShape(.circle).tint(action == "Pause" ? nil : .red)
    }
  }
}
