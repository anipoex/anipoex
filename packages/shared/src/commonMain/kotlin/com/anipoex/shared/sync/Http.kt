package com.anipoex.shared.sync

/** The [headers] are in lower case. */
internal class HttpAnswer(val status: Int, val headers: Map<String, String>, val body: String)

/** Apollo's own client has no PATCH, which a gist is changed with. */
internal fun interface Http {
  /** Any status is an answer; with no connection it throws an okio `IOException`. */
  suspend fun send(method: String, url: String, headers: Map<String, String>, body: String?): HttpAnswer
}

internal expect fun http(): Http
