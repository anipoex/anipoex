import AuthenticationServices
import Shared
import SwiftUI

struct SettingsPage: View {
  let model: SessionModel
  let library: LibraryModel
  let home: HomeModel
  let sources: SourceSettingsModel
  let sync: SyncModel
  let downloads: DownloadsModel
  @State private var choosing = false
  /// Whose folder: a page can have one picker only.
  @State private var forDownloads = false

  var body: some View {
    Form {
      Section("AniList") {
        if let signedIn = model.state as? SessionStateSignedIn {
          LabeledContent(signedIn.viewer?.name ?? "Signed in") {
            Button(app: "Sign out") { model.session.signOut() }
          }
        } else {
          LabeledContent("Sign in to see your library") {
            SignInButton(model: model)
          }
          if let problem = model.problem {
            Text(problem).foregroundStyle(.red)
          }
        }
      }
      if !library.state.waiting.isEmpty {
        Section("Not sent yet") {
          ForEach(library.state.waiting, id: \.manga) { waiting in
            VStack(alignment: .leading) {
              Text(waiting.title.isEmpty ? "Manga \(waiting.manga)" : waiting.title)
              WaitingNote(waiting: waiting, library: library)
            }
          }
        }
      }
      Section("Home") {
        LabeledContent {
          Button(app: "Customize") { home.arranging = true }
        } label: {
          Text("Home layout")
          Text(home.layout.note).font(.app(.footnote)).foregroundStyle(Color.secondary)
        }
      }
      SyncSettingsSections(model: sync) { choose(forDownloads: false) }
      DownloadSettingsSection(model: downloads) { choose(forDownloads: true) }
      SourceSettingsSections(model: sources)
    }
    .formStyle(.grouped)
    .fileImporter(isPresented: $choosing, allowedContentTypes: [.folder]) {
      if forDownloads { downloads.use($0) } else { sync.use($0) }
    }
  }

  private func choose(forDownloads: Bool) {
    self.forDownloads = forDownloads
    choosing = true
  }
}

struct SignInButton: View {
  let model: SessionModel
  var font = Font.app(.body)
  @Environment(\.webAuthenticationSession) private var webAuthentication

  var body: some View {
    Button(app: "Sign in", font: font) { Task { await signIn() } }
  }

  private func signIn() async {
    guard let url = URL(string: model.session.signInUrl) else { return }
    do {
      let redirect = try await webAuthentication.authenticate(
        using: url, callback: .customScheme("anipoex"), additionalHeaderFields: [:])
      model.session.answer(redirect: redirect.absoluteString)
    } catch ASWebAuthenticationSessionError.canceledLogin {
      model.session.answer(redirect: nil)
    } catch {
      model.session.fail(problem: "Couldn't open the sign-in page.")
    }
  }
}
