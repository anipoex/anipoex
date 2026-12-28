package com.anipoex.next

import com.sun.net.httpserver.HttpExchange
import com.sun.net.httpserver.HttpServer
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.util.Timer
import java.util.UUID
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.concurrent.schedule

/**
 * Receives AniList's redirect at `http://localhost:8081/auth`, only while a sign-in is under way.
 * The token is in the fragment, which never reaches a server, so the page posts it back.
 *
 * @see https://datatracker.ietf.org/doc/html/rfc8252#section-7.3
 */
class LoopbackSignIn(private val port: Int = 8081) {
  private var stop = {}

  /** Throws [java.net.BindException] when another program has the port. */
  fun listen(answer: (redirect: String) -> Unit) {
    close()
    val servers = mutableListOf<HttpServer>()
    val timeout = Timer(true)
    // Ends this attempt only: a newer one may be listening by then.
    val end = {
      timeout.cancel()
      servers.forEach { it.stop(0) }
    }
    stop = end
    timeout.schedule(WAIT) { end() }
    val nonce = UUID.randomUUID().toString()
    val answered = AtomicBoolean()
    // The browser picks either address for localhost; IPv6 may be off.
    val addresses =
      listOf("127.0.0.1", "::1").map(InetAddress::getByName).filter {
        NetworkInterface.getByInetAddress(it) != null
      }
    try {
      for (address in addresses) {
        val server = HttpServer.create(InetSocketAddress(address, port), 0)
        servers += server
        server.createContext("/auth") { exchange ->
          val redirect = exchange.use { it.handle(nonce) }
          if (redirect != null && answered.compareAndSet(false, true)) {
            end()
            answer("http://localhost:$port/auth$redirect")
          }
        }
        server.start()
      }
    } catch (error: Exception) {
      close()
      throw error
    }
  }

  fun close() = stop()

  /** The query and fragment the page posts, once it proves it came from here. */
  private fun HttpExchange.handle(nonce: String): String? {
    // Another site can point its own name at this address, but not fake the header.
    if (requestHeaders.getFirst("Host") != "localhost:$port") {
      sendResponseHeaders(403, -1)
      return null
    }
    if (requestMethod == "GET") {
      val page = page(nonce).toByteArray()
      responseHeaders["Content-Type"] = "text/html; charset=utf-8"
      responseHeaders["Cache-Control"] = "no-store"
      sendResponseHeaders(200, page.size.toLong())
      responseBody.write(page)
      return null
    }
    if (requestMethod != "POST" || requestHeaders.getFirst("X-Nonce") != nonce) {
      sendResponseHeaders(403, -1)
      return null
    }
    val redirect = requestBody.readNBytes(MAX_REDIRECT).decodeToString()
    sendResponseHeaders(204, -1)
    return redirect
  }
}

private const val MAX_REDIRECT = 16 * 1024
private const val WAIT = 10 * 60_000L

private fun page(nonce: String) =
  """
  <!doctype html>
  <html lang="en">
  <meta name="viewport" content="width=device-width">
  <meta name="color-scheme" content="light dark">
  <title>Anipoex</title>
  <p style="font: 18px system-ui; margin: 20vh auto; text-align: center">Signing in…</p>
  <script>
    const body = location.search + location.hash
    history.replaceState(null, "", "/auth")
    fetch("/auth", { method: "POST", headers: { "X-Nonce": "$nonce" }, body })
      .then((answer) => answer.ok, () => false)
      .then((ok) => {
        document.querySelector("p").textContent = ok
          ? "Done. You can close this tab and go back to Anipoex."
          : "That didn't work. Go back to Anipoex and try again."
      })
  </script>
  </html>
  """
    .trimIndent()
