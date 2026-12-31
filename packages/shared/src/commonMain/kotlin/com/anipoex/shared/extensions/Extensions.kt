package com.anipoex.shared.extensions

import kotlin.coroutines.resume
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** Where extensions run: a method and its JSON in, `{result}` or `{error}` out. */
interface Engine {
  fun call(method: String, args: String, reply: (String) -> Unit)
}

@Serializable
data class Source(
  val id: String,
  val name: String,
  val lang: String,
  val homeUrl: String? = null,
  /** Some sites refuse a cover asked for without them. */
  val headers: Map<String, String> = emptyMap(),
)

/** A manga's page in a source. [memo]: the source's own notes, handed back to it as they came. */
@Serializable
data class SourceManga(
  val url: String,
  val title: String,
  val thumbnailUrl: String? = null,
  val memo: String? = null,
)

@Serializable internal class SearchPage(val mangas: List<SourceManga>, val hasNextPage: Boolean = false)

/**
 * As the source lists it: [number] is -1 when it gives none, and [dateUpload] 0.
 * [memo]: its own notes, handed back to it as they came.
 */
@Serializable
data class Chapter(
  val url: String,
  val name: String,
  val number: Double = -1.0,
  val scanlator: String? = null,
  val dateUpload: Long = 0,
  val memo: String? = null,
)

@Serializable
class Page(val index: Int, val url: String, val imageUrl: String)

@Serializable
internal data class InstalledExtension(
  val pkg: String,
  val name: String,
  val version: String,
  val signingKey: String,
  /** An address an image loader opens. */
  val icon: String? = null,
  val sources: List<Source> = emptyList(),
)

class Extensions(private val engine: Engine) {
  /** [signingKey]: the repository's; an APK signed by another one is refused. */
  internal suspend fun install(apkUrl: String, signingKey: String): InstalledExtension =
    json.decodeFromJsonElement(call("install", "apkUrl" to apkUrl, "signingKey" to signingKey))

  internal suspend fun installed(): List<InstalledExtension> = json.decodeFromJsonElement(call("installed"))

  internal suspend fun uninstall(pkg: String) {
    call("uninstall", "pkg" to pkg)
  }

  @Throws(Exception::class)
  suspend fun sources(): List<Source> = installed().flatMap { it.sources }

  @Throws(Exception::class)
  suspend fun popular(source: Source): List<SourceManga> =
    call("popular", "sourceId" to source.id, "page" to 1).list("mangas")

  internal suspend fun search(sourceId: String, query: String, page: Int = 1): SearchPage =
    json.decodeFromJsonElement(call("search", "sourceId" to sourceId, "query" to query, "page" to page))

  internal suspend fun dns(): String? = call("getDns").jsonPrimitive.contentOrNull

  internal suspend fun setDns(dns: String) {
    call("setDns", "dns" to dns)
  }

  /** The hosts that answered with a Cloudflare check since the engine started. */
  internal suspend fun challengedHosts(): List<String> = json.decodeFromJsonElement(call("challengedHosts"))

  /** The manga's page on the source's site; null when the source can't tell. */
  internal suspend fun webUrl(sourceId: String, mangaUrl: String): String? =
    call("mangaWebUrl", "sourceId" to sourceId, "mangaUrl" to mangaUrl).jsonPrimitive.contentOrNull

  @Throws(Exception::class)
  suspend fun chapters(source: Source, manga: SourceManga): List<Chapter> = chapters(source.id, manga)

  internal suspend fun chapters(sourceId: String, manga: SourceManga): List<Chapter> =
    call("chapters", "sourceId" to sourceId, "mangaUrl" to manga.url, "title" to manga.title, "memo" to manga.memo)
      .list("chapters")

  internal suspend fun open(sourceId: String, chapterUrl: String, memo: String?) =
    OpenChapter(pages(sourceId, chapterUrl, memo).map { page -> { image(sourceId, page) } })

  internal suspend fun pages(sourceId: String, chapterUrl: String, memo: String?): List<Page> =
    json.decodeFromJsonElement(call("pages", "sourceId" to sourceId, "chapterUrl" to chapterUrl, "memo" to memo))

  /** Fetches [page] into [stage], a folder of pages to [pack]. */
  internal suspend fun stagePage(sourceId: String, page: Page, stage: String, name: String) {
    call(
      "stagePage", "sourceId" to sourceId, "url" to page.url, "imageUrl" to page.imageUrl, "index" to page.index,
      "stage" to stage, "name" to name,
    )
  }

  /** The address of the CBZ, which [dropStage] deletes too. */
  internal suspend fun pack(stage: String, comicInfo: String): String =
    call("pack", "stage" to stage, "comicInfo" to comicInfo).jsonObject.getValue("uri").jsonPrimitive.content

  internal suspend fun dropStage(stage: String) {
    call("dropStage", "stage" to stage)
  }

  /** The chapter of a CBZ, which [address] gives when it isn't unpacked under [key] already. */
  internal suspend fun openPacked(key: String, address: suspend () -> String): OpenChapter {
    val pages =
      call("unpacked", "key" to key).takeIf { it != JsonNull } ?: call("unpack", "uri" to address(), "key" to key)
    return OpenChapter(pages.jsonArray.map { page -> { page.jsonObject.getValue("uri").jsonPrimitive.content } })
  }

  private suspend fun image(sourceId: String, page: Page): String = call(
    "image", "sourceId" to sourceId, "url" to page.url, "imageUrl" to page.imageUrl, "index" to page.index,
  ).jsonObject.getValue("uri").jsonPrimitive.content

  private suspend fun call(method: String, vararg args: Pair<String, Any?>): JsonElement {
    val sent = JsonObject(args.associate { (name, value) ->
      name to if (value is Int) JsonPrimitive(value) else JsonPrimitive(value as String?)
    })
    val reply = suspendCancellableCoroutine { waiting ->
      engine.call(method, sent.toString()) { waiting.resume(it) }
    }
    // Installed extensions answer with whole icons.
    val envelope = withContext(Dispatchers.Default) { json.parseToJsonElement(reply).jsonObject }
    envelope["error"]?.let { error(it.jsonPrimitive.contentOrNull ?: "The extension failed") }
    return envelope.getValue("result")
  }
}

private val json = Json { ignoreUnknownKeys = true }

private inline fun <reified T> JsonElement.list(name: String): List<T> =
  json.decodeFromJsonElement(jsonObject.getValue(name))
