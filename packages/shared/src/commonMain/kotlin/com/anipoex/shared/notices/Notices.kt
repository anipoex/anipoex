package com.anipoex.shared.notices

import com.anipoex.shared.Saved
import com.anipoex.shared.activity.ActivityFilter
import com.anipoex.shared.activity.Named
import com.anipoex.shared.activity.Work
import com.anipoex.shared.detail.SequelNews
import com.anipoex.shared.sources.NewRange
import com.anipoex.shared.sources.ScanNews
import kotlin.coroutines.resume
import kotlin.time.Clock
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull

private const val KEY = "device.newChapterNotifications"

/** One of the system's, which replaces the one it has with that [id]. */
data class Notice(
  val id: String,
  val title: String,
  val body: String,
  val cover: String?,
  /** For [Notices.open], when it is pressed. */
  val link: String,
  /** In this order the newest is on top, beside those of an earlier scan too. */
  val sortKey: String,
  /** Of those shown at once, only one makes a sound. */
  val loud: Boolean,
)

/** What the system does with notices. */
interface Notifier {
  /** Whether each manga has its own; without it, only [ended]. */
  val perManga: Boolean

  /** Asks the user for permission, unless they already answered. */
  fun ask(then: (allowed: Boolean) -> Unit)

  fun check(then: (allowed: Boolean) -> Unit)

  /** The last goes on top, and [then] says that all are out. */
  fun show(notices: List<Notice>, then: () -> Unit)

  fun clear(id: String)

  /** How [work] ended while the app was off screen. */
  fun ended(work: Work, text: String)

  fun openSettings()
}

data class NoticeOptions(val on: Boolean, val blocked: Boolean = false) {
  val title
    get() = "New chapter notifications"

  val note
    get() =
      if (on && blocked) "Notifications are off in system settings"
      else "One per manga when a scan finds new chapters"
}

/** What a pressed notice opens. */
sealed interface Opening {
  data class Manga(val id: Int) : Opening

  data class Activity(val filter: ActivityFilter) : Opening

  val link: String
    get() =
      when (this) {
        is Manga -> "manga/$id"
        is Activity -> "activity/$filter"
      }
}

internal fun openingOf(link: String): Opening? {
  val (page, which) = link.split('/').takeIf { it.size == 2 } ?: return null
  return when (page) {
    "manga" -> which.toIntOrNull()?.let(Opening::Manga)
    "activity" -> ActivityFilter.entries.find { it.name == which }?.let(Opening::Activity)
    else -> null
  }
}

/** Over the notices of several manga, where the system groups them. */
class NoticeGroup(val title: String, val body: String, val link: String)

/** By the [titles] of those shown, the newest first. */
fun groupOf(titles: List<String>): NoticeGroup {
  val more = titles.size - 3
  val body = titles.take(3).joinToString() + if (more > 0) " and $more more" else ""
  return NoticeGroup("${titles.size} manga with new chapters", body, Opening.Activity(ActivityFilter.Scans).link)
}

/** Tells of the chapters and seasons a scan found. Call it from the main thread. */
class Notices
internal constructor(
  private val notifier: Notifier,
  private val saved: Saved,
  private val inFront: StateFlow<Boolean>,
  private val named: (manga: Int) -> Named?,
  private val newOf: suspend (manga: Int, since: Int) -> NewRange?,
  private val sequelsOf: suspend (manga: List<Int>, ask: Boolean) -> SequelNews,
  /** A sequel's was shown. */
  private val told: (sequel: Int) -> Unit,
  private val clock: () -> Long = { Clock.System.now().toEpochMilliseconds() },
) : ScanNews {
  private val mutableState =
    MutableStateFlow(if (notifier.perManga) NoticeOptions(saved.read(KEY) != "false") else null)

  /** Null where the system shows none for each manga. */
  val state: StateFlow<NoticeOptions?> = mutableState

  private val mutableOpening = MutableStateFlow<Opening?>(null)

  /** What a notice asked for, until [taken]. */
  val opening: StateFlow<Opening?> = mutableOpening

  private val on
    get() = state.value?.on == true

  fun setOn(on: Boolean) {
    saved.write(KEY, "$on")
    mutableState.update { it?.copy(on = on) }
    if (on) notifier.ask(::allowed)
  }

  /** The user can have changed it in the system's settings. */
  fun opened() {
    if (on) notifier.check(::allowed)
  }

  private fun allowed(allowed: Boolean) = mutableState.update { it?.copy(blocked = !allowed) }

  fun openSettings() = notifier.openSettings()

  fun open(link: String) {
    openingOf(link)?.let { mutableOpening.value = it }
  }

  fun taken() {
    mutableOpening.value = null
  }

  /** Its page is open. */
  internal fun clear(manga: Int) = notifier.clear(idOf(manga))

  override fun begins() {
    if (on) notifier.ask(::allowed)
  }

  override suspend fun tell(grown: Map<Int, Int>, scanned: List<Int>, text: String?) {
    // On screen, a manga's own card says it.
    val notices = if (on && (text != null || !inFront.value)) noticesOf(grown, scanned) else emptyList()
    if (notices.isNotEmpty()) {
      // The scan goes on until then: the system can stop the app right after.
      withTimeoutOrNull(MOST_WAIT) { suspendCancellableCoroutine { out -> notifier.show(notices) { out.resume(Unit) } } }
    } else if (text != null) ended(Work.Scan, text)
  }

  internal fun ended(work: Work, text: String) {
    if (!inFront.value) notifier.ended(work, text)
  }

  private suspend fun noticesOf(grown: Map<Int, Int>, scanned: List<Int>): List<Notice> {
    // Off screen, a page never opened waits until it is.
    val sequels = sequelsOf(scanned, inFront.value)
    val found = grown.mapNotNull { (manga, since) ->
      val range = newOf(manga, since) ?: return@mapNotNull null
      // Past the total they are the sequel's.
      val to = minOf(range.to, sequels.ends[manga] ?: range.to)
      if (range.from > to) null else manga to range.copy(to = to)
    }
    if (found.isEmpty() && sequels.notices.isEmpty()) return emptyList()
    val allowed = suspendCancellableCoroutine { notifier.check(it::resume) }
    allowed(allowed)
    if (!allowed) return emptyList()
    val chapters = found.sortedBy { (_, range) -> range.uploadedAt }.takeLast(MOST).mapNotNull { (manga, range) ->
      named(manga)?.let { noticeOf(manga, it.title.orEmpty(), range.label, it.cover, range.uploadedAt) }
    }
    sequels.notices.forEach { told(it.sequel) }
    val all = chapters + sequels.notices.map { noticeOf(it.sequel, it.title, it.body, it.cover, clock()) }
    return all.mapIndexed { at, notice -> notice.copy(loud = at == all.lastIndex) }
  }

  private fun noticeOf(manga: Int, title: String, body: String, cover: String?, at: Long) =
    Notice(idOf(manga), title, body, cover, Opening.Manga(manga).link, newestFirst(at), loud = false)

  private fun idOf(manga: Int) = "chapters-$manga"
}

/** What the system can show without burying the rest. */
private const val MOST = 20

/** For covers that don't arrive. */
private val MOST_WAIT = 30.seconds

/** Times run to 13 digits. */
private const val LATEST = 9_999_999_999_999

private fun newestFirst(at: Long) = (LATEST - at).toString().padStart(13, '0')
