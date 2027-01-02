package com.anipoex.shared.trackers

import com.anipoex.shared.sync.HttpAnswer
import com.anipoex.shared.tracking.ListStatus
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.add
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject

internal const val SITE = "MangaUpdates"

private const val PER_PAGE = 25

/** Its page takes the id in base 36. */
internal fun seriesPage(series: String) = "https://www.mangaupdates.com/series/${series.toLong().toString(36)}"

/** One of the site's own lists, by its id there. */
private enum class SiteList(val status: ListStatus) {
  Read(ListStatus.Reading),
  Wish(ListStatus.Planning),
  Complete(ListStatus.Completed),
  Unfinished(ListStatus.Dropped),
  Hold(ListStatus.Paused);

  val kind = name.lowercase()
}

private val ListStatus.list
  get() = SiteList.entries.find { it.status == this } ?: SiteList.Read

/** As the site keeps it, which has no list for what is read again. */
internal val ListStatus.onSite
  get() = list.status

data class Series(
  /** Past 2^32 there. */
  val id: String,
  val title: String,
  val cover: String? = null,
  /** In the site's words: Manga, Manhwa, Novel… */
  val type: String? = null,
  val year: Int? = null,
)

internal class SeriesPage(val series: List<Series>, val more: Boolean)

internal data class Signed(val token: String, val name: String)

/** The series in the user's lists there. */
internal data class Listed(val list: Int, val status: ListStatus, val chapter: Int, val volume: Int? = null)

@Serializable private class Login(val context: Context? = null)

@Serializable private class Context(@SerialName("session_token") val token: String? = null)

@Serializable private class Profile(val username: String? = null)

@Serializable private class Found(@SerialName("total_hits") val total: Int = 0, val results: List<Hit> = emptyList())

@Serializable private class Hit(val record: Record? = null)

@Serializable
private class Record(
  @SerialName("series_id") val id: Long? = null,
  val title: String? = null,
  val image: Image? = null,
  val type: String? = null,
  val year: String? = null,
) {
  fun series() =
    if (id == null || title.isNullOrBlank()) null
    else Series("$id", title, image?.url?.original?.ifBlank { null }, type?.ifBlank { null }, year?.toIntOrNull())
}

@Serializable private class Image(val url: ImageUrl? = null)

@Serializable private class ImageUrl(val original: String? = null)

@Serializable
private class Row(
  @SerialName("list_id") val list: Int = 0,
  @SerialName("list_type") val type: String? = null,
  val status: Place? = null,
)

@Serializable private class Place(val chapter: Int? = null, val volume: Int? = null)

@Serializable private class Rated(val rating: Double? = null)

private val json = Json { ignoreUnknownKeys = true }

/** What a page that isn't the site's answers, as a Wi-Fi that asks to sign in, is no connection. */
private inline fun <reified T> HttpAnswer.read(): T =
  try {
    json.decodeFromString<T>(body)
  } catch (_: IllegalArgumentException) {
    throw noAnswer()
  }

/** The user's lists, a series at a time. */
internal class MangaUpdates(private val http: PoliteHttp) {
  /** Trades the password for a session. */
  suspend fun signIn(name: String, password: String): Signed {
    val body = buildJsonObject {
      put("username", name)
      put("password", password)
    }
    val token =
      http.send("PUT", "/account/login", body = "$body").read<Login>().context?.token
        ?: throw SiteProblem(SiteProblem.Kind.Failing, "$SITE sent no session")
    val spelled =
      try {
        http.send("GET", "/account/profile", token).read<Profile>().username
      } catch (_: SiteProblem) {
        null
      }
    return Signed(token, spelled ?: name)
  }

  suspend fun signOut(token: String) {
    http.send("POST", "/account/logout", token)
  }

  suspend fun search(text: String, page: Int): SeriesPage {
    val body = buildJsonObject {
      put("search", text)
      put("stype", "title")
      put("page", page)
      put("perpage", PER_PAGE)
    }
    val found = http.send("POST", "/series/search", body = "$body").read<Found>()
    return SeriesPage(found.results.mapNotNull { it.record?.series() }, more = page * PER_PAGE < found.total)
  }

  /** Null when it is in none of the lists. */
  suspend fun read(token: String, series: String): Listed? {
    val row = orNull { http.send("GET", "/lists/series/${number(series)}", token).read<Row>() } ?: return null
    val list = SiteList.entries.run { find { it.kind == row.type } ?: getOrNull(row.list) } ?: SiteList.Read
    return Listed(row.list, list.status, row.status?.chapter ?: 0, row.status?.volume)
  }

  /** [current] is what [read] gave: a list the user made stays while it is of the right kind. */
  suspend fun save(token: String, series: String, status: ListStatus, chapter: Int, current: Listed?) {
    val stays = current?.status == status.onSite
    if (stays && current.chapter == chapter) return
    val body = buildJsonArray {
      addJsonObject {
        putJsonObject("series") { put("id", number(series)) }
        put("list_id", if (stays) current.list else status.list.ordinal)
        putJsonObject("status") {
          put("chapter", chapter)
          // Left out, it would be cleared.
          current?.volume?.let { put("volume", it) }
        }
      }
    }
    http.send("POST", if (current == null) "/lists/series" else "/lists/series/update", token, "$body")
  }

  /** Its rating stays. */
  suspend fun remove(token: String, series: String) {
    http.send("POST", "/lists/series/delete", token, "${buildJsonArray { add(number(series)) }}")
  }

  /** From 0 to 10, where 0 is none. */
  suspend fun rating(token: String, series: String): Double =
    orNull { http.send("GET", ratingOf(series), token).read<Rated>() }?.rating ?: 0.0

  /** 0 clears it. */
  suspend fun rate(token: String, series: String, rating: Double) {
    if (rating > 0) http.send("PUT", ratingOf(series), token, "${buildJsonObject { put("rating", rating) }}")
    else orNull { http.send("DELETE", ratingOf(series), token) }
  }

  private fun ratingOf(series: String) = "/series/${number(series)}/rating"

  /** It goes in an address. */
  private fun number(series: String) = requireNotNull(series.toLongOrNull()) { "Not a $SITE id" }

  private suspend fun <T> orNull(ask: suspend () -> T): T? =
    try {
      ask()
    } catch (problem: SiteProblem) {
      if (problem.status == 404) null else throw problem
    }
}
