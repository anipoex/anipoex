package com.anipoex.shared.sources

import com.anipoex.shared.extensions.InstalledExtension
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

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
) {
  /** The kept list of a chosen source, from before the read that failed at [failedAt]. */
  private class KeptList(val source: String, val url: String, val failedAt: Long?, val numbers: List<Double>?)

  private val here =
    installed.map(::ids).stateIn(scope, SharingStarted.Eagerly, ids(installed.value))

  private val lists = MutableStateFlow<Map<Int, KeptList>>(emptyMap())

  /** Emits when some [of] may answer something else. */
  val changes: Flow<*> =
    combine(store.state, here, lists, store.scans.map { it.keys }.distinctUntilChanged()) { _, _, _, _ -> }

  init {
    scope.launch {
      store.loaded()
      store.state
        .distinctUntilChanged { old, new -> old.matches === new.matches && old.probes === new.probes }
        .conflate()
        .collect { kept -> lists.value = withContext(Dispatchers.Default) { listsOf(kept) } }
    }
  }

  fun of(manga: Int, read: Int): News {
    val scanning = manga in store.scans.value
    val kept = store.state.value
    val probes = kept.probes(manga)
    val judged = kept.judged(manga)
    val match = kept.match(manga)
    if (match == null) {
      // A match that isn't one says the user wants none.
      val best = if ("$manga" in kept.matches) emptyList() else readable(probes.keys, judged, probes).map(probes::getValue)
      return News(best.maxOfOrNull { it.unread(read) }, latest = best.maxOfOrNull { it.latest }, scanning = scanning)
    }
    val probe = probes[match.sourceId]?.takeIf { it.matched }
    val numbers = lists.value[manga]?.takeIf { it.source == match.sourceId && it.url == match.manga?.url }?.numbers
    val (reach, latest) =
      when {
        match.manga == null -> null
        probe != null -> probe.reach(read) to probe.latest
        numbers != null -> reach(numbers, read) to latestOf(numbers)
        else -> null
      } ?: return News(scanning = scanning)
    val others = readable(probes.keys.filter { it in here.value }, judged, probes) - match.sourceId
    val best = others.maxOfOrNull { probes.getValue(it).reach(read) } ?: 0
    return News((reach - read).coerceAtLeast(0), (best - maxOf(reach, read)).coerceAtLeast(0), latest, scanning)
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
      val last = lists.value[manga]?.takeIf { it.source == source && it.url == url && it.failedAt == probe?.updatedAt }
      next[manga] =
        last
          ?: KeptList(
            source,
            url,
            probe?.updatedAt,
            files.chapters(manga, source)?.takeIf { it.manga.url == url }?.let { list -> rows(list).map { it.number } },
          )
    }
    return next
  }
}
