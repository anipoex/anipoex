import Shared
import SwiftUI

/// Where extensions come from: add, trust and remove them.
struct ReposSheet: View {
  @Bindable var model: ExtensionsModel

  @State private var address = ""
  @State private var problem: String?
  @State private var busy = false
  /// Waiting for a yes to trust it, or to remove it.
  @State private var found: Repo?
  @State private var leaving: Repo?
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    let repos = model.state.repos
    NavigationStack {
      Form {
        Section {
          field
        } footer: {
          if let problem { Text(problem).font(.app(.footnote)).foregroundStyle(.red) }
        }
        Section {
          if repos.isEmpty { Text("No repositories").foregroundStyle(.secondary) }
          ForEach(repos, id: \.indexUrl, content: row)
        } footer: {
          if repos.isEmpty {
            Text("Add one by its URL to browse its extensions.").font(.app(.footnote)).foregroundStyle(Color.secondary)
          }
        }
      }
      .formStyle(.grouped)
      .sheetTitle("Repositories")
      .toolbar { ToolbarItem(placement: .cancellationAction) { Button(app: "Close") { dismiss() } } }
      .ask(
        Binding(
          get: { found.map(RepoKt.trusting(repo:)) ?? leaving.map(RepoKt.removing(repo:)) },
          set: {
            guard $0 == nil else { return }
            found = nil
            leaving = nil
          }),
        onConfirm: confirm)
    }
    .tell($model.problem, when: model.managing)
    #if os(macOS)
      .frame(width: 460, height: 420)
    #endif
  }

  private var field: some View {
    HStack {
      TextField("Repository URL", text: $address)
        .autocorrectionDisabled()
        #if os(iOS)
          .keyboardType(.URL)
          .textInputAutocapitalization(.never)
        #endif
        .onSubmit(add)
        .onChange(of: address) { problem = nil }
        .disabled(busy)
      if busy {
        ProgressView().controlSize(.small)
      } else {
        Button(action: add) {
          Label("Add repository", systemImage: "plus.circle.fill").labelStyle(.iconOnly)
            #if os(iOS)
              .frame(width: 44, height: 44, alignment: .trailing)
              .contentShape(.rect)
            #endif
        }
        .buttonStyle(.borderless)
        .disabled(address.trimmingCharacters(in: .whitespaces).isEmpty)
      }
    }
  }

  private func row(_ repo: Repo) -> some View {
    LabeledContent {
      RowMenu(title: "Actions for \(repo.name)") { actions(repo) }
    } label: {
      Text(repo.name)
      if let offered = model.state.offered(repo: repo) { Text(offered).font(.app(.subheadline)) }
    }
    .contentShape(.rect)
    .contextMenu { actions(repo) }
    .swipeActions(allowsFullSwipe: false) {
      Button("Remove", systemImage: "trash") { leaving = repo }.tint(.red)
    }
  }

  private func actions(_ repo: Repo) -> some View {
    Group {
      if let website = repo.website.flatMap(URL.init(string:)) {
        Link(destination: website) { Label("Open website", systemImage: "safari") }
      }
      Button("Copy URL", systemImage: "doc.on.doc") { copy(repo.indexUrl) }
      Button("Remove", systemImage: "trash", role: .destructive) { leaving = repo }
    }
    .labelStyle(.titleAndIcon)
  }

  private func add() {
    guard !busy, !address.trimmingCharacters(in: .whitespaces).isEmpty else { return }
    busy = true
    WatchKt.find(model.catalog, address: address) { answer in
      busy = false
      found = answer.repo
      problem = answer.problem
      if let problem { AccessibilityNotification.Announcement(problem).post() }
    }
  }

  private func confirm() {
    if let found {
      _ = model.catalog.trust(repo: found)
      address = ""
    } else if let leaving {
      model.catalog.removeRepo(repo: leaving)
    }
  }
}
