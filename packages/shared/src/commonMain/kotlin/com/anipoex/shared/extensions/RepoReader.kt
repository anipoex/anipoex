package com.anipoex.shared.extensions

import com.apollographql.apollo.api.http.HttpMethod
import com.apollographql.apollo.api.http.HttpRequest
import com.apollographql.apollo.network.http.HttpEngine
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.decodeFromByteArray
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.protobuf.ProtoBuf
import okio.Buffer
import okio.BufferedSource
import okio.ByteString
import okio.ByteString.Companion.decodeHex
import okio.GzipSource
import okio.IOException
import okio.buffer
import okio.use

private const val NOT_A_REPO = "This isn't an extension repository"
private const val CORRUPT = "This repository index is corrupt"
private const val LIST = "/index.min.json"

/** Thousands of extensions fit in one or two; unzipped, a few bytes can be gigabytes. */
private const val MAX_BYTES = 8L shl 20

/** A `repo.json` can point at another index; a longer chain is a loop. */
private const val MAX_HOPS = 3

private val GZIP = "1f8b".decodeHex()
private val FILE = Regex("""[a-z]+://[^/]+/(.*/)?[^/?#]+\.[a-z0-9]+([?#].*)?""", RegexOption.IGNORE_CASE)
private val GITHUB_RAW = Regex("""^https://github\.com/([^/]+)/([^/]+)/raw/""")
private val json = Json { ignoreUnknownKeys = true }

/** Why a repository can't be read, to show as it is. */
internal class RepoProblem(override val message: String) : Exception(message)

/**
 * Reads the repositories Mihon reads. The first byte tells the format, never
 * the file's name: `[` a v1 list, `{` JSON, anything else protobuf.
 *
 * @see https://github.com/mihonapp/mihon/blob/main/data/src/main/java/mihon/data/extension/service/ExtensionStoreService.kt
 */
internal class RepoReader(private val http: HttpEngine) {
  suspend fun repo(address: String) = withContext(Dispatchers.Default) { follow(file(address), 0) }

  suspend fun entries(repo: Repo): List<RepoEntry> =
    withContext(Dispatchers.Default) {
      if (repo.legacy) {
        val list = json(download(repo.baseUrl + LIST)) as? JsonArray ?: throw RepoProblem(CORRUPT)
        return@withContext list.read<LegacyExtension>().map { it.entry(repo.baseUrl) }
      }
      val body = download(repo.extensionListUrl ?: repo.indexUrl)
      val extensions =
        if (body.isJson) {
          val root = json(body) as? JsonObject
          val list = if (repo.extensionListUrl == null) root?.get("extensionList") as? JsonObject else root
          (list?.get("extensions") as? JsonArray)?.read<StoreExtension>()
        } else if (body.size == 0) null
        else if (repo.extensionListUrl == null) proto<Store>(body).extensionList?.extensions
        else proto<StoreList>(body).extensions
      extensions?.mapNotNull { it.entry() } ?: throw RepoProblem(CORRUPT)
    }

  private suspend fun follow(url: String, hops: Int): Repo {
    if (hops > MAX_HOPS) throw RepoProblem(NOT_A_REPO)
    var index = url
    var body = download(url)
    if (body.startsWith("[")) {
      if (!url.endsWith(LIST)) throw RepoProblem("Add this repository by its index.min.json URL")
      index = url.removeSuffix(LIST) + "/repo.json"
      body = download(index)
    }
    val folder = index.substringBeforeLast('/')
    val root = if (body.isJson) json(body) as? JsonObject else null
    val legacy = root?.let { read<LegacyRepo>(it) }
    if (legacy?.meta != null) {
      val (name, key) = named(legacy.meta.name, legacy.meta.signingKeyFingerprint)
      if (!legacy.indexV2.isNullOrEmpty()) return follow(file(legacy.indexV2), hops + 1)
      return Repo(folder, name, key, index, legacy = true, website = legacy.meta.website.web())
    }
    if (index != url) throw RepoProblem(NOT_A_REPO)
    // Without its list, where one broken entry would lose the store.
    val store = if (root == null) proto<Store>(body) else read<Store>(JsonObject(root - "extensionList"))
    val (name, key) = named(store?.name, store?.signingKey)
    val list = store?.extensionListUrl?.ifEmpty { null }
    return Repo(folder, name, key, index, legacy = false, list, store?.contact?.website.web())
  }

  private fun named(name: String?, key: String?): Pair<String, String> {
    if (name.isNullOrBlank() || key.isNullOrBlank()) throw RepoProblem(NOT_A_REPO)
    // The engines tell keys in lowercase.
    return name to key.trim().lowercase()
  }

  private suspend fun download(url: String): ByteString {
    // Over plain http, someone on the way could put their own key.
    if (!url.startsWith("https://", ignoreCase = true)) throw RepoProblem("Repository URLs must use https")
    val body =
      try {
        val answer = http.execute(HttpRequest.Builder(HttpMethod.Get, url).build())
        val bytes = answer.body?.use { it.readAll() } ?: ByteString.EMPTY
        if (answer.statusCode !in 200..299) throw RepoProblem("Couldn't read $url (${answer.statusCode})")
        bytes
      } catch (known: RepoProblem) {
        throw known
      } catch (cancelled: CancellationException) {
        throw cancelled
      } catch (_: Exception) {
        // Each system refuses an address it can't read with its own exception.
        throw unreachable(url)
      }
    if (!body.startsWith(GZIP)) return body
    return try {
      GzipSource(Buffer().write(body)).buffer().use { it.readAll() }
    } catch (_: IOException) {
      throw RepoProblem(CORRUPT)
    }
  }

  private fun BufferedSource.readAll(): ByteString {
    if (request(MAX_BYTES + 1)) throw RepoProblem("This repository index is too big")
    return readByteString()
  }

  private fun unreachable(url: String) = RepoProblem("Couldn't reach ${url.substringAfter("://").substringBefore('/')}")
}

/** What a pasted address means: a file as it is, a folder's `repo.json`. */
private fun file(address: String): String {
  val clean = address.trim().trimEnd('/').replace(GITHUB_RAW, "https://raw.githubusercontent.com/$1/$2/")
  return if (FILE.matches(clean)) clean else "$clean/repo.json"
}

private val ByteString.isJson
  get() = startsWith("{") || startsWith("[")

private fun ByteString.startsWith(text: String) = size > 0 && this[0] == text[0].code.toByte()

private fun json(body: ByteString): JsonElement =
  try {
    json.parseToJsonElement(body.utf8())
  } catch (_: IllegalArgumentException) {
    throw RepoProblem(NOT_A_REPO)
  }

private inline fun <reified T> read(element: JsonElement): T? =
  try {
    json.decodeFromJsonElement<T>(element)
  } catch (_: IllegalArgumentException) {
    null
  }

/** One that doesn't read is skipped. */
private inline fun <reified T> List<JsonElement>.read(): List<T> = mapNotNull { read<T>(it) }

@OptIn(ExperimentalSerializationApi::class)
private inline fun <reified T> proto(body: ByteString): T =
  try {
    ProtoBuf.decodeFromByteArray<T>(body.toByteArray())
  } catch (_: Exception) {
    // Bytes that aren't protobuf fail in any way, not only as a serialization error.
    throw RepoProblem(NOT_A_REPO)
  }
