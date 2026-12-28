import Shared
import SwiftUI

struct MangaPanes: View {
  let app: AppModel
  let list: String
  let panes: Panes
  let onChange: (Panes) -> Void

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  private var x: CGFloat { CGFloat(panes.x) }
  private var width: CGFloat { CGFloat(panes.width) }

  var body: some View {
    // The system's own stack brings the swipe back when only one pane fits.
    NavigationStack {
      Group {
        if panes.fits { sideBySide } else { library(onChange) }
      }
      .navigationDestination(item: pushed) { _ in detail(onChange) }
    }
  }

  private var sideBySide: some View {
    ZStack(alignment: .leading) {
      pane(width: x, min: PanesKt.LIBRARY_MIN) { library(settle) }
      pane(width: width - x, min: PanesKt.DETAIL_MIN) { detail(settle) }
        .offset(x: x)
      PaneDivider(panes: panes, onChange: onChange).offset(x: x - PaneDivider.reach / 2)
    }
    .frame(width: width, alignment: .leading)
    #if os(iOS)
      .toolbar(.hidden, for: .navigationBar)
    #endif
  }

  private func library(_ onChange: @escaping (Panes) -> Void) -> some View {
    LibraryPane(model: app.library, session: app.session, list: list, panes: panes, onChange: onChange)
  }

  private func detail(_ onChange: @escaping (Panes) -> Void) -> some View {
    DetailPane(panes: panes, manga: app.library.manga(panes.manga?.int32Value), onChange: onChange)
  }

  private var pushed: Binding<Int?> {
    Binding(
      get: { !panes.fits && panes.x == 0 ? panes.manga?.intValue : nil },
      // Widening the window also pops, and that must not close the manga.
      set: { if $0 == nil && !panes.fits { onChange(panes.back()) } })
  }

  /// Below `min` the content keeps its width and is cut off, instead of squeezing.
  private func pane(width: CGFloat, min: Int32, @ViewBuilder content: () -> some View) -> some View {
    content()
      .frame(width: max(width, CGFloat(min)))
      .frame(width: max(width, 0), alignment: .leading)
      .clipped()
      .allowsHitTesting(width > 0)
      .accessibilityHidden(width <= 0)
  }

  /// Only buttons animate: a drag or a window resize has to follow the pointer.
  private func settle(_ next: Panes) {
    withAnimation(reduceMotion ? nil : .snappy) { onChange(next) }
  }
}

struct PaneDivider: View {
  static let reach: CGFloat = 20
  private static let step: Int32 = 40

  let panes: Panes
  let onChange: (Panes) -> Void

  @State private var start: Int32?
  @FocusState private var focused: Bool

  var body: some View {
    Rectangle()
      .fill(focused ? AnyShapeStyle(.tint) : AnyShapeStyle(.separator))
      .frame(width: focused ? 3 : 1)
      .frame(width: Self.reach)
      .frame(maxHeight: .infinity)
      .contentShape(.rect)
      .ignoresSafeArea(edges: .vertical)
      .gesture(
        DragGesture(minimumDistance: 1, coordinateSpace: .global)
          .onChanged { drag in
            let from = start ?? panes.x
            start = from
            onChange(panes.moved(to: from + Int32(drag.translation.width)))
          }
          .onEnded { _ in start = nil }
      )
      #if os(macOS)
        .pointerStyle(.columnResize)
      #else
        .hoverEffect()
      #endif
      .focusable(interactions: .activate)
      .focused($focused)
      .focusEffectDisabled()
      .onKeyPress(.leftArrow) { step(-Self.step) }
      .onKeyPress(.rightArrow) { step(Self.step) }
      .accessibilityElement()
      .accessibilityLabel("Library width")
      .accessibilityValue("\(100 * panes.x / max(panes.width, 1)) percent")
      .accessibilityAdjustableAction {
        _ = step($0 == .increment ? Self.step : -Self.step)
      }
  }

  private func step(_ by: Int32) -> KeyPress.Result {
    onChange(panes.stepped(by: by))
    return .handled
  }
}
