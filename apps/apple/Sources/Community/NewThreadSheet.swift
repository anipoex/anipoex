import Shared
import SwiftUI

struct NewThreadSheet: View {
  let community: CommunityModel

  @State private var title = ""
  @State private var post = ""
  @State private var sending = false
  @State private var failed = false
  @State private var leaving: Confirm?

  var body: some View {
    let problem = WritingKt.threadProblem(title: title, post: post)
    NavigationStack {
      Form {
        Section {
          TextField("Title", text: $title, prompt: Text("Title"))
            .onChange(of: title) { title = title.cut(WritingKt.LONGEST_TITLE) }
          TextField("Post", text: $post, prompt: Text("Post"), axis: .vertical)
            .lineLimit(8...14)
            .returnBreaksLine()
            .onChange(of: post) { post = post.cut(WritingKt.LONGEST_POST) }
        } footer: {
          if failed {
            Text("Couldn't post the thread. Try again.").font(.app(.footnote)).foregroundStyle(.red)
          } else if let problem, !(title.isEmpty && post.isEmpty) {
            Text(problem).font(.app(.footnote)).foregroundStyle(.secondary)
          }
        }
        .disabled(sending)
        // Beside its label, the Mac would write from the right.
        .labelsHidden()
        .multilineTextAlignment(.leading)
      }
      .formStyle(.grouped)
      .sheetTitle("New thread")
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button(app: "Close", action: close)
        }
        ToolbarItem(placement: .confirmationAction) {
          Button(app: sending ? "Posting…" : "Post", action: send)
            .disabled(problem != nil || sending)
            // Alone, Return would post from the title.
            .keyboardShortcut(.return, modifiers: .command)
        }
      }
    }
    .keepsOpen(ask != nil, onClose: close)
    .ask($leaving) { community.closeSheet() }
    #if os(macOS)
      .frame(width: 560, height: 640)
    #endif
  }

  private var ask: Confirm? { WritingKt.leavingNewThread(title: title, post: post, sending: sending) }

  private func close() { if let ask { leaving = ask } else { community.closeSheet() } }

  private func send() {
    sending = true
    failed = false
    community.start(title: title, post: post) { posted in
      // Once posted it stays off until the thread takes its place.
      if !posted {
        sending = false
        failed = true
        AccessibilityNotification.Announcement("Couldn't post the thread. Try again.").post()
      }
    }
  }
}
