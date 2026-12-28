import Shared
import SwiftUI

/// Provisional: walks from an APK's address to a page, to try the engine on each system.
struct ExtensionsPage: View {
  let extensions: Extensions
  @State private var installs = 0

  var body: some View {
    NavigationStack {
      VStack(spacing: 0) {
        InstallForm(extensions: extensions) { installs += 1 }
        Loading { try await extensions.sources() } content: { sources in
          List(sources, id: \.id) { source in
            NavigationLink("\(source.name) (\(source.lang))") { PopularPage(extensions: extensions, source: source) }
          }
        }
        .id(installs)
      }
      .navigationTitle("Extensions")
    }
  }
}

private struct InstallForm: View {
  let extensions: Extensions
  let onInstalled: () -> Void
  @State private var address = ""
  @State private var key = ""
  @State private var problem: String?
  @State private var busy = false

  var body: some View {
    VStack(alignment: .leading) {
      TextField("APK address", text: $address)
      TextField("Signing key", text: $key)
      Button(busy ? "Installing…" : "Install") { Task { await install() } }
        .disabled(busy || address.isEmpty || key.isEmpty)
      if let problem { Text(problem).foregroundStyle(.red) }
    }
    .textFieldStyle(.roundedBorder)
    .autocorrectionDisabled()
    .padding()
  }

  private func install() async {
    busy = true
    problem = nil
    do {
      try await extensions.install(apkUrl: address, signingKey: key)
      onInstalled()
    } catch {
      problem = error.localizedDescription
    }
    busy = false
  }
}

private struct PopularPage: View {
  let extensions: Extensions
  let source: Source

  var body: some View {
    Loading { try await extensions.popular(source: source) } content: { found in
      List(found, id: \.url) { manga in
        NavigationLink(manga.title) { ChaptersPage(extensions: extensions, source: source, manga: manga) }
      }
    }
    .navigationTitle(source.name)
  }
}

private struct ChaptersPage: View {
  let extensions: Extensions
  let source: Source
  let manga: SourceManga

  var body: some View {
    Loading { try await extensions.chapters(source: source, manga: manga) } content: { chapters in
      List(chapters, id: \.url) { chapter in
        NavigationLink(chapter.name) {
          Loading { try await extensions.open(source: source, chapter: chapter) } content: { PagesView(chapter: $0) }
            .navigationTitle(chapter.name)
        }
      }
    }
    .navigationTitle(manga.title)
  }
}

private struct PagesView: View {
  let chapter: OpenChapter

  var body: some View {
    ScrollView {
      LazyVStack(spacing: 0) {
        ForEach(0..<Int(chapter.size), id: \.self) { index in
          Loading { try await chapter.image(index: Int32(index)) } content: { file in
            AsyncImage(url: URL(string: file)) { $0.resizable().scaledToFit() } placeholder: { ProgressView() }
              .accessibilityLabel("Page \(index + 1)")
          }
          .frame(minHeight: 320)
        }
      }
    }
    .onDisappear { chapter.close() }
  }
}

private struct Loading<Value, Content: View>: View {
  let load: () async throws -> Value
  @ViewBuilder let content: (Value) -> Content

  @State private var result: Result<Value, Error>?
  @State private var attempt = 0

  var body: some View {
    ZStack {
      switch result {
      case .success(let value): content(value)
      case .failure(let error):
        VStack {
          Text(error.localizedDescription).foregroundStyle(.red)
          Button("Try again") {
            result = nil
            attempt += 1
          }
        }
        .padding()
      case nil: ProgressView()
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .task(id: attempt) {
      // Back from a pushed page, it runs again.
      guard result == nil else { return }
      do { result = .success(try await load()) } catch { result = .failure(error) }
    }
  }
}
