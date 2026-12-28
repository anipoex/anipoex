import UIKit
import WebKit

/// The runtime's `android.webkit.WebView`: a WKWebView each, off screen in the
/// key window, whose events the runtime long-polls with `wvEvents`.
@MainActor
final class WebViewHost {
  static let shared = WebViewHost()

  // How long `wvEvents` waits for an event before it answers none.
  static let pollSeconds: Double = 20

  // One store for every WebView, as Android's CookieManager is app-wide; not
  // the challenge's, whose pages are its own.
  private let store = WKWebsiteDataStore.nonPersistent()
  private var pages: [Int: WebViewPage] = [:]
  private var nextId = 0
  private var blocker: WKContentRuleList?
  // The last cookie report, by name, domain and path: one missing from the
  // next was deleted.
  private var reported: [String: [String: Any]] = [:]

  // Android's blockNetworkImage: only network images, a data: one still shows.
  private static let blockImages = #"[{"trigger":{"url-filter":"^https?:","resource-type":["image"]},"action":{"type":"block"}}]"#

  /// Answers `IosHost.call` with a `{"result"}`/`{"error"}` envelope,
  /// blocking its runtime thread until the main thread is done.
  nonisolated static func answer(_ method: String, _ argsJson: String) -> String {
    let done = DispatchSemaphore(value: 0)
    let reply = Box()
    Task { @MainActor in
      do {
        let args = try JSONSerialization.jsonObject(with: Data(argsJson.utf8)) as? [String: Any] ?? [:]
        reply.value = ChallengeHost.envelope(["result": try await shared.call(method, args)])
      } catch {
        reply.value = ChallengeHost.envelope(["error": (error as? HostError)?.message ?? error.localizedDescription])
      }
      done.signal()
    }
    done.wait()
    return reply.value
  }

  private func call(_ method: String, _ args: [String: Any]) async throws -> Any {
    let id = (args["id"] as? NSNumber)?.intValue ?? -1
    switch method {
    case "wvCreate":
      nextId += 1
      let page = WebViewPage(store: store, frame: ChallengeHost.shared.shelf.bounds)
      ChallengeHost.shared.shelf.addSubview(page.view)
      pages[nextId] = page
      return ["id": nextId, "userAgent": ChallengeHost.userAgent]
    case "wvEvents":
      guard let page = pages[id] else { return ["events": [], "closed": true] }
      let reply = await page.poll()
      if page.closed { pages[id] = nil }
      return reply
    case "wvRespond":
      pages[id]?.answer((args["requestId"] as? NSNumber)?.intValue ?? -1, args["response"])
      return NSNull()
    case "wvStop":
      pages[id]?.view.stopLoading()
      return NSNull()
    case "wvShow":
      pages[id]?.show()
      return NSNull()
    case "wvHide":
      pages[id]?.showing?.cancel()
      return NSNull()
    case "wvDestroy":
      // The JVM stops polling at destroy, so the page goes now; a late poll
      // gets `closed`.
      pages[id]?.close()
      pages[id] = nil
      return NSNull()
    case "wvLoad", "wvLoadData":
      guard let page = pages[id] else { throw HostError("This WebView is closed") }
      try await load(page, args, data: method == "wvLoadData")
      // The user agent it runs as (Safari's where the extension asked for
      // Chrome's), which the runtime then uses for the site.
      return ["userAgent": page.view.customUserAgent ?? ChallengeHost.userAgent]
    case "wvEvaluate":
      guard let page = pages[id] else { throw HostError("This WebView is closed") }
      let script = args["script"] as? String ?? ""
      guard let frame = args["frame"] as? String else { return await page.evaluate(script) }
      return await page.evaluate(script, frame: frame, world: args["world"] as? String ?? "")
    default:
      throw HostError("Unknown host method \(method)")
    }
  }

