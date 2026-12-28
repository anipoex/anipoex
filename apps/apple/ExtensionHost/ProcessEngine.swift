#if os(macOS)
  import Foundation

  /// The engine in a Java process of its own, a line of JSON each way. It leaves
  /// when its input closes, so it never outlives the app.
  public final class HostedEngine: @unchecked Sendable {
    private let data = URL.applicationSupportDirectory.appending(path: "\(Bundle.main.bundleIdentifier!)/extensions")
    private let lock = NSLock()
    private var input: FileHandle?
    private var waiting: [Int: (String) -> Void] = [:]
    private var last = 0

    public init() {
      // Writing to a Java that died would end the app.
      signal(SIGPIPE, SIG_IGN)
    }

    public func call(method: String, args: String, reply: @escaping (String) -> Void) {
      lock.lock()
      do {
        let engine = try input ?? launch()
        input = engine
        last += 1
        waiting[last] = reply
        send(#"{"id":\#(last),"method":"\#(method)","args":\#(args)}"#, to: engine)
        lock.unlock()
      } catch {
        lock.unlock()
        reply(ChallengeHost.envelope(["error": "Couldn't start the extension engine: \(error.localizedDescription)"]))
      }
    }

    /// With the lock held. A failed write needs nothing: the output ends too.
    private func send(_ line: String, to engine: FileHandle) {
      try? engine.write(contentsOf: Data((line + "\n").utf8))
    }

    private func launch() throws -> FileHandle {
      let runtime = Bundle.main.resourceURL!.appending(path: "runtime")
      let log = data.appending(path: "server.log")
      try FileManager.default.createDirectory(at: data, withIntermediateDirectories: true)
      // Emptied once per run of the app: a crash's trace survives the restart.
      if last == 0 { try Data().write(to: log) }
      let errors = try FileHandle(forWritingTo: log)
      try errors.seekToEnd()

      let java = Process()
      let stdin = Pipe()
      let stdout = Pipe()
      java.executableURL = runtime.appending(path: "jre/bin/java")
      java.arguments = [
        "-Xmx512m", "-XX:+ExitOnOutOfMemoryError", "-Xbootclasspath/a:\(runtime.path)/boot/jul-shim.jar",
        "-cp", "\(runtime.path)/lib/*", "anipoex.server.MainKt", data.path,
      ]
      java.standardInput = stdin
      java.standardOutput = stdout
      java.standardError = errors
      try java.run()
      let engine = stdin.fileHandleForWriting
      Thread { [self] in read(stdout.fileHandleForReading, of: engine) }.start()
      return engine
    }

    private func read(_ output: FileHandle, of engine: FileHandle) {
      var rest = Data()
      while case let chunk = output.availableData, !chunk.isEmpty {
        rest += chunk
        // Not `lines`: it also splits on U+2028, which JSON may hold.
        while let end = rest.firstIndex(of: 10) {
          answer(rest[rest.startIndex..<end], to: engine)
          rest = Data(rest[(end + 1)...])
        }
      }
      lock.lock()
      let left = waiting.values
      waiting = [:]
      input = nil
      lock.unlock()
      left.forEach { $0(#"{"error":"The extension engine stopped"}"#) }
    }

    private func answer(_ line: Data, to engine: FileHandle) {
      guard let message = try? JSONSerialization.jsonObject(with: line) as? [String: Any], let id = message["id"] as? Int
      else { return }
      guard let method = message["host"] as? String else {
        let reply = lock.withLock { waiting.removeValue(forKey: id) }
        reply?(String(decoding: line, as: UTF8.self))
        return
      }
      let args = ChallengeHost.envelope(message["args"] as? [String: Any] ?? [:])
      // Off this thread, which has other replies to read.
      DispatchQueue.global().async { [self] in
        let answer = Self.host(method, args)
        lock.withLock { send(#"{"hostReply":\#(id),"# + answer.dropFirst(), to: engine) }
      }
    }

    private static func host(_ method: String, _ args: String) -> String {
      if method == "renderImage" { return GraphicsHost.answer(args) }
      if method.hasPrefix("pdf") { return PdfHost.answer(method, args) }
      if method.hasPrefix("js") { return ScriptHost.answer(method, args) }
      // shortcut: no browser on the Mac yet, the iPhone's is UIKit; write an
      // AppKit one with the reader's feature.
      return ChallengeHost.envelope(["error": "This source needs a browser, which the Mac app doesn't have yet (\(method))"])
    }
  }

  /// The iPhone's name for it, which the hosts shared with it call.
  enum ChallengeHost {
    static func envelope(_ object: [String: Any]) -> String {
      (try? JSONSerialization.data(withJSONObject: object)).map { String(decoding: $0, as: UTF8.self) }
        ?? #"{"error":"Could not encode the host's reply"}"#
    }
  }
#endif
