package com.anipoex.shared.sources

import com.anipoex.shared.Saved
import com.anipoex.shared.detail.Chain
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.dropWhile
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.flow.updateAndGet
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement

// The Expo app's names and shapes, which it syncs.
private const val MATCHES = "source-matches"
private const val PROBES = "source-probes"
private const val EXCLUSIONS = "source-exclusions"
private const val PINS = "source-pins"
private const val MANUAL = "source-manual-matches"
private const val CHALLENGED = "source-challenged"
private const val SEASONS = "prequels"
private const val OFFSETS = "chapter-offsets"

/** A scan finds something new every moment, and each write has every manga. */
private val BETWEEN_WRITES = 2.seconds

/** What a scan may lose if the app is killed; when it ends, it is all written. */
private val WHILE_SCANNING = 15.seconds

/** By manga, then by source. */
internal data class Kept(
  /** As stored, so what this version can't read is left alone. */
  val matches: Map<String, JsonElement> = emptyMap(),
  val probes: Map<String, Map<String, Probe>> = emptyMap(),
  val excluded: Map<String, Map<String, Exclusion>> = emptyMap(),
  val pins: Map<String, Map<String, Pin>> = emptyMap(),
  /** The pages chosen by hand. */
  val manual: Map<String, Map<String, ManualMatch>> = emptyMap(),
  /** Sources whose site asked for a check, and when it first did. */
  val challenged: Map<String, Long> = emptyMap(),
  /** One for each manga whose numbers AniList says something of. */
  val seasons: Map<String, Season> = emptyMap(),
  /** What the user says a page counts before the manga, 0 too. */
  val offsets: Map<String, Map<String, Int>> = emptyMap(),
) {
  fun match(manga: Int) = readMatch(matches["$manga"])

  fun probes(manga: Int) = probes["$manga"].orEmpty()

  fun manual(manga: Int) = manual["$manga"].orEmpty()

  fun season(manga: Int) = seasons["$manga"]

  fun offsets(manga: Int) = offsets["$manga"].orEmpty()

  /** The probes that say something of the manga's own numbers. */
  fun counted(manga: Int) = counted(probes(manga), season(manga), offsets(manga))

  fun isCounted(manga: Int, source: String) =
    probes(manga)[source]?.isCounted(season(manga), offsets(manga)[source]) != false

  /** How the numbers of a page called [title] become the manga's. */
  fun count(manga: Int, source: String, title: String, listed: List<ChapterRow>, now: Long) =
    countOf(season(manga), offsets(manga)[source], title, listed.map { it.number }, now)

  fun judged(manga: Int) = Judged(excluded["$manga"].orEmpty(), pins["$manga"].orEmpty())
}

/** What is known of every manga's sources, the same after a restart. */
internal class SourceStore(private val saved: Saved, private val files: Files, private val scope: CoroutineScope) {
  private val mutableState = MutableStateFlow(Kept(matches = readMatches()))
  val state: StateFlow<Kept> = mutableState

  /** What is being read now, by manga; one with nothing running isn't here. */
  val scans = MutableStateFlow<Map<Int, Scan>>(emptyMap())

  private val unreadable = mutableSetOf<String>()

  private val loading =
    scope.async {
      val read =
        Kept(
          probes = read(PROBES), excluded = read(EXCLUSIONS), pins = read(PINS),
          manual = read(MANUAL), challenged = read(CHALLENGED), seasons = read(SEASONS), offsets = read(OFFSETS),
        )
      mutableState.updateAndGet { read.copy(matches = it.matches) }
    }

  init {
    write(PROBES, { rest() }) { it.probes }
    write(EXCLUSIONS, ::restUnlessByHand) { it.excluded }
    write(PINS) { it.pins }
    write(MANUAL) { it.manual }
    write(CHALLENGED) { it.challenged }
    write(SEASONS) { it.seasons }
    write(OFFSETS) { it.offsets }
  }

  /** All but [Kept.matches] is read from files. */
  suspend fun loaded() {
    loading.await()
  }

  /** Null forgets it. */
  fun keepMatch(manga: Int, match: JsonElement?) {
    mutableState.update {
      it.copy(matches = if (match == null) it.matches - "$manga" else it.matches + ("$manga" to match))
    }
    saved.write(MATCHES, Json.encodeToString(state.value.matches))
  }