  private func load(_ page: WebViewPage, _ args: [String: Any], data: Bool) async throws {
    let settings = args["settings"] as? [String: Any] ?? [:]
    page.apply(settings, blocker: settings["blockImages"] as? Bool == true ? await imageBlocker() : nil)
    for cookie in (args["cookies"] as? [[String: Any]] ?? []).compactMap(Self.cookie) {
      await store.httpCookieStore.setCookie(cookie)
    }
    guard !page.closed else { throw HostError("This WebView is closed") }
    if data {
      let base = URL(string: args["baseUrl"] as? String ?? "") ?? URL(string: "about:blank")!
      let mimeType = (args["mimeType"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? "text/html"
      // `data` arrives as a decoded string, so its bytes are UTF-8 whatever
      // `encoding` it came with.
      page.view.load(Data((args["data"] as? String ?? "").utf8), mimeType: mimeType, characterEncodingName: "utf-8", baseURL: base)
    } else {
      guard let url = URL(string: args["url"] as? String ?? "") else { throw HostError("Not a URL") }
      var request = URLRequest(url: url)
      for (name, value) in args["headers"] as? [String: String] ?? [:] {
        request.setValue(value, forHTTPHeaderField: name)
      }
      // shortcut: WebKit lets an app set headers on the page's own request
      // only, so a source that needs one on the rest fails here.
      for header in settings["headers"] as? [[String: String]] ?? [] where Self.matches(url, header["origins"]) {
        request.setValue(header["value"], forHTTPHeaderField: header["name"] ?? "")
      }
      page.view.load(request)
    }
  }

  private static func matches(_ url: URL, _ origins: String?) -> Bool {
    let origin = "\(url.scheme ?? "")://\(url.host ?? "")" + (url.port.map { ":\($0)" } ?? "")
    return origin.range(of: origins ?? "", options: .regularExpression) != nil
  }

  private func imageBlocker() async -> WKContentRuleList? {
    if blocker == nil {
      blocker = try? await WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "block-network-images", encodedContentRuleList: Self.blockImages)
    }
    return blocker
  }

  private static func cookie(_ fields: [String: Any]) -> HTTPCookie? {
    guard let name = fields["name"] as? String, let value = fields["value"] as? String, let domain = fields["domain"] as? String else { return nil }
    let bare = domain.trimmingCharacters(in: ["."])
    var properties: [HTTPCookiePropertyKey: Any] = [
      .name: name,
      .value: value,
      .path: fields["path"] as? String ?? "/",
      // A domain without a leading dot is that host only.
      .domain: fields["hostOnly"] as? Bool == true ? bare : "." + bare,
    ]
    if let expiresAt = fields["expiresAt"] as? NSNumber {
      properties[.expires] = Date(timeIntervalSince1970: expiresAt.doubleValue / 1000)
    }
    if fields["secure"] as? Bool == true { properties[.secure] = "TRUE" }
    if fields["httpOnly"] as? Bool == true { properties[HTTPCookiePropertyKey("HttpOnly")] = "TRUE" }
    return HTTPCookie(properties: properties)
  }

  /// Cookies gone since the last report come back expired, so the runtime's
  /// CookieManager drops them too (a logout, a rotated session).
  func cookieReport() async -> [[String: Any]] {
    let cookies = await store.httpCookieStore.allCookies().map(Self.fields)
    let now = Dictionary(cookies.map { (Self.key($0), $0) }, uniquingKeysWith: { _, last in last })
    let deleted = reported.filter { now[$0.key] == nil }.values.map { $0.merging(["expiresAt": 0]) { _, zero in zero } }
    reported = now
    return cookies + deleted
  }

  static func cookies(in store: WKWebsiteDataStore, for url: URL?) async -> [[String: Any]] {
    guard let url, let host = url.host?.lowercased() else { return [] }
    let path = url.path.isEmpty ? "/" : url.path
    return await store.httpCookieStore.allCookies().filter { cookie in
      let domain = cookie.domain.lowercased()
      let matches = domain.hasPrefix(".") ? host == domain.dropFirst() || host.hasSuffix(domain) : host == domain
      return matches && path.hasPrefix(cookie.path)
    }.map(fields)
  }

  private static func key(_ fields: [String: Any]) -> String {
    "\(fields["name"] ?? "")|\(fields["domain"] ?? "")|\(fields["path"] ?? "")"
  }

  private static func fields(_ cookie: HTTPCookie) -> [String: Any] {
    [
      "name": cookie.name,
      "value": cookie.value,
      "domain": cookie.domain.trimmingCharacters(in: ["."]),
      "path": cookie.path,
      "expiresAt": cookie.expiresDate.map { Int64($0.timeIntervalSince1970 * 1000) } ?? NSNull(),
      "secure": cookie.isSecure,
      "httpOnly": cookie.isHTTPOnly,
      "hostOnly": !cookie.domain.hasPrefix("."),
    ]
  }
}

/// Popups are refused by having no WKUIDelegate, which opens no window.
@MainActor
private final class WebViewPage: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
  let view: WKWebView
  private(set) var closed = false
  private(set) var showing: Task<Void, Never>?
  private let controller = WKUserContentController()
  private var queue: [[String: Any]] = []
  private var waiter: CheckedContinuation<Void, Never>?
  private var timeout: Task<Void, Never>?
  private var javaScriptEnabled = true

