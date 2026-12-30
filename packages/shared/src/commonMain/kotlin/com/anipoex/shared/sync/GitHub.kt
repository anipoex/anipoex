package com.anipoex.shared.sync

import kotlin.time.Duration.Companion.minutes
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import okio.IOException

private const val API = "https://api.github.com"
private const val PAGE = 100

/** Marks a gist as this app's, so any device finds it. */
private const val MANIFEST = "anipoex-manifest.json"
private const val MANIFEST_TEXT = "{\n  \"app\": \"anipoex\",\n  \"format\": 1\n}\n"

/** When GitHub limits a token and doesn't say for how long. */
private val LIMITED = 5.minutes.inWholeMilliseconds

private val LIMIT_SAID = Regex("rate limit", RegexOption.IGNORE_CASE)

/** The Expo app's shape. */
@Serializable
internal data class GitHubAccount(val login: String, val avatarUrl: String? = null, val gistId: String? = null)

@Serializable private class User(val login: String, @SerialName("avatar_url") val avatar: String? = null)

@Serializable
private class GistFile(
  val content: String? = null,
  /** Past 1 MB its content is cut, and only [raw] has it whole. */
  val truncated: Boolean = false,
  @SerialName("raw_url") val raw: String? = null,
)

@Serializable private class Gist(val id: String, val files: Map<String, GistFile?> = emptyMap())

private val json = Json { ignoreUnknownKeys = true }

/** What a page that isn't GitHub's answers, as a Wi-Fi that asks to sign in, is no connection. */
internal inline fun <reified T> HttpAnswer.read(): T =
  try {
    json.decodeFromString<T>(body)
  } catch (_: IllegalArgumentException) {
    throw noConnection()
  }

private fun noConnection() = SyncProblem(SyncProblem.Kind.Offline, "No connection to GitHub")

internal class GitHub(private val http: Http, private val clock: () -> Long) {
  /** Checks that [token] can use the gists too, making the app's when there is none. */
  suspend fun account(token: String): GitHubAccount {
    val user = call("GET", "/user", token).read<User>()
    val gist =
      try {
        findOrMakeGist(token)
      } catch (problem: SyncProblem) {
        if (problem.kind == SyncProblem.Kind.Offline || problem.retryAt != null) throw problem
        throw SyncProblem(SyncProblem.Kind.Auth, "This token can't use your gists")
      }
    return GitHubAccount(user.login, user.avatar, gist)
  }

  suspend fun findOrMakeGist(token: String): String {
    var page = 1
    do {
      val gists = call("GET", "/gists?per_page=$PAGE&page=${page++}", token).read<List<Gist>>()
      gists.find { MANIFEST in it.files }?.let { return it.id }
    } while (gists.size == PAGE)
    val new = buildJsonObject {
      put("description", "Anipoex sync")
      put("public", false)
      putJsonObject("files") { putJsonObject(MANIFEST) { put("content", MANIFEST_TEXT) } }
    }
    return call("POST", "/gists", token, new).read<Gist>().id
  }

  suspend fun call(method: String, path: String, token: String, body: JsonObject? = null, etag: String? = null) =
    send(
      method,
      "$API$path",
      buildMap {
        put("Accept", "application/vnd.github+json")
        put("Authorization", "Bearer $token")
        put("X-GitHub-Api-Version", "2022-11-28")
        if (body != null) put("Content-Type", "application/json")
        if (etag != null) put("If-None-Match", etag)
      },
      body?.toString(),
    )

  suspend fun send(
    method: String,
    url: String,
    headers: Map<String, String> = emptyMap(),
    body: String? = null,
  ): HttpAnswer {
    val answer =
      try {
        http.send(method, url, headers, body)
      } catch (_: IOException) {
        throw noConnection()
      }
    if (answer.status in 200..299 || answer.status == 304) return answer
    if (answer.status == 401) throw SyncProblem(SyncProblem.Kind.Auth, "GitHub access was revoked")
    val retryAt = answer.limitedUntil()
    val said = if (retryAt != null) "GitHub asked to wait; it tries again later" else "GitHub answered ${answer.status}"
    throw SyncProblem(SyncProblem.Kind.Other, said, retryAt, answer.status)
  }

  /** https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api#exceeding-the-rate-limit */
  private fun HttpAnswer.limitedUntil(): Long? {
    if (status != 403 && status != 429) return null
    headers["retry-after"]?.toLongOrNull()?.takeIf { it > 0 }?.let { return clock() + it * 1000 }
    if (headers["x-ratelimit-remaining"] == "0") headers["x-ratelimit-reset"]?.toLongOrNull()?.let { return it * 1000 }
    return if (status == 429 || LIMIT_SAID in body) clock() + LIMITED else null
  }
}

/** The gist, found once: [keepId] gets its id, and another when that one was deleted. */
internal class GistTarget(
  private val gitHub: GitHub,
  private val token: String,
  private var id: String?,
  private val worker: CoroutineDispatcher,
  private val keepId: (String) -> Unit,
) : SyncTarget {
  private var gist: Gist? = null
  private var etag: String? = null

  /** By address, which changes with the text: every device's files are megabytes. */
  private val raws = mutableMapOf<String, String>()

  override suspend fun list(): List<String> {
    val files = load().files
    raws.keys.retainAll(files.values.mapNotNull { it?.raw }.toSet())
    return files.keys.toList()
  }

  override suspend fun read(name: String): String? {
    val file = gist?.files?.get(name) ?: return null
    if (!file.truncated && file.content != null) return file.content
    val raw = file.raw ?: return null
    // The address is enough: the token isn't sent to another host.
    return raws[raw] ?: gitHub.send("GET", raw).body.also { raws[raw] = it }
  }

  override suspend fun write(files: Map<String, String>) =
    change(files.mapValues { (_, text) -> buildJsonObject { put("content", text) } })

  override suspend fun remove(names: List<String>) = change(names.associateWith { JsonNull })

  private suspend fun change(files: Map<String, JsonElement>) {
    if (files.isEmpty()) return
    val body = JsonObject(mapOf("files" to JsonObject(files)))
    val path = "/gists/${id ?: load().id}"
    withContext(worker) { gitHub.call("PATCH", path, token, body) }
  }

  private suspend fun load(): Gist {
    val known = id
    if (known != null) {
      try {
        return fetch(known)
      } catch (problem: SyncProblem) {
        if (problem.status != 404) throw problem
      }
    }
    val found = gitHub.findOrMakeGist(token)
    id = found
    keepId(found)
    return fetch(found)
  }

  /** One that hasn't changed isn't sent again, nor counts for GitHub's limit. */
  private suspend fun fetch(id: String): Gist = withContext(worker) {
    val last = gist?.takeIf { it.id == id }
    val answer = gitHub.call("GET", "/gists/$id", token, etag = etag.takeIf { last != null })
    if (answer.status == 304 && last != null) return@withContext last
    etag = answer.headers["etag"]
    answer.read<Gist>().also { gist = it }
  }
}
