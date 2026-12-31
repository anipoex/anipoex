import Shared
import SwiftUI

struct DownloadSettingsSection: View {
  let model: DownloadsModel
  let chooseFolder: @MainActor () -> Void

  var body: some View {
    let place = model.place
    Section {
      if let queue = model.queue {
        LabeledContent {
          RowMenu(title: "Actions for the queue") {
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
          get: { place.saveTo }, set: { if !model.downloads.saveTo(place: $0) { chooseFolder() } })
      ) {
        ForEach(SaveTo.entries, id: \.label) { Text($0.label).tag($0) }
      }
      if place.saveTo == .folder {
        LabeledContent("Folder") { Button(app: "Change", action: chooseFolder) }
      }
      if let moving = place.moving { Text(moving).foregroundStyle(Color.secondary) }
    } header: {
      Text("Downloads")
    } footer: {
      Text(PlacesKt.DOWNLOADS_NOTE).font(.app(.footnote)).foregroundStyle(Color.secondary)
    }
  }
}