  private var nextRequest = 0
  private var queued: Task<Void, Never>?
  // The page's fetch and XHR calls awaiting the runtime's answer, by request
  // id: the frame and the script's own id.
  private var holding: [Int: (frame: WKFrameInfo, id: Int)] = [:]
  // The frame of each message posted since the page loaded, for its replies.
  private var frames: [String: WKFrameInfo] = [:]
  private var messageWorlds: Set<String> = []

  init(store: WKWebsiteDataStore, frame: CGRect) {
    let configuration = WKWebViewConfiguration()
    configuration.websiteDataStore = store
    configuration.userContentController = controller
    // Off screen, so nothing plays: media waits for a tap, inline rather than
    // full screen.
    configuration.mediaTypesRequiringUserActionForPlayback = .all
    configuration.allowsInlineMediaPlayback = true
    view = WKWebView(frame: frame, configuration: configuration)
    super.init()
    view.customUserAgent = ChallengeHost.userAgent
    view.navigationDelegate = self
    controller.add(self, name: Self.jsHandler)
    controller.add(self, name: Self.consoleHandler)
    controller.add(self, name: Self.requestHandler)
  }

  /// A load's settings, from that load on; user scripts from the next document.
  func apply(_ settings: [String: Any], blocker: WKContentRuleList?) {
    // WebKit can't pass for Chromium: a Chrome user agent on it reads as
    // spoofed and bot checks refuse the page, so it keeps Safari's.
    let userAgent = settings["userAgent"] as? String
    view.customUserAgent = userAgent.flatMap { $0.contains("Chrome/") ? nil : $0 } ?? ChallengeHost.userAgent
    javaScriptEnabled = settings["javaScriptEnabled"] as? Bool ?? true
    controller.removeAllContentRuleLists()
    if let blocker { controller.add(blocker) }
    var interfaces: [String: [String]] = [:]
    for interface in settings["interfaces"] as? [[String: Any]] ?? [] {
      if let name = interface["name"] as? String { interfaces[name] = interface["methods"] as? [String] ?? [] }
    }
    let json = (try? JSONSerialization.data(withJSONObject: interfaces)).map { String(decoding: $0, as: UTF8.self) } ?? "{}"
    controller.removeAllUserScripts()
    controller.addUserScript(WKUserScript(source: Self.console, injectionTime: .atDocumentStart, forMainFrameOnly: false))
    controller.addUserScript(WKUserScript(source: "(\(Self.bridge))(\(json));", injectionTime: .atDocumentStart, forMainFrameOnly: false))
    controller.addUserScript(WKUserScript(source: Self.requests, injectionTime: .atDocumentStart, forMainFrameOnly: false))
    for listener in settings["listeners"] as? [[String: String]] ?? [] {
      let world = listener["world"] ?? ""
      if messageWorlds.insert(world).inserted { controller.add(self, contentWorld: Self.world(world), name: Self.messageHandler) }
      let source = "(\(Self.listener))(\(Self.json(listener["name"])));"
      addScript(source, origins: listener["origins"], world: world)
    }
    for script in settings["scripts"] as? [[String: Any]] ?? [] {
      addScript(script["source"] as? String ?? "", origins: script["origins"] as? String, world: script["world"] as? String ?? "",
                atEnd: script["atEnd"] as? Bool ?? false)
    }
  }

  private func addScript(_ source: String, origins: String?, world: String, atEnd: Bool = false) {
    // As is where every origin may run it: in a block, its declarations
    // wouldn't reach the scripts after it.
    let guarded = origins == "^(?:.*)$" ? source : "if (new RegExp(\(Self.json(origins))).test(self.origin)) {\n\(source)\n}"
    controller.addUserScript(WKUserScript(source: guarded, injectionTime: atEnd ? .atDocumentEnd : .atDocumentStart, forMainFrameOnly: false,
                                          in: Self.world(world)))
  }

  private static func world(_ name: String) -> WKContentWorld {
    name.isEmpty ? .page : .world(name: name)
  }

