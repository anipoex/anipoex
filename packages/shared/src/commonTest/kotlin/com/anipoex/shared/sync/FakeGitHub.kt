package com.anipoex.shared.sync

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import okio.IOException

private const val API = "https://api.github.com"
private const val RAW = "https://gist.example.org/raw/"

internal class Request(val method: String, val url: String, val headers: Map<String, String>, val body: String?) {
  override fun toString() = "$method ${url.removePrefix(API)}"
}

/** One user's gists, as GitHub answers for them. */
internal class FakeGitHub : Http {
  class Gist(val files: MutableMap<String, String> = mutableMapOf()) {
    var version = 1
  }

  val gists = linkedMapOf<String, Gist>()
  val asked = mutableListOf<Request>()
  val token = "token-1"

  /** What GitHub says to each poll of a code; then it is authorized. */
  val polls = mutableListOf<String>()

  /** Instead of the usual answer; one that is null goes on as usual. */
  var answer: suspend (Request) -> HttpAnswer? = { null }

  /** From this many characters a file comes without its text. */
  var cutsAt = Int.MAX_VALUE

  val calls
    get() = asked.map { "$it" }

  val sync
    get() = gists.values.single { "anipoex-manifest.json" in it.files }

  fun gist(id: String, vararg files: Pair<String, String>) = Gist(mutableMapOf(*files)).also { gists[id] = it }

  override suspend fun send(method: String, url: String, headers: Map<String, String>, body: String?): HttpAnswer {
    val request = Request(method, url, headers, body)
    asked += request
    return answer(request) ?: usual(request)
  }

  private fun usual(request: Request): HttpAnswer {
    if (request.url.startsWith("https://github.com/login/")) return login(request.url)
    if (request.url.startsWith(RAW)) {
      val (id, _, name) = request.url.removePrefix(RAW).split("/")
      return HttpAnswer(200, emptyMap(), gists.getValue(id).files.getValue(name))
    }
    if (request.headers["Authorization"] != "Bearer $token") return HttpAnswer(401, emptyMap(), "{}")
    val path = request.url.removePrefix(API)
    val body = request.body?.let { Json.parseToJsonElement(it).jsonObject }
    if (path == "/user") return ok("""{"login":"reader","avatar_url":"https://example.org/a.png"}""")
    if (path.startsWith("/gists?")) {
      val page = path.substringAfter("&page=").toInt()
      val shown = gists.entries.drop((page - 1) * 100).take(100)
      return ok("${shown.map { (id, it) -> json(id, it, whole = false) }}")
    }
    if (path == "/gists") {
      check(body!!.getValue("public").jsonPrimitive.content == "false")
      val id = "made-${gists.size}"
      return ok("${json(id, gist(id).also { it.write(body) })}")
    }
    val id = path.substringAfter("/gists/")
    val gist = gists[id] ?: return HttpAnswer(404, emptyMap(), "{}")
    if (request.method == "PATCH") {
      gist.write(body!!)
      return ok("{}")
    }
    val etag = "\"${gist.version}\""
    if (request.headers["If-None-Match"] == etag) return HttpAnswer(304, emptyMap(), "")
    return HttpAnswer(200, mapOf("etag" to etag), "${json(id, gist)}")
  }

  private fun login(url: String): HttpAnswer {
    if (url.endsWith("/device/code")) {
      return ok(
        """{"device_code":"d","user_code":"ABCD-1234","verification_uri":"https://github.com/login/device",
        "interval":5,"expires_in":900}"""
      )
    }
    return ok(polls.removeFirstOrNull()?.let { """{"error":"$it"}""" } ?: """{"access_token":"$token"}""")
  }

  private fun ok(body: String) = HttpAnswer(200, emptyMap(), body)

  private fun Gist.write(body: JsonObject) {
    for ((name, file) in body.getValue("files").jsonObject) {
      if (file == JsonNull) files -= name
      else files[name] = file.jsonObject.getValue("content").jsonPrimitive.content
    }
    version++
  }

  private fun json(id: String, gist: Gist, whole: Boolean = true) = buildJsonObject {
    put("id", id)
    put(
      "files",
      JsonObject(
        gist.files.mapValues { (name, text) ->
          buildJsonObject {
            val cut = text.length >= cutsAt
            put("truncated", cut)
            put("raw_url", "$RAW$id/${text.hashCode()}/$name")
            if (whole) put("content", JsonPrimitive(if (cut) text.take(cutsAt) else text))
          }
        }
      ),
    )
  }
}

internal val offline: suspend (Request) -> HttpAnswer? = { throw IOException("no route") }
