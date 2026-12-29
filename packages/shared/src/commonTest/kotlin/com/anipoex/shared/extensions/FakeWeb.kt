package com.anipoex.shared.extensions

import com.apollographql.apollo.api.http.HttpRequest
import com.apollographql.apollo.api.http.HttpResponse
import com.apollographql.apollo.network.http.HttpEngine
import okio.Buffer
import okio.ByteString
import okio.ByteString.Companion.encodeUtf8

/** Files by their address; anything else is a 404. */
internal class FakeWeb(vararg files: Pair<String, ByteString>) : HttpEngine {
  val files = mutableMapOf(*files)
  val asked = mutableListOf<String>()

  override suspend fun execute(request: HttpRequest): HttpResponse {
    asked += request.url
    val file = files[request.url] ?: return HttpResponse.Builder(404).body(Buffer()).build()
    return HttpResponse.Builder(200).body(Buffer().write(file)).build()
  }
}

/**
 * Protobuf by hand, so the field numbers are checked against the format.
 *
 * @see https://protobuf.dev/programming-guides/encoding/
 */
internal object Proto {
  fun int(field: Int, value: Long) = message { varint(field * 8L).varint(value) }

  fun text(field: Int, value: String) = bytes(field, value.encodeUtf8())

  fun bytes(field: Int, value: ByteString) = message { varint(field * 8L + 2).varint(value.size.toLong()).write(value) }

  fun of(vararg fields: ByteString) = message { fields.forEach { write(it) } }

  private fun message(write: Buffer.() -> Unit) = Buffer().apply(write).readByteString()

  private fun Buffer.varint(value: Long): Buffer {
    var left = value
    while (left and 0x7f.inv() != 0L) {
      writeByte((left and 0x7f or 0x80).toInt())
      left = left ushr 7
    }
    return writeByte(left.toInt())
  }
}
