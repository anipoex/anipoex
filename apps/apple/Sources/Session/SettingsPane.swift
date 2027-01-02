import AuthenticationServices
import Shared
import SwiftUI

/// The index, the page opened from it and the manga opened from Activity.
struct SettingsPane: View {
  let app: AppModel
  /// Whether its tab is the open one.
  let active: Bool

  var body: some View {
    let model = app.settings
    // The Mac empties the path of a stack it takes away.
    let path = Binding(get: { model.path }, set: { if app.page == .settings { model.path = $0 } })
    NavigationStack(path: path) {
      SettingsIndexPage(model: model, session: app.session)
        .navigationDestination(for: SettingsStep.self) { step in
          switch step {
          case .page(let page): content(page).formStyle(.grouped).pageTitle(page.title)
          case .manga(let manga): FoundManga(app: app, manga: manga, active: active) { model.manga = $0 }
          }
        }
    }
  }

  @ViewBuilder private func content(_ page: SettingsPage) -> some View {
    switch page {
    case .account: AccountPage(model: app.session, tracker: app.tracker)
    case .activity: ActivityPage(app: app)
    case .home: Form { HomeLayoutRows(model: app.home) }
    case .sync: SyncSettings(model: app.sync)
    case .sources:
      Form { SourceSettingsSections(model: app.sourceSettings) }.onAppear { app.sourceSettings.dns.opened() }
    case .stats: StatsPage(model: app.stats) { app.settings.manga = $0 }
    case .appearance: AppearancePage(model: app.theme)
    case .about: AboutPage(version: app.version)
    case .downloads:
      DownloadSettings(model: app.downloads) { app.settings.showActivity(.downloads) }
    default: EmptyView()
    }
  }
}

private struct AccountPage: View {
  let model: SessionModel
  let tracker: TrackerModel
  @State private var asking: Confirm?
  /// What the question is about.
  @State private var signOut = {}

  var body: some View {
    Form {
      if let signedIn = model.state as? SessionStateSignedIn {
        LabeledContent {
          Button(app: "Sign out") { leave { model.session.signOut() } }
        } label: {
          Text(signedIn.viewer?.name ?? "Signed in")
          Text("AniList").font(.app(.footnote))
        }
        // What is sent there is what AniList has.
        SiteAccountSection(model: tracker) { leave { tracker.tracker.signOut() } }
      } else {
        LabeledContent("Sign in to see your library") {
          SignInButton(model: model)
        }
        if let problem = model.problem {
          Text(problem).foregroundStyle(.red)
        }
      }
    }
    .ask($asking) { signOut() }
  }

  /// Asks first when something would be lost.
  private func leave(_ signOut: @escaping () -> Void) {
    self.signOut = signOut
    asking = tracker.state.leaving()
    if asking == nil { signOut() }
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
