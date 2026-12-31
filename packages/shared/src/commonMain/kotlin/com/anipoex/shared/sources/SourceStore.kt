package com.anipoex.shared.sources

import com.anipoex.shared.Saved
import com.anipoex.shared.detail.Chain
import com.anipoex.shared.sync.SyncTable
import com.anipoex.shared.sync.changed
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
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.flow.updateAndGet
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.serializer

// The Expo app's names and shapes, which it syncs.
private const val MATCHES = "source-matches"
private const val PROBES = "source-probes"
private const val EXCLUSIONS = "source-exclusions"
private const val PINS = "source-pins"
private const val MANUAL = "source-manual-matches"
private const val CHALLENGED = "source-challenged"
private const val SEASONS = "prequels"
private const val OFFSETS = "chapter-offsets"
private const val SEEN = "seen-reach"

private val format = Json { ignoreUnknownKeys = true }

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
  /** Only this device's: each one tells its own user. */
  val seen: Map<String, Seen> = emptyMap(),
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
          seen = read(SEEN),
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
    write(SEEN, { rest() }) { it.seen }
  }

  /** For what decides which chapters count. */
  private inline fun edit(change: (Kept) -> Kept) = mutableState.update { change(it).forgettingSeen(it) }

  /** All but [Kept.matches] is read from files. */
  suspend fun loaded() {
    loading.await()
  }

  /** Null forgets it. */
  fun keepMatch(manga: Int, match: JsonElement?) {
    edit {
      it.copy(matches = if (match == null) it.matches - "$manga" else it.matches + ("$manga" to match))
    }
    writeMatches()
  }

  private fun writeMatches() = saved.write(MATCHES, Json.encodeToString(state.value.matches))

  suspend fun record(manga: Int, source: String, probe: Probe) {
    loaded()
    mutableState.update { it.copy(probes = it.probes + ("$manga" to it.probes(manga) + (source to probe))) }
  }

  fun saw(manga: Int, seen: Seen?) = mutableState.update {
    if (it.seen["$manga"] == seen) it
    else it.copy(seen = if (seen == null) it.seen - "$manga" else it.seen + ("$manga" to seen))
  }

  /** The page the user wants for [source]; null forgets it. */
  suspend fun keepManual(manga: Int, source: String, match: ManualMatch?) {
    loaded()
    edit {
      val pages = if (match == null) it.manual(manga) - source else it.manual(manga) + (source to match)
      it.copy(manual = it.manual + ("$manga" to pages))
    }
  }

  /** What AniList says now, unless a prequel it has no total for has one here. */
  suspend fun keepSeason(manga: Int, chain: Chain) {
    loaded()
    val now = chain.season.takeIf { it.prequels.isNotEmpty() || it.sequel == true }
    edit {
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
    edit {
      val own = it.offsets(manga)
      if (own[source] == offset) return@edit it
      val now = if (offset == null) own - source else own + (source to offset)
      it.copy(offsets = if (now.isEmpty()) it.offsets - "$manga" else it.offsets + ("$manga" to now))
    }
  }

  suspend fun judge(manga: Int, change: (Judged) -> Judged) {
    loaded()
    val before = state.value.judged(manga)
    val after = change(before)
    if (after != before)
      edit {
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

  /** What syncs with the user's other devices; the rest, such as the chapters, stays here. */
  val tables: List<SyncTable<*>> =
    listOf(
      // A scan's pick follows what reads here; one by hand beats it anywhere.
      perManga("matches", { it.matches }, { copy(matches = it) }, ::isAuto, localYields = true) { writeMatches() },
      perSource("manual-matches", { it.manual }, { copy(manual = it) }),
      perManga("prequels", { it.seasons }, { copy(seasons = it) }),
      perSource("chapter-offsets", { it.offsets }, { copy(offsets = it) }),
      perSource("exclusions", { it.excluded }, { copy(excluded = it) }, { it.reason == Reason.Error.key }),
      perSource("pins", { it.pins }, { copy(pins = it) }),
      perSource("probes", { it.probes }, { copy(probes = it) }, { it.errored }),
    )

  private inline fun <reified T : Any> perManga(
    name: String,
    noinline table: (Kept) -> Map<String, T>,
    noinline put: Kept.(Map<String, T>) -> Kept,
    noinline local: (T) -> Boolean = { false },
    localYields: Boolean = false,
    noinline written: () -> Unit = {},
  ): SyncTable<T> =
    Synced(name, serializer(), false, table, table, { put(table(this).changed(it)) }, local, localYields, written)

  private inline fun <reified T : Any> perSource(
    name: String,
    noinline table: (Kept) -> Map<String, Map<String, T>>,
    noinline put: Kept.(Map<String, Map<String, T>>) -> Kept,
    noinline local: (T) -> Boolean = { false },
  ): SyncTable<T> =
    Synced(name, serializer(), true, table, { table(it).flat() }, { put(table(this).changedDeep(it)) }, local)

  private inner class Synced<T : Any>(
    override val name: String,
    private val serializer: KSerializer<T>,
    /** Its keys are `manga/source`, not only the manga. */
    private val bySource: Boolean,
    private val table: (Kept) -> Map<String, *>,
    private val records: (Kept) -> Map<String, T>,
    private val put: Kept.(Map<String, T?>) -> Kept,
    private val local: (T) -> Boolean,
    override val localYields: Boolean = false,
    private val written: () -> Unit = {},
  ) : SyncTable<T> {
    override val changes = flow {
      state.distinctUntilChanged { old, new -> table(old) === table(new) }.conflate().collect {
        emit(it)
        rest()
      }
    }

    override suspend fun read(): Map<String, T> {
      loaded()
      return records(state.value)
    }

    override suspend fun write(seen: Map<String, T>, changes: Map<String, T?>): Set<String> {
      loaded()
      var taken = emptyMap<String, T?>()
      edit { kept ->
        val now = records(kept)
        taken = changes.filterKeys { ('/' in it) == bySource && now[it] == seen[it] }
        if (taken.isEmpty()) kept else kept.put(taken)
      }
      if (taken.isNotEmpty()) written()
      return taken.keys
    }

    override fun encode(value: T) = format.encodeToJsonElement(serializer, value)

    override fun decode(json: JsonElement): T? =
      try {
        format.decodeFromJsonElement(serializer, json)
      } catch (_: IllegalArgumentException) {
        null
      }

    override fun isLocal(value: T) = local(value)
  }

  private fun readMatches(): Map<String, JsonElement> =
    try {
      saved.read(MATCHES)?.let { Json.decodeFromString<Map<String, JsonElement>>(it) }.orEmpty()
    } catch (_: IllegalArgumentException) {
      emptyMap()
    }
}

private fun isAuto(match: JsonElement) = ((match as? JsonObject)?.get("auto") as? JsonPrimitive)?.booleanOrNull == true

/** By `manga/source`. */
private fun <T> Map<String, Map<String, T>>.flat(): Map<String, T> = buildMap {
  for ((manga, own) in this@flat) for ((source, value) in own) put("$manga/$source", value)
}

private fun <T : Any> Map<String, Map<String, T>>.changedDeep(changes: Map<String, T?>): Map<String, Map<String, T>> {
  val all = toMutableMap()
  for ((manga, own) in changes.entries.groupBy { it.key.substringBefore('/') }) {
    val now = all[manga].orEmpty().changed(own.associate { it.key.substringAfter('/') to it.value })
    if (now.isEmpty()) all -= manga else all[manga] = now
  }
  return all
}
