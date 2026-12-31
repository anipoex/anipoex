import Shared
import SwiftUI

struct ReplyField: View {
  let writing: Writing
  let locked: Bool
  let thread: any OpenThread

  @State private var text = ""
  @State private var selection: TextSelection?
  @FocusState private var focused: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if locked {
        Label("This thread is locked. You can read it but not reply.", systemImage: "lock.fill")
          .font(.app(.footnote)).foregroundStyle(.secondary)
      } else {
        if !(writing.target is TargetThread) { aim }
        field
        if writing.status == .failed {
          HStack {
            Text("Not sent.").foregroundStyle(.red)
            Button("Retry", action: thread.send).buttonStyle(.borderless).disabled(!writing.canSend)
          }
          .font(.app(.footnote))
        }
      }
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 10)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(.bar)
    .onChange(of: writing.fill.turn, initial: true) { _, turn in if turn > 0 { put(writing.fill.text) } }
    .onChange(of: writing.focus) { _, turn in if turn > 0 { focused = true } }
    .onChange(of: writing.status) { _, status in
      if status == .failed { AccessibilityNotification.Announcement("Not sent.").post() }
    }
  }

  private var editing: Bool { writing.target is TargetEdit }

  private var hint: String {
    if let reply = writing.target as? TargetReply { return "Reply to \(reply.name)" }
    return editing ? "Edit your comment" : "Add a comment"
  }

  /// Which comment the field is about, and the way back to the thread.
  private var aim: some View {
    HStack(spacing: 6) {
      Image(systemName: editing ? "pencil" : "arrowshape.turn.up.left")
      Text((writing.target as? TargetReply).map { "Replying to \($0.name)" } ?? "Editing your comment").lineLimit(1)
      Spacer(minLength: 0)
      Button(editing ? "Cancel editing" : "Cancel reply", systemImage: "xmark.circle.fill", action: thread.cancel)
        .labelStyle(.iconOnly)
        .buttonStyle(.borderless)
    }
    .font(.app(.footnote))
    .foregroundStyle(.secondary)
  }

  private var field: some View {
    HStack(alignment: .bottom, spacing: 8) {
      Button("Add a spoiler", systemImage: "eye.slash", action: spoiler)
        .labelStyle(.iconOnly)
        .buttonStyle(.borderless)
        .foregroundStyle(.secondary)
        .frame(width: Self.button, height: Self.button)
        .help("Add a spoiler")
      TextField(hint, text: $text, selection: $selection, axis: .vertical)
        .textFieldStyle(.plain)
        .lineLimit(1...6)
        .returnBreaksLine()
        .focused($focused)
        .padding(.horizontal, 14)
        .padding(.vertical, 6)
        .frame(minHeight: Self.button)
        .background(.quaternary.opacity(0.5), in: .rect(cornerRadius: Self.button / 2))
        .onChange(of: text) {
          text = text.cut(WritingKt.LONGEST_COMMENT)
          thread.draft(text: text)
        }
      Button(action: thread.send) {
        ZStack {
          if writing.status == .sending {
            ProgressView().controlSize(.small)
          } else {
            Image(systemName: editing ? "checkmark" : "arrow.up").fontWeight(.semibold)
          }
        }
        .frame(width: 20, height: 20)
      }
      .onAccent().buttonStyle(.borderedProminent)
      .buttonBorderShape(.circle)
      .frame(height: Self.button)
      .disabled(!writing.canSend)
      .keyboardShortcut(.return, modifiers: .command)
      .accessibilityLabel(writing.status == .sending ? "Sending" : editing ? "Save" : "Send")
    }
  }

  #if os(macOS)
    private static let button: CGFloat = 28
  #else
    private static let button: CGFloat = 40
  #endif

  /// The cursor goes with it: the old one may be past the end of the new text.
  private func put(_ next: String, cursor: Int? = nil) {
    selection = nil
    text = next
    selection = TextSelection(insertionPoint: cursor.map { String.Index(utf16Offset: $0, in: next) } ?? next.endIndex)
  }

  private func spoiler() {
    var range = text.endIndex..<text.endIndex
    if case .selection(let chosen) = selection?.indices, chosen.upperBound <= text.endIndex { range = chosen }
    let marked = WritingKt.wrapSpoiler(
      text: text, start: Int32(range.lowerBound.utf16Offset(in: text)), end: Int32(range.upperBound.utf16Offset(in: text)))
    put(marked.text, cursor: Int(marked.cursor))
    focused = true
  }
}

extension View {
  /// The Mac's `TextField` ends on Return and selects its text, so the next
  /// key would replace it all.
  @ViewBuilder func returnBreaksLine() -> some View {
    #if os(macOS)
      onKeyPress(.return) {
        guard let editor = NSApp.keyWindow?.firstResponder as? NSTextView, !editor.hasMarkedText() else { return .ignored }
        editor.insertNewlineIgnoringFieldEditor(nil)
        return .handled
      }
    #else
      self
    #endif
  }
}

extension String {
  /// Counted as AniList and the shared code do.
  func cut(_ length: Int32) -> String {
    let most = Int(length)
    if utf16.count <= most { return self }
    // One less when that would split a pair.
    return String(utf16.prefix(most)) ?? String(utf16.prefix(most - 1)) ?? self
  }
}
