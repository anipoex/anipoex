import Shared
import SwiftUI

/// The reviews of a manga or its discussions. The rows have a section of their
/// own, or their card would lose its round corners.
struct CommunityRows: View {
  let community: CommunityModel
  let manga: Int32

  @Environment(\.openURL) private var openURL

  var body: some View {
    if community.discussing == manga { discussions } else { reviews }
  }

  @ViewBuilder private var reviews: some View {
    let list = community.reviews
    Section {
      ForEach(list.items as! [Review], id: \.id) { review in
        Row(spoken: "\(review.spoken), opens on AniList") { openURL(review.url) } label: { ReviewLabel(review: review) }
      }
    }
    Section {
      ListEnd(list: list, what: "reviews", more: community.moreReviews) {
        EmptyPage(title: "No reviews yet", message: "Reviews written on AniList show here. Write the first one there.") {
          Button(app: "Open reviews on AniList", font: .app(.subheadline)) {
            openURL(ReviewsKt.reviewsUrl(manga: manga))
          }
        }
      }
    }
  }

  @ViewBuilder private var discussions: some View {
    let mine = community.threads.manga?.int32Value == manga
    let list = mine ? community.threads.list : Paged<ForumThread>.waiting
    Section {
      HStack {
        DiscussionsMenu(community: community, manga: manga)
        Spacer(minLength: 8)
        Button("New thread", systemImage: "square.and.pencil") { community.startThread() }.buttonStyle(.borderless)
      }
      .listRowBackground(Color.clear)
      .listRowSeparator(.hidden)
      .onAppear { community.discuss(manga) }
    }
    Section {
      ForEach(list.items as! [ForumThread], id: \.id) { thread in
        Row(spoken: thread.spoken) { community.openThread.open(thread: thread) } label: { DiscussionLabel(thread: thread) }
      }
    }
    Section {
      ListEnd(list: list, what: "discussions", more: community.moreThreads) {
        EmptyPage(title: "No discussions yet", message: "Nobody has started a thread for this manga.") {}
      }
    }
  }
}

extension Paged where T == ForumThread {
  fileprivate static var waiting: Paged<ForumThread> {
    Paged(items: [], loading: true, failed: false, paused: false, ended: false)
  }
}

/// Read as one sentence.
private struct Row<Label: View>: View {
  let spoken: String
  let action: () -> Void
  @ViewBuilder let label: Label

  var body: some View {
    Button(action: action) {
      label.frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
    }
    #if os(macOS)
      .buttonStyle(.plain)
    #else
      // The default style lights the whole row up, but tints its text.
      .foregroundStyle(Color(.label), Color(.secondaryLabel))
    #endif
    .accessibilityElement()
    .accessibilityLabel(spoken)
    .accessibilityAddTraits(.isButton)
    .accessibilityAction(.default, action)
    .listRowBackground(Color.communityRow)
  }
}

extension Color {
  fileprivate static var communityRow: Color {
    #if os(macOS)
      .clear
    #else
      Color(.secondarySystemBackground)
    #endif
  }
}

private struct ReviewLabel: View {
  let review: Review

  var body: some View {
    HStack(alignment: .top, spacing: 12) {
      Avatar(name: review.author, url: review.avatar)
      VStack(alignment: .leading, spacing: 4) {
        Text(review.author).font(.app(.caption)).foregroundStyle(.secondary).lineLimit(1)
        Text(review.summary).font(.app(.callout)).lineLimit(4)
        HStack(spacing: 12) {
          if let score = review.score, let band = review.band {
            HStack(spacing: 4) {
              Image(systemName: "star.fill").foregroundStyle(band.color)
              Text("\(score)/100").fontWeight(.semibold)
            }
          }
          HStack(spacing: 4) {
            Image(systemName: "hand.thumbsup")
            Text("\(review.votes)")
          }
          .foregroundStyle(.secondary)
        }
        .font(.app(.caption))
      }
      Spacer(minLength: 0)
      Image(systemName: "arrow.up.right").font(.caption).foregroundStyle(.secondary)
    }
    .padding(.vertical, 6)
  }
}

private struct DiscussionLabel: View {
  let thread: ForumThread

  var body: some View {
    HStack(spacing: 12) {
      Avatar(name: thread.author.name, url: thread.author.avatar)
      VStack(alignment: .leading, spacing: 4) {
        Text(thread.title).font(.app(.callout, .semibold)).lineLimit(2)
        Text(thread.latest).font(.app(.caption)).foregroundStyle(.secondary).lineLimit(1)
      }
      Spacer(minLength: 0)
      if thread.pinned { Image(systemName: "pin.fill").font(.caption).foregroundStyle(.tint) }
      Text("\(thread.comments)").font(.app(.caption)).monospacedDigit().foregroundStyle(.secondary)
    }
    .padding(.vertical, 6)
  }
}

private struct DiscussionsMenu: View {
  let community: CommunityModel
  let manga: Int32

  @Environment(\.openURL) private var openURL

  var body: some View {
    let sort = community.threads.sort
    Menu {
      Picker("Sort", selection: Binding(get: { sort }, set: community.sort)) {
        ForEach(ThreadSort.entries, id: \.self) { Label($0.label, systemImage: $0.symbol).tag($0) }
      }
      .pickerStyle(.inline)
      Button("Open the forum on AniList", systemImage: "arrow.up.right") { openURL(ThreadsKt.forumUrl(manga: manga)) }
    } label: {
      // A label in a list leaves its icon a column of its own.
      HStack(spacing: 6) {
        Image(systemName: "arrow.up.arrow.down")
        Text(sort.label).font(.app(.body))
      }
    }
    .labelStyle(.titleAndIcon)
    .menuStyle(.button)
    .buttonStyle(.borderless)
    .fixedSize()
    .accessibilityLabel("Sort, \(sort.label)")
  }
}

extension ThreadSort {
  fileprivate var symbol: String {
    switch self {
    case .latest: "clock"
    case .theNew: "sparkles"
    default: "flame"
    }
  }
}

extension OpenURLAction {
  func callAsFunction(_ url: String) {
    if let url = URL(string: url) { self(url) }
  }
}
