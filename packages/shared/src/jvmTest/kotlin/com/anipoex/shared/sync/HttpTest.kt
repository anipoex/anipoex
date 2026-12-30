package com.anipoex.shared.sync

import com.sun.net.httpserver.HttpServer
import java.net.InetSocketAddress
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlinx.coroutines.runBlocking
import okio.IOException

class HttpTest {
  @Test
  fun aPatchArrivesWholeAndItsAnswerComesBack() = runBlocking {
    val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
    var seen: List<String?> = emptyList()
    server.createContext("/") { exchange ->
      val body = exchange.requestBody.readBytes().decodeToString()
      seen = listOf(exchange.requestMethod, exchange.requestHeaders.getFirst("X-One"), body)
      exchange.responseHeaders.add("ETag", "\"1\"")
      val answer = "sí".encodeToByteArray()
      exchange.sendResponseHeaders(403, answer.size.toLong())
      exchange.responseBody.use { it.write(answer) }
    }
    server.start()
    val url = "http://127.0.0.1:${server.address.port}/gists/g"
    val answer = http().send("PATCH", url, mapOf("X-One" to "1"), "{\"a\":\"ñ\"}")
    assertEquals(listOf<String?>("PATCH", "1", "{\"a\":\"ñ\"}"), seen)
    assertEquals(Triple(403, "\"1\"", "sí"), Triple(answer.status, answer.headers["etag"], answer.body))
    server.stop(0)
    assertFailsWith<IOException> { http().send("GET", url, emptyMap(), null) }
    Unit
  }
}
