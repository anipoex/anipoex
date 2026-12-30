package com.anipoex.shared.sources

import com.anipoex.shared.Saved
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.dropWhile
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.flow.updateAndGet
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement

// The Expo app's names and shapes, which it syncs.
private const val MATCHES = "source-matches"
private const val PROBES = "source-probes"
private const val EXCLUSIONS = "source-exclusions"
private const val PINS = "source-pins"
private const val CHALLENGED = "source-challenged"

/** A scan finds something new every moment, and each write has every manga. */
private val BETWEEN_WRITES = 2.seconds

/** By manga, then by source. */
internal data class Kept(
  /** As stored, so what this version can't read is left alone. */
  val matches: Map<String, JsonElement> = emptyMap(),
  val probes: Map<String, Map<String, Probe>> = emptyMap(),
  val excluded: Map<String, Map<String, Exclusion>> = emptyMap(),
  val pins: Map<String, Map<String, Pin>> = emptyMap(),
  /** Sources whose site asked for a check, and when it first did. */
  val challenged: Map<String, Long> = emptyMap(),
) {
  fun match(manga: Int) = readMatch(matches["$manga"])

  fun probes(manga: Int) = probes["$manga"].orEmpty()

  fun judged(manga: Int) = Judged(excluded["$manga"].orEmpty(), pins["$manga"].orEmpty())
}

/** What is known of every manga's sources, the same after a restart. */
internal class SourceStore(private val saved: Saved, private val files: Files, private val scope: CoroutineScope) {
  private val mutableState = MutableStateFlow(Kept(matches = readMatches()))
  val state: StateFlow<Kept> = mutableState

  /** What is being read now, by manga; one with nothing running isn't here. */
  val scans = MutableStateFlow<Map<Int, Scan>>(emptyMap())

  private val loading =
    scope.async {
      val read =
        Kept(
          probes = files.table(PROBES),
          excluded = files.table(EXCLUSIONS),
          pins = files.table(PINS),
          challenged = files.table(CHALLENGED),
        )
      mutableState.updateAndGet { read.copy(matches = it.matches) }
    }

  init {
    write(PROBES) { it.probes }
    write(EXCLUSIONS) { it.excluded }
    write(PINS) { it.pins }
    write(CHALLENGED) { it.challenged }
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

  suspend fun judge(manga: Int, change: (Judged) -> Judged) {
    loaded()
    val before = state.value.judged(manga)
    val after = change(before)
    if (after == before) return
    mutableState.update {
      it.copy(excluded = it.excluded + ("$manga" to after.excluded), pins = it.pins + ("$manga" to after.pins))
    }
    // Its page may be the wrong one: back in, it is searched again.
    after.excluded.keys.filter { after.excludes(it) && !before.excludes(it) }.forEach { files.drop(manga, it) }
  }

  /** For good: the first time stays. */
  suspend fun challenge(sources: List<String>, now: Long) {
    loaded()
    val new = sources - state.value.challenged.keys
    if (new.isNotEmpty()) mutableState.update { it.copy(challenged = it.challenged + new.associateWith { now }) }
  }

  private inline fun <reified T> write(name: String, crossinline table: (Kept) -> Map<String, T>) {
    scope.launch {
      val read = table(loading.await())
      state
        .map { table(it) }
        .distinctUntilChanged { old, new -> old === new }
        .dropWhile { it === read }
        .conflate()
        .collect {
          files.keepTable(name, it)
          delay(BETWEEN_WRITES)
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