  /// Android's evaluateJavascript: the completion value as JSON, "null" for
  /// anything JSON can't hold or a thrown error.
  func evaluate(_ script: String) async -> String {
    // The completion-handler form: the async one traps on an undefined value.
    await withCheckedContinuation { continuation in
      view.evaluateJavaScript(script) { value, _ in
        continuation.resume(returning: Self.json(value))
      }
    }
  }

  /// In the frame that posted a message, "null" once the page left.
  func evaluate(_ script: String, frame: String, world: String) async -> String {
    guard let frame = frames[frame] else { return "null" }
    return await withCheckedContinuation { continuation in
      view.evaluateJavaScript(script, in: frame, in: Self.world(world)) { result in
        continuation.resume(returning: Self.json(try? result.get()))
      }
    }
  }

  func poll() async -> [String: Any] {
    if queue.isEmpty, !closed {
      // A poll already waiting answers empty; the newer one gets what's next.
      wake()
      timeout = Task { [weak self] in
        try? await Task.sleep(for: .seconds(WebViewHost.pollSeconds))
        if !Task.isCancelled { self?.wake() }
      }
      await withCheckedContinuation { waiter = $0 }
    }
    let events = queue
    queue = []
    return ["events": events, "closed": closed]
  }

  /// Over the app, for the person to answer what the source's page asks.
  func show() {
    let last = showing
    last?.cancel()
    showing = Task {
      await last?.value
      let dismissed = await ChallengeHost.shared.show(view, host: view.url?.host ?? "")
      if closed { view.removeFromSuperview() } else if dismissed { emit(["type": "dismissed"]) }
    }
  }

  func close() {
    guard !closed else { return }
    closed = true
    showing?.cancel()
    view.stopLoading()
    view.navigationDelegate = nil
    // The controller holds its handlers strongly: this page, which holds the
    // view that holds the controller.
    controller.removeAllScriptMessageHandlers()
    controller.removeAllUserScripts()
    view.removeFromSuperview()
    wake()
  }

  func emit(_ event: [String: Any]) {
    guard !closed else { return }
    queue.append(event)
    wake()
  }

  private func wake() {
    timeout?.cancel()
    timeout = nil
    let waiting = waiter
    waiter = nil
    waiting?.resume()
  }

