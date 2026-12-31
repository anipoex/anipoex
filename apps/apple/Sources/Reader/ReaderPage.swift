import Shared
import SwiftUI

extension View {
  /// Puts the open chapter over this page, on the stack it is in.
  func opensReader(_ model: ReaderModel, when here: Bool) -> some View {
    navigationDestination(
      isPresented: Binding(
        get: { here && model.open },
        // Changing the window's width also pops, and that must not close the chapter.
        set: { if !$0, here { model.reader.close() } })
    ) { ReaderPage(model: model) }
  }
}

private struct ReaderPage: View {
  let model: ReaderModel

  var body: some View {
    if let state = model.state {
      content(state)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        #if os(macOS)
          .overlay(alignment: .top) { BarBack() }
          .toolbarBackgroundVisibility(.hidden, for: .windowToolbar)
          .pageTitle("\(state.title) · \(state.name)")
        #else
          .navigationTitle(state.title)
          .toolbarTitleDisplayMode(.inline)
          .toolbar {
            ToolbarItem(placement: .principal) {
              VStack(spacing: 0) {
                Text(state.title).font(.app(.subheadline, .semibold)).lineLimit(1)
                Text(state.name).font(.app(.caption)).foregroundStyle(.secondary).lineLimit(1)
              }
              .accessibilityElement(children: .combine)
              .accessibilityAddTraits(.isHeader)
            }
          }
          .toolbar(.hidden, for: .tabBar)
          .toolbar(model.controls ? .visible : .hidden, for: .navigationBar)
          .statusBarHidden(!model.controls)
          .persistentSystemOverlays(model.controls ? .automatic : .hidden)
        #endif
    }
  }

  @ViewBuilder private func content(_ state: ReaderState) -> some View {
    if state.pages > 0 {
      GeometryReader { room in
        PageStrip(model: model, state: state, bar: room.safeAreaInsets.top)
          // The source can list another number of pages when asked again.
          .id([state.visit, state.pages])
          .ignoresSafeArea(edges: .vertical)
      }
      .overlay(alignment: .bottom) {
        if model.controls { PageCount(page: model.page, of: Int(state.pages)) }
      }
      .animation(.snappy, value: model.controls)
    } else if let problem = state.problem {
      EmptyPage(title: "Couldn't load this chapter", message: problem) {
        Button(app: "Retry", font: .app(.subheadline)) { Task { await model.reload() } }
      }
    } else {
      ProgressView().accessibilityLabel("Loading \(state.name)")
    }
  }
}

private struct PageCount: View {
  let page: Int
  let of: Int

  var body: some View {
    Text("\(page) / \(of)").font(.app(.footnote, .medium)).monospacedDigit()
      .padding(.horizontal, 14)
      .padding(.vertical, 6)
      .modifier(GlassCapsule())
      .padding(.bottom, 12)
      .allowsHitTesting(false)
      .accessibilityLabel("Page \(page) of \(of)")
      .transition(.opacity)
  }
}