  suspend fun record(manga: Int, source: String, probe: Probe) {
    loaded()
    mutableState.update { it.copy(probes = it.probes + ("$manga" to it.probes(manga) + (source to probe))) }
  }

  /** The page the user wants for [source]; null forgets it. */
  suspend fun keepManual(manga: Int, source: String, match: ManualMatch?) {
    loaded()
    mutableState.update {
      val pages = if (match == null) it.manual(manga) - source else it.manual(manga) + (source to match)
      it.copy(manual = it.manual + ("$manga" to pages))
    }
  }

  /** What AniList says now, unless a prequel it has no total for has one here. */
  suspend fun keepSeason(manga: Int, chain: Chain) {
    loaded()
    val now = chain.season.takeIf { it.prequels.isNotEmpty() || it.sequel == true }
    mutableState.update {
      val stored = it.season(manga)
      val ids = chain.season.prequels.map(Prequel::id) + listOfNotNull(chain.stoppedAt)
      val further = chain.stoppedAt != null && stored?.prequels.orEmpty().map(Prequel::id).take(ids.size) == ids
      when {
        further || now == stored -> it
        now == null -> it.copy(seasons = it.seasons - "$manga")
        else -> it.copy(seasons = it.seasons + ("$manga" to now))
      }
    }
  }

  /** Null goes back to the automatic one. */
  suspend fun keepOffset(manga: Int, source: String, offset: Int?) {
    loaded()
    mutableState.update {
      val own = it.offsets(manga)
      if (own[source] == offset) return@update it
      val now = if (offset == null) own - source else own + (source to offset)
      it.copy(offsets = if (now.isEmpty()) it.offsets - "$manga" else it.offsets + ("$manga" to now))
    }
  }

  suspend fun judge(manga: Int, change: (Judged) -> Judged) {
    loaded()
    val before = state.value.judged(manga)
    val after = change(before)
    if (after != before)
      mutableState.update {
        val pins = if (after.pins == before.pins) it.pins else it.pins + ("$manga" to after.pins)
        it.copy(excluded = it.excluded + ("$manga" to after.excluded), pins = pins)
      }
    // Their page may be the wrong one: back in, they are searched again.
    // All of them, as a read can end after its source was left out.
    after.excluded.keys.filter(after::excludes).forEach { files.drop(manga, it) }
  }

  /** For good: the first time stays. */
  suspend fun challenge(sources: List<String>, now: Long) {
    loaded()
    val new = sources - state.value.challenged.keys
    if (new.isNotEmpty()) mutableState.update { it.copy(challenged = it.challenged + new.associateWith { now }) }
  }

  private suspend fun rest() {
    delay(BETWEEN_WRITES)
    withTimeoutOrNull(WHILE_SCANNING) { scans.first { it.isEmpty() } }
  }

  /** What the user decides has a pin, which is written at once: apart, it would say the opposite. */
  private suspend fun restUnlessByHand(written: Kept) {
    withTimeoutOrNull(WHILE_SCANNING) {
      combine(scans, state) { now, kept -> now.isEmpty() || kept.pins !== written.pins }.first { it }
    }
  }

  private suspend inline fun <reified T> read(name: String): Map<String, T> =
    files.table<T>(name) ?: emptyMap<String, T>().also { unreadable += name }

  private inline fun <reified T> write(
    name: String,
    noinline rest: suspend (Kept) -> Unit = {},
    crossinline table: (Kept) -> Map<String, T>,
  ) {
    scope.launch {
      val read = table(loading.await())
      // Writing would lose all it has.
      if (name in unreadable) return@launch
      state
        .distinctUntilChanged { old, new -> table(old) === table(new) }
        .dropWhile { table(it) === read }
        .conflate()
        .collect {
          files.keepTable(name, table(it))
          rest(it)
        }
    }
  }

  private fun readMatches(): Map<String, JsonElement> =
    try {
      saved.read(MATCHES)?.let { Json.decodeFromString<Map<String, JsonElement>>(it) }.orEmpty()
    } catch (_: IllegalArgumentException) {
      emptyMap()
    }
}
