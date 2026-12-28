import UIKit
import WebKit

/// Solves a Cloudflare challenge in a WKWebView, then sends that site's
/// requests from it: some sites bind the clearance to its TLS fingerprint.
@MainActor
final class ChallengeHost {
  static let shared = ChallengeHost()

  // Under the runtime's 2-minute call timeout, which counts time spent here.
  private static let solveSeconds: Double = 60
  // A challenge that wants a tap shows itself; most solve on their own before.
  private static let showAfterSeconds: Double = 8
  // shortcut: no signal tells a check that wants a tap from one still running
  // (unaided ones pass in ~4 s); read the widget if Cloudflare exposes one.
  private static let askAfterSeconds: Double = 15
  // How long the banner says it passed before the sheet closes.
  private static let doneSeconds: Double = 1
  // A site's page stays loaded this long after its last request.
  private static let idleSeconds: Double = 600

  // Its own store: the pages are the sources' sites, not the app's.
  private let store = WKWebsiteDataStore.nonPersistent()
  private var pages: [String: (view: WKWebView, idle: Task<Void, Never>)] = [:]
  // The solve under way per host whose page closed: a second would replace
  // the first's page mid-fetch.
  private var reopening: [String: Task<Void, Error>] = [:]
  // One sheet at a time: a solve's dismiss closes the sheet presented over
  // its own, which left the first stuck on "Closing".
  private weak var shown: UIViewController?
  // Pages live in the window, off screen: WebKit pauses a page outside one.
  lazy var shelf: UIView = {
    let shelf = UIView(frame: CGRect(x: -2000, y: 0, width: 390, height: 700))
    shelf.isUserInteractionEnabled = false
    // Off screen and not the app's: VoiceOver would read the site.
    shelf.accessibilityElementsHidden = true
    keyWindow?.addSubview(shelf)
    return shelf
  }()

  /// Safari's user agent: WKWebView's lacks the `Version` and `Safari`
  /// tokens, which a bot check notices.
  static let userAgent: String = {
    let version = UIDevice.current.systemVersion
    let os = version.replacingOccurrences(of: ".", with: "_")
    return "Mozilla/5.0 (iPhone; CPU iPhone OS \(os) like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/\(version) Mobile/15E148 Safari/604.1"
  }()

  /// Answers `IosHost.call` with a `{"result"}`/`{"error"}` envelope,
  /// blocking its runtime thread until the main thread is done.
  nonisolated static func answer(_ method: String, _ argsJson: String) -> String {
    let done = DispatchSemaphore(value: 0)
    let reply = Box()
    Task { @MainActor in
      do {
        let args = try JSONSerialization.jsonObject(with: Data(argsJson.utf8)) as? [String: Any] ?? [:]
        let result: Any = switch method {
        case "solveChallenge": try await shared.solve(url: args["url"] as? String ?? "")
        case "fetch": try await shared.fetch(args)
        default: throw HostError("Unknown host method \(method)")
        }
        reply.value = envelope(["result": result])
      } catch {
        reply.value = envelope(["error": (error as? HostError)?.message ?? error.localizedDescription])
      }
      done.signal()
    }
    done.wait()
    return reply.value
  }

