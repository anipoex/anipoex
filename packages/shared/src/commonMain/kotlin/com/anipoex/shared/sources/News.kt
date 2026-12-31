package com.anipoex.shared.sources

import com.anipoex.shared.extensions.InstalledExtension
import kotlin.time.Clock
import kotlin.time.Duration.Companion.milliseconds
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.transform
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.withContext

/** Each one filters and sorts the whole library again. */
internal val BETWEEN_CHANGES = 500.milliseconds

/** What the sources say of a manga, by what is known of them. */
internal data class News(
  /** Chapters to read in order; null when unknown. */
  val unread: Int? = null,
  /** Those another source has past the chosen one and the progress. */
  val ahead: Int = 0,
  val latest: Double? = null,
  val scanning: Boolean = false,
)

/** The [News] of every manga, without asking any source. */
internal class NewsReader(
  private val store: SourceStore,
  private val files: Files,
  installed: StateFlow<List<InstalledExtension>>,
  scope: CoroutineScope,
  private val clock: () -> Long = { Clock.System.now().toEpochMilliseconds() },
) {
  /** The kept list of a chosen source, from before the read that failed at [failedAt]. */
  private class KeptList(
    val source: String,
    val url: String,
    val failedAt: Long?,
    /** What its numbers were counted with. */
    val season: Season?,
    val own: Int?,
    val numbers: List<Double>?,
  )

  /** The answer for a manga, and what it came [from]: a scan changes a few, and the library asks for all. */
  private class Answer(val read: Int, val from: Array<Any?>, val news: News)

  private val here =
    installed.map(::ids).stateIn(scope, SharingStarted.Eagerly, ids(installed.value))

  private val lists = MutableStateFlow<Map<Int, KeptList>>(emptyMap())

  private val answers = mutableMapOf<Int, Answer>()

  /** Compose filters off the main thread, and a new filter can start before the last one ends. */
  private val answering = Mutex()

  /** Emits when some [of] may answer something else, a burst of them as one. */
  val changes: Flow<*> =
    combine(store.state, here, lists, store.scans.map { it.keys }.distinctUntilChanged()) { _, _, _, _ -> }
      .conflate()
      .transform {
        emit(it)
        delay(BETWEEN_CHANGES)
      }

  init {
    scope.launch {
      store.loaded()
      store.state
        .distinctUntilChanged { old, new ->
          old.matches === new.matches && old.probes === new.probes &&
            old.seasons === new.seasons && old.offsets === new.offsets
        }
        .conflate()
        .collect { kept -> lists.value = withContext(Dispatchers.Default) { listsOf(kept) } }
    }
  }

  fun of(manga: Int, read: Int): News {
    val kept = store.state.value
    val news =
      if (answering.tryLock()) {
        try {
          remembered(manga, read, kept)
        } finally {
          answering.unlock()
        }
      } else {
        answer(manga, read, kept)
      }
    return if (manga in store.scans.value) news.copy(scanning = true) else news
  }

  private fun remembered(manga: Int, read: Int, kept: Kept): News {
    val key = "$manga"
    val from =
      arrayOf(
        kept.matches[key], kept.probes[key], kept.excluded[key], kept.pins[key],
        kept.seasons[key], kept.offsets[key], lists.value[manga], here.value,
      )
    val last = answers[manga]?.takeIf { it.read == read && from.indices.all { i -> from[i] === it.from[i] } }
    return (last ?: Answer(read, from, answer(manga, read, kept)).also { answers[manga] = it }).news
  }

  private fun answer(manga: Int, read: Int, kept: Kept): News {
    val probes = kept.counted(manga)
    val judged = kept.judged(manga)
    val match = kept.match(manga)
    if (match == null) {
      // A match that isn't one says the user wants none.
      val best =
        if ("$manga" in kept.matches) emptyList() else readable(probes.keys, judged, probes).map(probes::getValue)
      return News(best.maxOfOrNull { it.unread(read) }, latest = best.maxOfOrNull { it.latest })
    }
    val probe = kept.probes(manga)[match.sourceId]?.takeIf { it.matched }
    val numbers = lists.value[manga]?.takeIf { it.source == match.sourceId && it.url == match.manga?.url }?.numbers
    val (reach, latest) =
      when {
        match.manga == null || !kept.isCounted(manga, match.sourceId) -> null
        probe != null -> probe.reach(read) to probe.latest
        numbers != null -> reach(numbers, read) to latestOf(numbers)
        else -> null
      } ?: return News()
    val others = readable(probes.keys.filter { it in here.value }, judged, probes) - match.sourceId
    val best = others.maxOfOrNull { probes.getValue(it).reach(read) } ?: 0
    return News((reach - read).coerceAtLeast(0), (best - maxOf(reach, read)).coerceAtLeast(0), latest)
  }

  private fun ids(installed: List<InstalledExtension>): Set<String> = allSources(installed).mapTo(HashSet()) { it.id }

  private suspend fun listsOf(kept: Kept): Map<Int, KeptList> {
    val next = mutableMapOf<Int, KeptList>()
    for (key in kept.matches.keys) {
      val manga = key.toIntOrNull() ?: continue
      val match = kept.match(manga) ?: continue
      val url = match.manga?.url ?: continue
      val source = match.sourceId
      val probe = kept.probes(manga)[source]
      if (probe?.matched == true) continue
      val season = kept.season(manga)
      val own = kept.offsets(manga)[source]
      val last =
        lists.value[manga]?.takeIf {
          it.source == source && it.url == url && it.failedAt == probe?.updatedAt && it.season == season && it.own == own
        }
      next[manga] = last ?: KeptList(source, url, probe?.updatedAt, season, own, numbers(kept, manga, source, url))
    }
    return next
  }

  private suspend fun numbers(kept: Kept, manga: Int, source: String, url: String): List<Double>? {
    val answer = files.chapters(manga, source)?.takeIf { it.manga.url == url } ?: return null
    val listed = rows(answer)
    return listed.inSeason(kept.count(manga, source, answer.manga.title, listed, clock())).map { it.number }
  }
}
