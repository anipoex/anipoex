import Shared
import SwiftUI

struct DownloadSettings: View {
  let model: DownloadsModel
  let showActivity: () -> Void
  @State private var choosing = false

  var body: some View {
    let place = model.place
    Form {
      Section {
        if let queue = model.queue {
          LabeledContent {
            RowMenu(title: "Actions for the queue") {
              Section { Button("Show activity", systemImage: "waveform.path.ecg", action: showActivity) }
              DownloadButtons(actions: queue.actions, downloads: model.downloads)
            }
          } label: {
            Text("Queue")
            Text(queue.text).font(.app(.footnote)).foregroundStyle(Color.secondary)
          }
        }
        MenuPicker(
          title: "Save to", note: place.detail, value: place.saveTo.label,
          selection: Binding(
            get: { place.saveTo }, set: { if !model.downloads.saveTo(place: $0) { choosing = true } })
        ) {
          ForEach(SaveTo.entries, id: \.label) { Text($0.label).tag($0) }
        }
        if place.saveTo == .folder {
          LabeledContent("Folder") { Button(app: "Change") { choosing = true } }
        }
        if let moving = place.moving { Text(moving).foregroundStyle(Color.secondary) }
      } footer: {
        Text(PlacesKt.DOWNLOADS_NOTE).font(.app(.footnote)).foregroundStyle(Color.secondary)
      }
    }
    .fileImporter(isPresented: $choosing, allowedContentTypes: [.folder]) { model.use($0) }
  }
}
