import Shared
import SwiftUI

/// A thread's post, then its comments as a tree.
struct ThreadSheet: View {
  @Bindable var community: CommunityModel

  @State private var leaving: Confirm?
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  #if os(iOS)
    @Environment(\.scenePhase) private var phase
  #endif

  private var model: any OpenThread { community.openThread }

  var body: some View {
    let state = community.thread
    NavigationStack {
      ScrollViewReader { scroll in
        comments(state)
          .overlay(alignment: .bottom) {
            if let fresh = state.fresh {
              Button(app: fresh) {
                model.seeFresh()
                withAnimation(reduceMotion ? nil : .default) { scroll.scrollTo(ThreadEnd.id, anchor: .bottom) }
              }
              .onAccent().buttonStyle(.borderedProminent)
              .buttonBorderShape(.capsule)
              .padding(.bottom, 16)
            }
          }
      }
      .safeAreaInset(edge: .bottom, spacing: 0) {
        ReplyField(writing: state.writing, locked: state.thread?.locked == true, thread: model)
      }
      .sheetTitle(state.thread?.title ?? "", lines: 2)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button(app: "Close", action: close) }
        ToolbarItem(placement: Self.aside) {
          let subscribed = state.thread?.subscribed == true
          Toggle(isOn: Binding(get: { subscribed }, set: { model.subscribe(yes: $0) })) {
            Label {
              Text("Subscribe").font(.app(.body))
            } icon: {
              Image(systemName: subscribed ? "bell.fill" : "bell")
            }
          }
          // The Mac would draw a checkbox, as if something had to be saved.
          .toggleStyle(.button)
          .help("Subscribe")
        }
      }
    }
    .keepsOpen(state.writing.leaving != nil, onClose: close)
    .ask($leaving) { community.closeSheet() }
    .tell($community.problem)
    .onChange(of: state.fresh) { _, fresh in
      if let fresh { AccessibilityNotification.Announcement(fresh).post() }
    }
    .onDisappear { model.front(yes: false) }
    #if os(macOS)
      .frame(width: 560, height: 640)
      .onAppear { model.front(yes: NSApp.isActive) }
      .onReceive(NotificationCenter.default.publisher(for: NSApplication.didBecomeActiveNotification)) { _ in
        model.front(yes: true)
      }
      .onReceive(NotificationCenter.default.publisher(for: NSApplication.didResignActiveNotification)) { _ in
        model.front(yes: false)
      }
    #else
      .presentationSizing(.page)
      .onChange(of: phase, initial: true) { model.front(yes: phase == .active) }
    #endif
  }

  #if os(macOS)
    // As the primary action of a sheet, Return would press it.
    private static let aside = ToolbarItemPlacement.automatic
  #else
    private static let aside = ToolbarItemPlacement.primaryAction
  #endif

  private func close() {
    if let ask = community.thread.writing.leaving { leaving = ask } else { community.closeSheet() }
  }

  private func comments(_ state: OpenThreadState) -> some View {
    let rows = state.comments.items as! [any ThreadRow]
    return List {
      AppRows {
        Text(state.thread?.commentsLabel ?? "").font(.app(.caption)).foregroundStyle(.secondary)
          .padding(.horizontal, 16)
          .padding(.vertical, 8)
        if let post = state.post { CommentRow(row: post, thread: model) }
        if state.canJump || state.jumped {
          Button(state.canJump ? "Jump to latest" : "Back to the start") {
            if state.canJump { model.jumpToLatest() } else { model.fromStart() }
          }
          .buttonStyle(.borderless)
          .padding(16)
        }
        ForEach(rows, id: \.key) { row in
          if let fold = row as? ThreadRowFold {
            FoldRow(row: fold, thread: model)
          } else if let reply = row as? ThreadRowReply {
            CommentRow(row: reply, thread: model)
          }
        }
        ListEnd(list: state.comments, what: "comments", more: model.more(tapped:)) {
          EmptyPage(title: "No comments yet", message: "Nobody has commented on this thread.") {}
        }
        .id(ThreadEnd.id)
      }
      // The tree's lines go on from one row to the next.
      .listRowInsets(EdgeInsets())
      .listRowBackground(Color.clear)
      .listRowSeparator(.hidden)
    }
    .font(nil)
    .listStyle(.plain)
    .scrollContentBackground(.hidden)
    .environment(\.defaultMinListRowHeight, 1)
    .animation(reduceMotion ? nil : .default, value: rows.map(\.key))
    #if os(iOS)
      .scrollDismissesKeyboard(.interactively)
    #endif
  }
}

private enum ThreadEnd { static let id = "end" }