  private func solve(url: String) async throws -> [String: Any] {
    guard let target = URL(string: url), ["http", "https"].contains(target.scheme), let host = target.host else {
      throw HostError("Not a web URL")
    }
    for cookie in await store.httpCookieStore.allCookies() where cookie.name == "cf_clearance" && host.hasSuffix(cookie.domain.trimmingCharacters(in: ["."])) {
      await store.httpCookieStore.deleteCookie(cookie)
    }
    let configuration = WKWebViewConfiguration()
    configuration.websiteDataStore = store
    let view = WKWebView(frame: shelf.bounds, configuration: configuration)
    view.customUserAgent = Self.userAgent
    // The view holds its delegate weakly; this one must outlive the solve.
    let watcher = StatusWatcher()
    view.navigationDelegate = watcher
    shelf.addSubview(view)
    view.load(URLRequest(url: target))
    var sheet: (sheet: UIViewController, banner: WKWebView)?
    let started = Date()
    var asked = false
    defer { sheet?.sheet.dismiss(animated: true) }
    while Date().timeIntervalSince(started) < Self.solveSeconds {
      let cookies = await store.httpCookieStore.allCookies().filter { host.hasSuffix($0.domain.trimmingCharacters(in: ["."])) }
      // Cloudflare can let the browser through without issuing a clearance.
      if watcher.passed(view) || cookies.contains(where: { $0.name == "cf_clearance" }) {
        shelve(view)
        await settle(view, watcher, until: started.addingTimeInterval(Self.solveSeconds))
        if let banner = sheet?.banner, sheet?.sheet.presentingViewController != nil {
          _ = try? await banner.evaluateJavaScript(#"document.body.dataset.done = """#)
          await Self.fit(banner)
          try? await Task.sleep(for: .seconds(Self.doneSeconds))
        }
        keep(view, for: host)
        return ["cookies": cookies.map(Self.setCookie), "userAgent": Self.userAgent]
      }
      if sheet == nil, Date().timeIntervalSince(started) > Self.showAfterSeconds, shown?.presentingViewController == nil {
        sheet = present(view, host: host)
        shown = sheet?.sheet
      }
      if !asked, let banner = sheet?.banner, Date().timeIntervalSince(started) > Self.askAfterSeconds {
        asked = true
        _ = try? await banner.evaluateJavaScript(#"document.body.dataset.state = "ask""#)
        await Self.fit(banner)
      }
      if sheet != nil, sheet?.sheet.presentingViewController == nil { break }
      try await Task.sleep(for: .milliseconds(500))
    }
    view.removeFromSuperview()
    throw HostError(sheet?.sheet.presentingViewController == nil && sheet != nil ? "Cloudflare check closed" : "Cloudflare check timed out")
  }

  /// Shows a source's own page until the task is cancelled or the person
  /// closes it, which returns true.
  func show(_ view: WKWebView, host: String) async -> Bool {
    var sheet: UIViewController?
    while !Task.isCancelled {
      if let sheet {
        if sheet.presentingViewController == nil { break }
      } else if shown?.presentingViewController == nil {
        sheet = present(view, host: host, asking: true)?.sheet
        shown = sheet
      }
      try? await Task.sleep(for: .milliseconds(500))
    }
    guard let sheet else { return false }
    shelve(view)
    sheet.dismiss(animated: true)
    return !Task.isCancelled
  }

  /// Takes the page out of its sheet, which would pause it once closed, and
  /// leaves a still there.
  private func shelve(_ view: WKWebView) {
    if let stack = view.superview as? UIStackView, let still = view.snapshotView(afterScreenUpdates: false) {
      stack.insertArrangedSubview(still, at: 1)
    }
    shelf.addSubview(view)
    // The sheet's stack laid it out with constraints.
    view.translatesAutoresizingMaskIntoConstraints = true
    view.frame = shelf.bounds
  }

  /// Waits out the reload Cloudflare does once cleared, which kills the page's
  /// JavaScript. By status, not title: Cloudflare translates the title.
  private func settle(_ view: WKWebView, _ watcher: StatusWatcher, until deadline: Date) async {
    while Date() < deadline, !watcher.passed(view) {
      try? await Task.sleep(for: .milliseconds(250))
    }
  }

  private func fetch(_ args: [String: Any]) async throws -> [String: Any] {
    guard let url = args["url"] as? String, let host = URL(string: url)?.host else { throw HostError("Not a web URL") }
    // Closed while idle: solving again reopens it, once for all the requests
    // that find it closed together.
    if pages[host] == nil {
      let solving = reopening[host] ?? Task { [self] in
        defer { reopening[host] = nil }
        _ = try await solve(url: url)
      }
      reopening[host] = solving
      try await solving.value
    }
    guard let view = pages[host]?.view else { throw HostError("The site's page is gone") }
    keep(view, for: host)
    let headers = (args["headers"] as? [[String]] ?? []).filter { $0.count == 2 }
    // fetch drops a Cookie header, so the runtime's cookies join the store.
    let known = Set(await store.httpCookieStore.allCookies().map(\.name))
    for pair in (headers.first { $0[0].lowercased() == "cookie" }?[1] ?? "").split(separator: ";") {
      let parts = pair.trimmingCharacters(in: .whitespaces).split(separator: "=", maxSplits: 1).map(String.init)
      guard parts.count == 2, !known.contains(parts[0]),
            let cookie = HTTPCookie(properties: [.name: parts[0], .value: parts[1], .domain: host, .path: "/"]) else { continue }
      await store.httpCookieStore.setCookie(cookie)
    }
    let sent = headers.filter { !Self.forbidden.contains($0[0].lowercased()) }
    let reply: Any?
    do {
      reply = try await view.callAsyncJavaScript(
        Self.pageFetch,
        arguments: ["method": args["method"] as? String ?? "GET", "url": url, "headers": sent, "body": args["body"] as? String ?? NSNull()],
        contentWorld: .page
      )
    } catch {
      // WebKit's own message names what the page threw.
      throw HostError((error as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String ?? error.localizedDescription)
    }
    guard var result = reply as? [String: Any] else { throw HostError("The page's fetch returned nothing") }
    // fetch already decoded the body, so its encoding and length would lie.
    result["headers"] = (result["headers"] as? [[String]] ?? []).filter { !["content-encoding", "content-length"].contains($0[0]) }
    return result
  }

  private func keep(_ view: WKWebView, for host: String) {
    if let page = pages[host], page.view !== view {
      page.view.removeFromSuperview()
    }
    pages[host]?.idle.cancel()
    let idle = Task { @MainActor [weak self] in
      try? await Task.sleep(for: .seconds(Self.idleSeconds))
      guard !Task.isCancelled else { return }
      self?.pages[host]?.view.removeFromSuperview()
      self?.pages[host] = nil
    }
    pages[host] = (view, idle)
  }

  /// Shows the page for a person to solve in a sheet they can close, under
  /// a banner saying why it opened; `asking` when it's known to want a tap.
  private func present(_ view: WKWebView, host: String, asking: Bool = false) -> (sheet: UIViewController, banner: WKWebView)? {
    guard var top = keyWindow?.rootViewController else { return nil }
    while let presented = top.presentedViewController { top = presented }
    let sheet = UIViewController()
    sheet.title = host
    sheet.view.backgroundColor = .systemBackground
    // Desktop's note too (challenge-banner.html), as tall as its loaded text.
    let banner = WKWebView()
    banner.scrollView.isScrollEnabled = false
    banner.isOpaque = false
    if let resources = Bundle(for: ChallengeHost.self).url(forResource: "ExtensionRuntime", withExtension: "bundle"),
       let file = Bundle(url: resources)?.url(forResource: "challenge-banner", withExtension: "html"),
       var url = URLComponents(url: file, resolvingAgainstBaseURL: false) {
      url.queryItems = [URLQueryItem(name: "host", value: host)] + (asking ? [URLQueryItem(name: "ask", value: "")] : [])
      banner.loadFileURL(url.url ?? file, allowingReadAccessTo: file)
      Task { [weak banner] in
        // Measured once it has loaded: until then there's no header.
        for _ in 0..<40 {
          guard let banner else { return }
          if await Self.fit(banner) { return }
          try? await Task.sleep(for: .milliseconds(50))
        }
      }
    }
    let stack = UIStackView(arrangedSubviews: [banner, view])
    stack.axis = .vertical
    stack.translatesAutoresizingMaskIntoConstraints = false
    sheet.view.addSubview(stack)
    NSLayoutConstraint.activate([
      banner.heightAnchor.constraint(equalToConstant: 0),
      stack.topAnchor.constraint(equalTo: sheet.view.safeAreaLayoutGuide.topAnchor),
      stack.bottomAnchor.constraint(equalTo: sheet.view.bottomAnchor),
      stack.leadingAnchor.constraint(equalTo: sheet.view.leadingAnchor),
      stack.trailingAnchor.constraint(equalTo: sheet.view.trailingAnchor),
    ])
    let navigation = UINavigationController(rootViewController: sheet)
    sheet.navigationItem.leftBarButtonItem = UIBarButtonItem(primaryAction: UIAction(title: "Skip source") { [weak navigation] _ in
      navigation?.dismiss(animated: true)
    })
    top.present(navigation, animated: true)
    return (navigation, banner)
  }

  /// Sizes the banner to its text; false while it has none to measure.
  @discardableResult
  private static func fit(_ banner: WKWebView) async -> Bool {
    let height = try? await banner.evaluateJavaScript(#"document.querySelector("header")?.offsetHeight ?? 0"#) as? Double
    guard let height, height > 0 else { return false }
    banner.constraints.first { $0.firstAttribute == .height }?.constant = height
    return true
  }

  private var keyWindow: UIWindow? {
    UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first
  }

  private static func setCookie(_ cookie: HTTPCookie) -> String {
    var parts = ["\(cookie.name)=\(cookie.value)", "Domain=\(cookie.domain)", "Path=\(cookie.path)"]
    if let expires = cookie.expiresDate { parts.append("Max-Age=\(max(0, Int(expires.timeIntervalSinceNow)))") }
    return parts.joined(separator: "; ")
  }

  // A page's fetch refuses these; the browser sends its own.
  private static let forbidden: Set<String> = ["cookie", "user-agent", "referer", "host", "connection", "accept-encoding", "content-length"]

  // The page's own same-origin fetch, so WebKit adds the cookies and
  // headers it sends the site itself. Bodies travel as base64.
  private static let pageFetch = """
    const bytes = body ? Uint8Array.from(atob(body), (c) => c.charCodeAt(0)) : undefined;
    const response = await fetch(url, { method, headers, body: bytes, credentials: "include" });
    const data = new Uint8Array(await response.arrayBuffer());
    let binary = "";
    for (let i = 0; i < data.length; i += 0x8000) binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
    return { status: response.status, url: response.url, headers: [...response.headers], body: btoa(binary) };
    """

  nonisolated static func envelope(_ object: [String: Any]) -> String {
    guard let data = try? JSONSerialization.data(withJSONObject: object), let json = String(data: data, encoding: .utf8) else {
      return #"{"error":"Could not encode the host's reply"}"#
    }
    return json
  }
}

/// A challenge answers with an error status; the site itself doesn't, whether
/// it cleared this browser or never challenged it.
@MainActor
private final class StatusWatcher: NSObject, WKNavigationDelegate {
  private var status: Int?

  func passed(_ view: WKWebView) -> Bool {
    !view.isLoading && (status ?? 400) < 400
  }

  func webView(
    _ webView: WKWebView,
    decidePolicyFor navigationResponse: WKNavigationResponse,
    decisionHandler: @escaping @MainActor (WKNavigationResponsePolicy) -> Void
  ) {
    if navigationResponse.isForMainFrame {
      status = (navigationResponse.response as? HTTPURLResponse)?.statusCode
    }
    decisionHandler(.allow)
  }
}

struct HostError: Error {
  let message: String
  init(_ message: String) { self.message = message }
}

final class Box: @unchecked Sendable {
  var value = #"{"error":"The host did not answer"}"#
}
