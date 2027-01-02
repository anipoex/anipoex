package com.anipoex.shared.trackers

import com.anipoex.shared.sync.Http
import com.anipoex.shared.sync.HttpAnswer
import com.anipoex.shared.sync.Request
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject

private const val API = "https://api.mangaupdates.com/v1"
private val KINDS = listOf("read", "wish", "complete", "unfinished", "hold")

/** One person's MangaUpdates, as the site answers for them. */
internal class FakeMangaUpdates : Http {
  /** The list's [kind] tells one the user made, from 100 on. */
  data class Row(val list: Int, val chapter: Int, val volume: Int? = null, val kind: String = KINDS[list])

  val rows = mutableMapOf<String, Row>()
  val ratings = mutableMapOf<String, Double>()

  /** What a search finds, by id. */
  val series = linkedMapOf<String, String>()
  val asked = mutableListOf<Request>()
  var token = "mu-1"
  var user = "Reader"

  /** Instead of the usual answer; one that is null goes on as usual. */
  var answer: suspend (Request) -> HttpAnswer? = { null }

  /** What was asked, without the reads. */
  val writes
    get() = asked.filter { it.method != "GET" }.map { "${it.short} ${it.body.orEmpty()}".trim() }

  val calls
    get() = asked.map { it.short }

  private val Request.short
    get() = "$method ${url.removePrefix(API)}"

  override suspend fun send(method: String, url: String, headers: Map<String, String>, body: String?): HttpAnswer {
    val request = Request(method, url, headers, body)
    asked += request
    return answer(request) ?: usual(request)
  }

  private fun usual(request: Request): HttpAnswer {
    val path = request.url.removePrefix(API)
    val body = request.body?.takeIf { it.isNotEmpty() }?.let(Json::parseToJsonElement)
    if (path == "/account/login")
      return if (body!!.jsonObject.text("password") != "right") status(401)
      else ok("""{"status":"success","context":{"session_token":"$token","uid":1}}""")
    if (path == "/series/search") return ok("${search(body!!.jsonObject)}")
    if (request.headers["Authorization"] != "Bearer $token") return status(401)
    if (path == "/account/profile") return ok("""{"username":"$user"}""")
    if (path == "/account/logout") return ok("")
    if (path.endsWith("/rating")) return rating(request.method, path.split("/")[2], body?.jsonObject)
    return when (path) {
      "/lists/series",
      "/lists/series/update" -> ok("").also { write(body!!.jsonArray, new = path == "/lists/series") }
      "/lists/series/delete" -> ok("").also { body!!.jsonArray.forEach { rows -= it.jsonPrimitive.content } }
      else -> rows[path.substringAfterLast("/")]?.let { ok("${it.json()}") } ?: status(404)
    }
  }

  private fun search(body: JsonObject): JsonObject {
    val found = series.filterValues { body.text("search").lowercase() in it.lowercase() }.toList()
    val each = body.getValue("perpage").jsonPrimitive.int
    return buildJsonObject {
      put("total_hits", found.size)
      val shown = found.drop((body.getValue("page").jsonPrimitive.int - 1) * each).take(each)
      put(
        "results",
        JsonArray(
          shown.map { (id, title) ->
            Json.parseToJsonElement(
              """{"record":{"series_id":$id,"title":"$title","type":"Manhwa","year":"2024",
              "image":{"url":{"original":"https://example.org/$id.png","thumb":"https://example.org/$id-t.png"}}}}"""
            )
          }
        ),
      )
    }
  }

  private fun rating(method: String, series: String, body: JsonObject?): HttpAnswer {
    if (method == "PUT") {
      val rating = body!!.text("rating").toDouble()
      if (rating !in 0.0..10.0) return status(400)
      ratings[series] = rating
      return ok("")
    }
    val now = ratings[series] ?: return status(404)
    if (method == "DELETE") ratings -= series
    return ok("""{"rating":$now}""")
  }

  private fun write(items: JsonArray, new: Boolean) =
    items.forEach { item ->
      val id = item.jsonObject.getValue("series").jsonObject.text("id")
      check((id !in rows) == new)
      val list = item.jsonObject.getValue("list_id").jsonPrimitive.int
      val status = item.jsonObject.getValue("status").jsonObject
      rows[id] =
        Row(
          list,
          status.getValue("chapter").jsonPrimitive.int,
          status["volume"]?.jsonPrimitive?.intOrNull,
          KINDS.getOrNull(list) ?: rows.getValue(id).kind,
        )
    }

  private fun Row.json() = buildJsonObject {
    put("list_id", list)
    put("list_type", kind)
    putJsonObject("status") {
      put("chapter", chapter)
      volume?.let { put("volume", it) }
    }
  }

  private fun JsonObject.text(name: String) = getValue(name).jsonPrimitive.content
}

internal fun ok(body: String) = HttpAnswer(200, emptyMap(), body)

internal fun status(code: Int, vararg headers: Pair<String, String>) = HttpAnswer(code, mapOf(*headers), "{}")
