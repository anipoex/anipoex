import Shared
import SwiftUI

struct ScanButtons: View {
  let scan: (_ everything: Bool) -> Void

  var body: some View {
    Button("Scan for new chapters", systemImage: "sparkle.magnifyingglass") { scan(false) }
    Button("Rescan everything", systemImage: "arrow.clockwise") { scan(true) }
  }
}

/// Where there is nothing to scan, selecting takes one tap.
struct MoreMenu: View {
  let model: LibraryModel
  let reading: Bool
  /// Handed over: a menu misses the changes of a model it reads itself.
  let scanning: ScanProgress?

  var body: some View {
    if reading || scanning != nil { menu } else { select }
  }

  private var select: some View {
    Button("Select", systemImage: "checkmark.circle") { model.selection = Selection.none.started(manga: nil) }
  }

  private var menu: some View {
    // An iPad with no room moves it into its own "…", where only the name shows.
    let name = scanning == nil ? "Select and scan" : "Scanning"
    return Menu {
      Group {
        Section { select }
        if let scanning {
          Section("Scanning \(scanning.done) of \(scanning.total)") {
            Button("Show activity", systemImage: "waveform.path.ecg") { model.followsScan = true }
            Button("Stop scan", systemImage: "stop.fill") { model.scan.stop() }
          }
        } else {
          Section("Reading") { ScanButtons { model.scan.start(everything: $0, manga: nil) } }
        }
      }
      .labelStyle(.titleAndIcon)
    } label: {
      Label {
        Text(name)
      } icon: {
        Image(systemName: "ellipsis").foregroundStyle(scanning == nil ? AnyShapeStyle(.primary) : AnyShapeStyle(.tint))
      }
    }
    .menuIndicator(.hidden)
    .help(name)
  }
}