  func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, preferences: WKWebpagePreferences,
               decisionHandler: @escaping @MainActor (WKNavigationActionPolicy, WKWebpagePreferences) -> Void) {
    preferences.allowsContentJavaScript = javaScriptEnabled
    let request = navigationAction.request
    if let url = request.url, ["http", "https"].contains(url.scheme) {
      report(url.absoluteString, method: request.httpMethod ?? "GET", headers: request.allHTTPHeaderFields ?? [:],
             mainFrame: navigationAction.targetFrame?.isMainFrame ?? true)
    }
    decisionHandler(.allow, preferences)
  }

  func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
    frames = [:]
    emit(["type": "pageStarted", "url": webView.url?.absoluteString ?? ""])
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    let url = webView.url
    let store = webView.configuration.websiteDataStore
    Task {
      let cookies = await WebViewHost.cookies(in: store, for: url)
      emit(["type": "pageFinished", "url": url?.absoluteString ?? "", "cookies": cookies])
    }
  }

  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
    failed(error)
  }

  func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
    failed(error)
  }

  // Only the main frame's: WebKit tells a navigation delegate nothing about
  // a subresource or a frame failing.
  private func failed(_ error: Error) {
    let error = error as NSError
    // A stop or a load replaced by another, which Android doesn't report.
    guard error.code != NSURLErrorCancelled else { return }
    let url = error.userInfo[NSURLErrorFailingURLStringErrorKey] as? String ?? view.url?.absoluteString ?? ""
    emit(["type": "error", "url": url, "description": error.localizedDescription, "mainFrame": true])
  }

  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    // WebKit doesn't say if the process crashed or was reclaimed for memory.
    emit(["type": "gone", "crashed": true])
  }

  func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
    // The page's own data: anything off-shape is dropped or coerced.
    guard let body = message.body as? [String: Any] else { return }
    if message.name == Self.consoleHandler {
      let level = body["level"] as? String ?? "log"
      emit([
        "type": "console",
        "level": ["log", "info", "warn", "error", "debug"].contains(level) ? level : "log",
        "message": body["message"] as? String ?? "",
        "source": body["source"] as? String ?? "",
        "line": (body["line"] as? NSNumber)?.intValue ?? 0,
      ])
    } else if message.name == Self.messageHandler {
      guard let name = body["name"] as? String, let text = body["message"] as? String else { return }
      let frame = UUID().uuidString
      frames[frame] = message.frameInfo
      let origin = message.frameInfo.securityOrigin
      withCookies([
        "type": "message",
        "name": name,
        "world": message.world.name ?? "",
        "message": text,
        "origin": origin.host.isEmpty ? "null" : "\(origin.protocol)://\(origin.host)" + (origin.port == 0 ? "" : ":\(origin.port)"),
        "mainFrame": message.frameInfo.isMainFrame,
        "frame": frame,
      ])
    } else if message.name == Self.requestHandler {
      guard let url = body["url"] as? String else { return }
      let held = (body["id"] as? NSNumber).map { (frame: message.frameInfo, id: $0.intValue) }
      report(url, method: body["method"] as? String ?? "GET", headers: body["headers"] as? [String: String] ?? [:], mainFrame: false, held: held)
    } else if let name = body["name"] as? String, let method = body["method"] as? String {
      withCookies(["type": "js", "name": name, "method": method, "args": body["args"] as? [String] ?? []])
    }
  }

  // shortcut: WebKit can't hold http(s) requests, so only fetch and XHR wait;
  // navigations are only reported, enough for sources that use an API call.
  private func report(_ url: String, method: String, headers: [String: String], mainFrame: Bool, held: (frame: WKFrameInfo, id: Int)? = nil) {
    nextRequest += 1
    if let held { holding[nextRequest] = held }
    withCookies(["type": "request", "requestId": nextRequest, "url": url, "method": method.uppercased(), "headers": headers, "mainFrame": mainFrame])
  }

  /// `wvRespond`: the page's held call gets the runtime's response, or null
  /// to go to the network.
  func answer(_ requestId: Int, _ response: Any?) {
    guard let held = holding.removeValue(forKey: requestId) else { return }
    let json = response.flatMap { $0 is NSNull ? nil : try? JSONSerialization.data(withJSONObject: $0) }.map { String(decoding: $0, as: UTF8.self) } ?? "null"
    view.evaluateJavaScript("window.\(Self.answerName)(\(held.id), \(json))", in: held.frame, in: .page) { _ in }
  }

  // Cookies first: WebKit's cookie observer doesn't fire for this store, and
  // the extension's next request needs them. Chained, so events keep order.
  private func withCookies(_ event: [String: Any]) {
    let previous = queued
    queued = Task { @MainActor in
      await previous?.value
      emit(["type": "cookies", "cookies": await WebViewHost.shared.cookieReport()])
      emit(event)
    }
  }

  nonisolated private static func json(_ value: Any?) -> String {
    // The array check keeps an unserializable value (a date) from raising
    // inside JSONSerialization.
    guard let value, JSONSerialization.isValidJSONObject([value]),
          let data = try? JSONSerialization.data(withJSONObject: value, options: [.fragmentsAllowed, .withoutEscapingSlashes]) else { return "null" }
    return String(decoding: data, as: UTF8.self)
  }

  private static let jsHandler = "anipoexInterface"
  private static let consoleHandler = "anipoexConsole"
  private static let requestHandler = "anipoexRequest"
  private static let messageHandler = "anipoexMessage"

  private static let answerName = "__anipoexAnswer"

  // The page's fetch and XHR wait for the runtime's interceptor (null sends
  // them), up to 15 s. A WeakMap keeps nothing on the page's own objects.
  private static let requests = """
    (() => {
      const handler = webkit.messageHandlers.\(requestHandler);
      const waiting = new Map();
      let next = 0;
      // With the headers WebKit adds itself, as Android's interceptor sees
      // them: sources replay a request with them.
      const withBrowserHeaders = (url, method, headers) => {
        const out = { "user-agent": navigator.userAgent, referer: location.href, ...headers };
        if (method !== "GET" || url.origin !== location.origin) out.origin ??= location.origin;
        return out;
      };
      const ask = (url, method, headers) => new Promise((resolve) => {
        const id = ++next;
        waiting.set(id, resolve);
        setTimeout(() => { if (waiting.delete(id)) resolve(null); }, 15000);
        try {
          const target = new URL(url, location.href);
          const verb = (method || "GET").toUpperCase();
          handler.postMessage({ id, url: target.href, method: verb, headers: withBrowserHeaders(target, verb, headers) });
        } catch { waiting.delete(id); resolve(null); }
      });
      Object.defineProperty(window, "\(answerName)", {
        value: (id, answer) => { const resolve = waiting.get(id); if (resolve) { waiting.delete(id); resolve(answer); } },
      });
      const bytes = (data) => Uint8Array.from(atob(data || ""), (c) => c.charCodeAt(0));
      const noBody = (status) => [101, 204, 205, 304].includes(status);
      const headersOf = (init) => {
        const out = {};
        try { new Headers(init || {}).forEach((value, name) => { out[name] = value; }); } catch {}
        return out;
      };
      const fetch = window.fetch;
      window.fetch = function (input, init) {
        const request = input instanceof Request ? input : null;
        const self = this, args = arguments;
        return ask(request ? request.url : String(input), (init && init.method) || (request && request.method),
          headersOf((init && init.headers) || (request && request.headers)))
          .then((answer) => answer
            ? new Response(noBody(answer.status) ? null : bytes(answer.body),
              { status: answer.status, statusText: answer.reason || "", headers: answer.headers || {} })
            : fetch.apply(self, args));
      };
      const calls = new WeakMap();
      const { open, setRequestHeader, send } = XMLHttpRequest.prototype;
      XMLHttpRequest.prototype.open = function (method, url) {
        calls.set(this, { method, url: String(url), headers: {} });
        return open.apply(this, arguments);
      };
      XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
        const call = calls.get(this);
        if (call) call.headers[String(name).toLowerCase()] = String(value);
        return setRequestHeader.apply(this, arguments);
      };
      XMLHttpRequest.prototype.send = function () {
        const call = calls.get(this);
        if (!call) return send.apply(this, arguments);
        const xhr = this, args = arguments;
        ask(call.url, call.method, call.headers).then((answer) => {
          if (!answer) return send.apply(xhr, args);
          const text = new TextDecoder().decode(bytes(answer.body));
          const headers = Object.fromEntries(Object.entries(answer.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
          const define = (name, value) => Object.defineProperty(xhr, name, { configurable: true, get: () => value });
          define("readyState", 4);
          define("status", answer.status);
          define("statusText", answer.reason || "");
          define("responseURL", call.url);
          define("responseText", text);
          const body = bytes(answer.body);
          define("response", xhr.responseType === "json" ? (() => { try { return JSON.parse(text); } catch { return null; } })()
            : xhr.responseType === "arraybuffer" ? body.buffer : xhr.responseType === "blob" ? new Blob([body]) : text);
          xhr.getResponseHeader = (name) => headers[String(name).toLowerCase()] ?? null;
          xhr.getAllResponseHeaders = () => Object.entries(headers).map(([k, v]) => k + ": " + v).join("\\r\\n");
          for (const type of ["readystatechange", "load", "loadend"]) xhr.dispatchEvent(new Event(type));
        });
      };
    })();
    """

  // Fire and forget, as the protocol has no return value; the handler is
  // taken first, so a page that drops `window.webkit` still reaches it.
  private static let bridge = """
    (interfaces) => {
      const handler = webkit.messageHandlers.\(jsHandler);
      for (const [name, methods] of Object.entries(interfaces)) {
        const target = (window[name] = {});
        for (const method of methods) {
          target[method] = (...args) => { handler.postMessage({ name, method, args: args.map(String) }); };
        }
      }
    }
    """

  // Android's WebMessageListener object; the runtime's replies reach it as
  // message events.
  private static let listener = """
    (name) => {
      const handler = webkit.messageHandlers.\(messageHandler);
      const target = new EventTarget();
      target.postMessage = (message) => { handler.postMessage({ name, message: String(message) }); };
      target.onmessage = null;
      globalThis[name] = target;
    }
    """

  // shortcut: every message's source is the page and its line 0; read the
  // caller from `new Error().stack` if a source needs them.
  private static let console = """
    (() => {
      const handler = webkit.messageHandlers.\(consoleHandler);
      const post = (level, message, source, line) => {
        try { handler.postMessage({ level, message, source, line }); } catch {}
      };
      for (const level of ["log", "info", "warn", "error", "debug"]) {
        const original = console[level];
        console[level] = function (...args) {
          try { post(level, args.map(String).join(" "), location.href, 0); } catch {}
          return original.apply(this, args);
        };
      }
      addEventListener("error", (event) => post("error", event.message, event.filename, event.lineno));
    })();
    """
}
