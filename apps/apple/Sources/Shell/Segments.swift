import SwiftUI

#if os(macOS)
  /// AppKit's, as the Mac's segmented `Picker` takes no font.
  struct Segments: NSViewRepresentable {
    let name: String
    let labels: [String]
    /// Nil when none is the one in use.
    @Binding var picked: Int?

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeNSView(context: Context) -> NSSegmentedControl {
      let control = NSSegmentedControl(
        labels: labels, trackingMode: .selectOne, target: context.coordinator, action: #selector(Coordinator.pick))
      control.segmentDistribution = .fillEqually
      control.setContentHuggingPriority(.defaultLow, for: .horizontal)
      control.setAccessibilityLabel(name)
      return control
    }

    func updateNSView(_ control: NSSegmentedControl, context: Context) {
      context.coordinator.onPick = { picked = $0 }
      control.font = .app(.body)
      control.selectedSegment = picked ?? -1
    }

    @MainActor final class Coordinator: NSObject {
      var onPick: (Int) -> Void = { _ in }

      @objc func pick(_ control: NSSegmentedControl) { onPick(control.selectedSegment) }
    }
  }
#else
  struct Segments: View {
    let name: String
    let labels: [String]
    /// Nil when none is the one in use.
    @Binding var picked: Int?

    var body: some View {
      Picker(name, selection: $picked) {
        ForEach(labels.indices, id: \.self) { Text(labels[$0]).tag(Int?.some($0)) }
      }
      .pickerStyle(.segmented)
      .labelsHidden()
    }
  }
#endif
