import Shared
import SwiftUI

private var layout: ThreadLayout { .shared }

/// Read as one sentence, with its actions in the buttons under it.
struct CommentRow: View {
  let row: ThreadRowReply
  let thread: any OpenThread

  @State private var removing: Confirm?

  var body: some View {
    let comment = row.comment
    let still = row.deleting || comment.deleted
    let avatar = CGFloat(row.indent == 0 ? layout.ROOT_AVATAR : layout.REPLY_AVATAR)
    HStack(alignment: .top, spacing: 8) {
      Avatar(name: comment.person.name, url: comment.person.avatar, size: avatar)
      VStack(alignment: .leading, spacing: 4) {
        VStack(alignment: .leading, spacing: 4) {
          HStack(spacing: 0) {
            Text(comment.person.name).font(.app(.callout, .semibold))
            Text("\(row.replyTo.map { " · @\($0)" } ?? "") · \(comment.ago.short_)")
              .font(.app(.callout)).foregroundStyle(.secondary).layoutPriority(1)
          }
          .lineLimit(1)
          CommentText(blocks: comment.blocks, revealed: row.revealed)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(row.spoken)
        if row.deleting {
          Text("Deleting…").font(.app(.caption)).foregroundStyle(.secondary).padding(.vertical, 8)
        } else if !still {
          quick
        }
      }
    }
    .padding(.top, CGFloat(layout.TOP))
    .threadRow(row)
    .contextMenu { if !still { CommentMenu(row: row, thread: thread) { removing = $0 } } }
    .ask($removing) { thread.remove(comment: comment) }
  }

  /// What most want from a comment, without its menu.
  private var quick: some View {
    let comment = row.comment
    return HStack(spacing: 16) {
      Button { thread.like(comment: comment) } label: {
        HStack(spacing: 4) {
          Image(systemName: comment.liked ? "hand.thumbsup.fill" : "hand.thumbsup")
          Text(comment.likes > 0 ? "\(comment.likes)" : "Like")
        }
        .quick()
      }
      .foregroundStyle(comment.liked ? AnyShapeStyle(.tint) : AnyShapeStyle(.secondary))
      .accessibilityLabel("Like, \(comment.likes)")
      .accessibilityAddTraits(comment.liked ? .isSelected : [])
      if row.allowed.reply {
        Button { thread.reply(to: comment) } label: { Text("Reply").quick() }
          .foregroundStyle(.secondary)
          .accessibilityLabel("Reply to \(comment.person.name)")
      }
      if comment.hasSpoiler {
        Button { thread.toggleSpoilers(comment: comment.id) } label: {
          Text(row.revealed ? "Hide spoiler" : "Show spoiler").quick()
        }
        .foregroundStyle(.tint)
      }
      Menu { CommentMenu(row: row, thread: thread) { removing = $0 } } label: { Image(systemName: "ellipsis").quick() }
        .menuIndicator(.hidden)
        .foregroundStyle(.secondary)
        .accessibilityLabel("More actions")
    }
    .font(.app(.caption))
    // Only these take their own clicks in a list.
    .buttonStyle(.borderless)
    .menuStyle(.button)
    .fixedSize()
  }
}

private struct CommentMenu: View {
  let row: ThreadRowReply
  let thread: any OpenThread
  let onRemove: (Confirm) -> Void

  @Environment(\.openURL) private var openURL

  var body: some View {
    let comment = row.comment
    let delete = comment.id < 0 ? "Delete thread" : "Delete"
    Group {
      Section {
        if row.allowed.reply {
          Button("Reply", systemImage: "arrowshape.turn.up.left") { thread.reply(to: comment) }
        }
        Button(comment.liked ? "Unlike" : "Like", systemImage: "hand.thumbsup") { thread.like(comment: comment) }
        Button("Copy text", systemImage: "doc.on.doc") { copy(comment.plain(revealed: row.revealed)) }
        ForEach(comment.links(revealed: row.revealed), id: \.url) { link in
          Button(link.label, systemImage: "arrow.up.right") { openURL(link.url) }
        }
        if let url = comment.url {
          Button("Open on AniList", systemImage: "arrow.up.right") { openURL(url) }
        }
      }
      Section {
        if row.allowed.edit { Button("Edit", systemImage: "pencil") { thread.edit(comment: comment) } }
        if row.allowed.remove {
          Button(delete, systemImage: "trash", role: .destructive) {
            onRemove(
              Confirm(
                title: "Delete this \(comment.id < 0 ? "thread" : "comment")?", description: nil, confirm: "Delete",
                cancel: "Cancel", destructive: true))
          }
        }
      }
    }
    .labelStyle(.titleAndIcon)
  }
}

func copy(_ text: String) {
  #if os(macOS)
    NSPasteboard.general.clearContents()
    NSPasteboard.general.setString(text, forType: .string)
  #else
    UIPasteboard.general.string = text
  #endif
}

struct FoldRow: View {
  let row: ThreadRowFold
  let thread: any OpenThread

  var body: some View {
    Button { thread.toggleFold(root: row.root) } label: { Text(row.label).quick() }
      .font(.app(.caption))
      .buttonStyle(.borderless)
      .accessibilityValue(row.open ? "Expanded" : "Collapsed")
      .threadRow(row)
  }
}

extension View {
  /// Tall enough for a finger.
  fileprivate func quick() -> some View {
    #if os(macOS)
      frame(minHeight: 24).contentShape(.rect)
    #else
      frame(minWidth: 32, minHeight: 40, alignment: .leading).contentShape(.rect)
    #endif
  }

  /// Sets the row in as far as it goes, over its lines.
  fileprivate func threadRow(_ row: any ThreadRow) -> some View {
    padding(.leading, 16 + CGFloat(row.indent * layout.INDENT))
      .padding(.trailing, 16)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(alignment: .topLeading) {
        Canvas { canvas, size in
          for line in row.lines {
            let y = CGFloat(line.y)
            let height = line.height.map { CGFloat($0.int32Value) } ?? size.height - y
            let rect = CGRect(x: 16 + CGFloat(line.x), y: y, width: CGFloat(line.width), height: height)
            canvas.fill(Path(rect), with: .style(.separator))
          }
        }
        .accessibilityHidden(true)
      }
  }
}
