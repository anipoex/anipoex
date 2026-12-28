package com.anipoex.next

import java.net.BindException
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URI
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull

private val loopback = InetAddress.getByName("127.0.0.1")

class LoopbackSignInTest {
  private val port = ServerSocket(0).use { it.localPort }
  private val signIn = LoopbackSignIn(port)
  private val answers = LinkedBlockingQueue<String>()

  @BeforeTest fun open() = signIn.listen { answers += it }

  @AfterTest fun close() = signIn.close()

  private fun request(method: String, nonce: String? = null, body: String = ""): Pair<Int, String> {
    val connection = URI("http://localhost:$port/auth").toURL().openConnection() as HttpURLConnection
    connection.requestMethod = method
    nonce?.let { connection.setRequestProperty("X-Nonce", it) }
    if (method == "POST") {
      connection.doOutput = true
      connection.outputStream.use { it.write(body.toByteArray()) }
    }
    val status = connection.responseCode
    val text = if (status == 200) connection.inputStream.reader().readText() else ""
    return status to text
  }

  // The browser hears back first.
  private fun answer() = answers.poll(5, TimeUnit.SECONDS)

  private fun nonce() = Regex("\"X-Nonce\": \"([^\"]+)\"").find(request("GET").second)!!.groupValues[1]

  @Test
  fun acceptsTheTokenOnceWithItsNonce() {
    val nonce = nonce()
    assertEquals(204, request("POST", nonce, "#access_token=abc").first)
    assertEquals("http://localhost:$port/auth#access_token=abc", answer())
    assertFailsWith<java.io.IOException> { request("POST", nonce, "#access_token=other") }
    assertNull(answers.poll())
  }

  @Test
  fun refusesAPostWithoutTheNonce() {
    assertEquals(403, request("POST", null, "#access_token=evil").first)
    assertEquals(403, request("POST", "guess", "#access_token=evil").first)
    assertNull(answers.poll())
    assertEquals(204, request("POST", nonce(), "#access_token=abc").first)
  }

  @Test
  fun refusesAnotherHostHeader() {
    Socket(loopback, port).use {
      it.getOutputStream().write("GET /auth HTTP/1.1\r\nHost: evil.example:$port\r\n\r\n".toByteArray())
      assertEquals("HTTP/1.1 403 Forbidden", it.getInputStream().bufferedReader().readLine())
    }
  }

  @Test
  fun aBusyPortSaysSo() {
    val busy = ServerSocket(0, 1, loopback)
    busy.use { assertFailsWith<BindException> { LoopbackSignIn(it.localPort).listen {} } }
  }

  @Test
  fun startingAgainReplacesTheLastAttempt() {
    val old = nonce()
    signIn.listen { answers += "second $it" }
    assertEquals(403, request("POST", old, "#access_token=abc").first)
    assertEquals(204, request("POST", nonce(), "#access_token=abc").first)
    assertEquals("second http://localhost:$port/auth#access_token=abc", answer())
  }
}
