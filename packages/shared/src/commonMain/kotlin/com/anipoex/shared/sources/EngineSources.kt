package com.anipoex.shared.sources

import com.anipoex.shared.detail.MangaDetail
import com.anipoex.shared.detail.TitleRow
import com.anipoex.shared.extensions.Extensions
import com.anipoex.shared.extensions.InstalledExtension
import com.anipoex.shared.extensions.SourceManga
import com.anipoex.shared.extensions.deviceLanguage
import kotlin.time.Clock
import kotlin.time.Duration
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement

/** The scan's choice waits for the answer. */
private val HOSTS_TIME = 3.seconds

internal const val OFFLINE = "You're offline"

/** The chapters on screen; [page] says whose they are. */
private data class Listed(
  val page: Page? = null,
  /** As the source numbers them. */
  val listed: List<ChapterRow> = emptyList(),
  val count: Count = Count(),
  val loading: Boolean = true,
  val problem: String? = null,
) {
  val rows = listed.inSeason(count)
  private val parts = rows.groupBy { it.part }

  fun of(part: SeasonPart) = parts[part].orEmpty()
}

/** Where chapters come from. [manga] is null while the source is being searched. */
private data class Page(val manga: Int, val source: SourceItem, val at: SourceManga?)

private data class Known(
  val manga: MangaDetail? = null,
  /** The search that counts for each manga. */
  val searching: Map<Int, Int> = emptyMap(),
  val listed: Listed = Listed(),
)

/** What to go back to; [pick] is the scan's choice it undoes, if it was one. */
internal class Before(val manga: Int, val match: JsonElement?, val pick: SourceMatch? = null)

internal class EngineSources(
  private val engine: Extensions,
  private val installed: StateFlow<List<InstalledExtension>>,
  private val store: SourceStore,
  private val files: Files,
  private val options: StateFlow<SourceOptions>,
  opened: Flow<MangaDetail?>,
  private val progressOf: (manga: Int) -> Int,
  /** Emits when [progressOf] may answer something else. */
  progressed: Flow<*>,
  private val scope: CoroutineScope,
  online: suspend () -> Boolean,
  private val readIcons: () -> Unit = {},
  private val language: String = deviceLanguage(),
  private val clock: () -> Long = { Clock.System.now().toEpochMilliseconds() },
  searchTime: Duration = 30.seconds,
  // Some sources build the list slowly, for up to two minutes.
  chaptersTime: Duration = 3.minutes,
  private val news: ScanNews? = null,
) : Sources {
  private val mutableProblems = MutableSharedFlow<String>(extraBufferCapacity = 4)
  override val problems: Flow<String> = mutableProblems

  private val reader = SourceReader(engine, files, store, scope, searchTime, chaptersTime, clock)
  private val search = TitleSearch(engine, scope, searchTime, { titles(it).all }, reader::known, ::found)
  private val scanner = Scanner(reader, store, scope, progressOf, online, clock, ::landed)

  private val known = MutableStateFlow(Known())
  override val state: StateFlow<SourcesState> =
    combine(combine(known, store.state, store.scans, ::Triple), installed, options, progressed, search.state) { now, installed, options, _, search ->
        shown(now.first, now.second, now.third, installed, options, search)
      }
      .stateIn(scope, SharingStarted.Eagerly, SourcesState())

  private var searches = 0
  private var undoing: (() -> Unit)? = null

  /** Pages taken by their title that the user took back: not again until the app restarts. */
  private val declined = mutableSetOf<Triple<Int, String, String>>()

  init {
    scope.launch {
      opened.collect { manga ->
        if (manga?.id != known.value.manga?.id) search.stop()
        known.update { it.copy(manga = manga) }
      }
    }
    scope.launch {
      combine(known, store.state, installed) { now, kept, _ -> page(now, kept) }
        .distinctUntilChanged()
        .collect { page ->
          if (page?.at != null) load(page, again = false)
          else if (page != null && page.manga !in known.value.searching && match(page.manga)?.pending == true) {
            search(page.manga, page.source, titles(page.manga))
          }
        }
    }
    scope.launch { recountOnChanges() }
    scope.launch { known.map { it.manga?.id }.distinctUntilChanged().collectLatest { if (it != null) pickOnOpening(it) } }
  }

  private fun match(manga: Int) = store.state.value.match(manga)

  private fun manual(manga: Int, source: String) = store.state.value.manual(manga)[source]

  private fun titles(manga: Int) = titles(manga, known.value.manga?.takeIf { it.id == manga }?.titles.orEmpty())

  private fun titles(manga: Int, rows: List<TitleRow>): Titles {
    val kept = store.state.value
    return searchTitles(rows, kept.manual(manga).taught(), kept.season(manga)?.prequelTitles.orEmpty())
  }

  /** Null with nothing chosen, or a source no longer installed. */
  private fun page(now: Known = known.value, kept: Kept = store.state.value): Page? {
    val manga = now.manga?.id ?: return null
    val match = kept.match(manga) ?: return null
    return source(match.sourceId)?.let { Page(manga, it.copy(icon = null), match.manga) }
  }

  private fun source(id: String) = allSources(installed.value).find { it.id == id }

  private fun ranking(manga: Int, kept: Kept, options: SourceOptions): Ranking {
    val languages = options.languages.map { it.code }
    return Ranking(progressOf(manga), kept.challenged.keys, if (language in languages) languages else languages + language)
  }

  private fun shown(
    now: Known,
    kept: Kept,
    scans: Map<Int, Scan>,
    installed: List<InstalledExtension>,
    options: SourceOptions,
    searching: Searching?,
  ): SourcesState {
    val manga = now.manga?.id ?: return SourcesState()
    val match = kept.match(manga)
    val everySource = allSources(installed)
    val chosen = everySource.find { it.id == match?.sourceId }
    val probes = kept.probes(manga)
    val counted = kept.counted(manga)
    val judged = kept.judged(manga)
    val manual = kept.manual(manga)
    val ranking = ranking(manga, kept, options)
    val read = ranking.read
    val scan = scans[manga] ?: Scan()
    val offered = offered(installed, chosen?.id)
    val odd = suspicious(offered.map { it.id }, judged, counted)
    fun hasPage(source: SourceItem) =
      probes[source.id]?.matched == true || source.id == match?.sourceId && match.manga != null
    fun website(source: SourceItem) = source.home != null || hasPage(source)
    val numbersOn = !kept.season(manga)?.prequels.isNullOrEmpty()
    val (out, available) = offered.partition { judged.excludes(it.id) }
    val rows =
      available.sortedWith(compareBy<SourceItem> { placeOf(counted[it.id], it.id in odd) }.then(bestFirst(counted, ranking))).map {
        val scanning = it.id in scan.sources
        val probe = probes[it.id]?.takeIf { _ -> kept.isCounted(manga, it.id) }
        val earlier = probe?.onlyEarlier == true
        val ownOffset = it.id in kept.offsets(manga)
        val status = sourceStatus(probe, read, clock(), it.id in odd).run { if (earlier) copy(chapter = null) else this }
        SourceRow(
          source = it,
          status = if (scanning) status.copy(label = SCANNING, tone = Tone.Neutral) else status,
          chosen = it.id == chosen?.id,
          error = probes[it.id]?.error,
          website = website(it),
          scanning = scanning,
          suspicious = it.id in odd,
          challenged = it.id in kept.challenged,
          unmatched = probes[it.id]?.run { !matched && !errored } == true,
          rail = searching?.rail(it.id, manual[it.id]),
          // One set by hand can be undone though the last read failed.
          offsetEditable = hasPage(it) && (numbersOn || ownOffset) || ownOffset && probes[it.id]?.errored == true,
          onlyEarlier = earlier,
        )
      }.sortedBy { it.rail.place }
    val excluded =
      out
        .map {
          val reason = reasonOf(judged.excluded.getValue(it.id).reason)
          val error = probes[it.id]?.error
          val rail = searching?.rail(it.id, manual[it.id])
          ExcludedRow(it, reason, judged.byHand(it.id), error, website(it), it.id in scan.sources, rail)
        }
        .sortedWith(compareBy({ it.rail.place }, { it.reason.place }, { it.source.name.lowercase() }))
    val switches =
      match?.let { switches(everySource, it.sourceId, reached(now, kept, it, read), judged, counted, read) }.orEmpty()
    val title = searching?.takeIf { it.results.isNotEmpty() }?.let { TitleQuery(it.title, titles(manga).each) }
    val base =
      SourcesState(
        rows, excluded, scan.progress, scan.sources.isNotEmpty(), chosen,
        progress = read, switches = switches, title = title,
      )
    if (chosen == null || match == null) return base.copy(notice = unchosen(offered.isEmpty()))
    if (manga in now.searching) return base.copy(loading = true)
    if (match.pending) {
      val problem = probes[chosen.id]?.error ?: "Check your connection and try again."
      return base.copy(notice = Notice("Couldn't search ${chosen.name}", problem, Remedy.Retry))
    }
    if (match.manga == null) {
      val missing = "This title wasn't found in ${chosen.name}."
      return base.copy(notice = Notice("No match", missing, Remedy.Another, search = "Search on ${chosen.name}"))
    }
    // Until its load starts, the list is still another page's.
    val list = now.listed.takeIf { it.page == page(now, kept) } ?: Listed()
    val problem = list.problem
    return base.copy(
      chapters = list.of(SeasonPart.This),
      earlier = list.of(SeasonPart.Earlier),
      next = list.of(SeasonPart.Next),
      seasonStart = seasonStart(list.count.offset),
      loading = list.loading && list.rows.isEmpty(),
      refreshing = list.loading && list.rows.isNotEmpty(),
      notice =
        when {
          list.loading || list.rows.isNotEmpty() -> null
          problem != null -> Notice("Couldn't load chapters", problem, Remedy.Retry)
          else -> Notice("No chapters available", "${chosen.name} has none for this manga yet.", Remedy.Retry)
        },
    )
  }

  /** The chosen source's; its list answers after a read that failed. Null when unknown. */
  private fun reached(now: Known, kept: Kept, match: SourceMatch, read: Int): Int? {
    if (match.manga == null) return null
    val manga = now.manga?.id ?: return null
    if (!kept.isCounted(manga, match.sourceId)) return null
    kept.probes(manga)[match.sourceId]?.takeIf { it.matched }?.let { return it.reach(read) }
    val rows = now.listed.takeIf { it.page == page(now, kept) }?.rows.orEmpty()
    return if (rows.isEmpty()) null else reach(rows.map { it.number }, read)
  }

  private fun unchosen(noSources: Boolean) =
    if (noSources) Notice("No sources installed", "Install an extension from the Extensions tab.", null)
    else Notice("Pick a source", "Choose where to read this manga.", Remedy.Choose)

  override fun choose(source: String) {
    val manga = known.value.manga?.id ?: return
    val item = source(source) ?: return
    val current = match(manga)
    // One with no match, or a search that failed, is tried again.
    if (current?.sourceId == source && current.manga != null) return
    keep(manga, SourceMatch(source).toJson())
    search(manga, item, titles(manga))
  }

  private val mutableSwitched = MutableSharedFlow<Said>(extraBufferCapacity = 1)
  override val switched: Flow<Said> = mutableSwitched

  override fun switchTo(source: String) {
    val manga = known.value.manga?.id ?: return
    val item = source(source) ?: return
    val last = Before(manga, store.state.value.matches["$manga"])
    undoing = { undo(last) }
    choose(source)
    mutableSwitched.tryEmit(Said("Switched to ${item.name}", "Undo"))
  }

  override fun undo() {
    undoing?.invoke()
    undoing = null
  }

  internal fun undo(last: Before) {
    val now = match(last.manga)
    // The user may have chosen by hand since the scan did.
    if (last.pick != null && (now?.sourceId != last.pick.sourceId || now.auto != last.pick.auto)) return
    keep(last.manga, last.match)
  }

  override fun deselect() {
    known.value.manga?.let { keep(it.id, DESELECTED) }
  }

  /** Whatever the manga was being searched for no longer counts. */
  private fun keep(manga: Int, match: JsonElement?) {
    store.keepMatch(manga, match)
    known.update { it.copy(searching = it.searching - manga) }
  }

  override fun refresh(): Job {
    val page = page() ?: return nothing()
    if (page.at != null) return load(page, again = true)
    return search(page.manga, page.source, titles(page.manga))
  }

  private fun nothing() = Job().apply { complete() }

  override fun scan(): Job = run(null)

  override fun rescan(source: String): Job = run(setOf(source))

  /** [undo] is that of a change just said: a first source for the manga joins it instead of taking its place. */
  private fun run(only: Set<String>?, manga: MangaDetail? = known.value.manga, undo: (() -> Unit)? = null): Job {
    if (manga == null) return nothing()
    return scope.launch {
      val scan = if (only == null) scanAll(manga.id, manga.titles) else scan(manga.id, manga.titles, only)
      if (scan.end == ScanEnd.Offline) mutableProblems.tryEmit(OFFLINE)
      if (scan.said == null || known.value.manga?.id != manga.id) return@launch
      val pick = { scan.pick?.let(::undo) }
      if (undo != null && scan.pick?.match == null) {
        undoing = { pick(); undo() }
        return@launch
      }
      undoing = { pick() }
      mutableSwitched.tryEmit(scan.said)
    }
  }

  /** What a scan of a manga did; [pick] undoes the source it chose, which [said] names. */
  internal class Scanned(
    val end: ScanEnd,
    val pick: Before? = null,
    val said: Said? = null,
    /** The chapter after which its news starts; null with none. */
    val grew: Int? = null,
  )

  /** Every source of one manga, which may be news by itself. */
  internal suspend fun scanAll(manga: Int, rows: List<TitleRow>, run: Run? = null): Scanned {
    news?.begins()
    val scan = scan(manga, rows, run = run)
    // Not waited for: it can ask AniList, and the scan is over.
    scope.launch { news?.tell(scan.grew?.let { mapOf(manga to it) }.orEmpty(), listOf(manga), null) }
    return scan
  }

  /** Reads the manga's sources and may choose the best, whichever page is open. */
  internal suspend fun scan(
    manga: Int,
    rows: List<TitleRow>,
    only: Set<String>? = null,
    run: Run? = null,
    onLeft: (Int) -> Unit = {},
  ): Scanned {
    store.loaded()
    val titles = titles(manga, rows)
    val sources = offered(installed.value, match(manga)?.sourceId)
    val before = store.state.value
    val end = scanner.scan(manga, titles, sources, only, run, onLeft)
    if (end == ScanEnd.Recent || end == ScanEnd.Nothing) return Scanned(end)
    val growth = store.state.value.growth(manga, sources.map { it.id }, progressOf(manga), before)
    store.saw(manga, growth.seen)
    if (end == ScanEnd.Offline) return Scanned(end, grew = growth.since)
    val hosts = attempt { inTime(HOSTS_TIME) { engine.challengedHosts() } }.getOrDefault(emptyList())
    val asked = sources.filter { it.home != null && hosts.any { host -> sameSite(host, it.home) } }
    store.challenge(asked.map { it.id }, clock())
    val last = store.state.value.matches["$manga"]
    val (source, match) = pick(manga, titles) ?: return Scanned(end, grew = growth.since)
    val unread = store.state.value.probes(manga)[source.id]?.unread(progressOf(manga)) ?: 0
    val more = if (unread > 0) " · +$unread" else ""
    val said = Said("Now reading from ${source.name}$more", "Undo pick")
    return Scanned(end, Before(manga, last, match), said, growth.since)
  }

  internal fun stop(manga: Int) = scanner.stop(manga)

  internal fun stop(manga: Int, source: String) = scanner.stop(manga, source)

  internal val noSources
    get() = allSources(installed.value).isEmpty()

  /** When any of its sources was last read; 0 for never. */
  internal suspend fun lastRead(manga: Int): Long {
    store.loaded()
    return store.state.value.probes(manga).values.maxOfOrNull { it.updatedAt } ?: 0
  }

  private fun offered(manga: Int) = offered(installed.value, match(manga)?.sourceId).map { it.id }

  /** Whether any source it can be read from has chapters past the progress, not only the chosen one. */
  internal fun hasNew(manga: Int): Boolean {
    val kept = store.state.value
    val probes = kept.counted(manga)
    return readable(offered(manga), kept.judged(manga), probes).any { probes.getValue(it).unread(progressOf(manga)) > 0 }
  }

  /** What the furthest source has past [since]; null for a manga not begun, all of which would be new. */
  internal suspend fun newOf(manga: Int, since: Int): NewRange? {
    val kept = store.state.value
    val read = progressOf(manga)
    val top = kept.furthest(offered(manga), read, manga)
    val from = maxOf(since, read) + 1
    if (read == 0 || top == null || top.reach < from) return null
    val stored = files.chapters(manga, top.source)
    val listed = stored?.let { files.listed(kept, manga, top.source, it.manga.url, clock()) }.orEmpty()
    // A half chapter of the last one counts.
    val fresh = listed.filter { it.number >= from && it.number < top.reach + 1 }.mapTo(HashSet()) { it.id }
    val uploads = stored?.chapters.orEmpty().filter { it.url in fresh }.map { it.dateUpload }
    return NewRange(from, top.reach, uploads.maxOrNull() ?: 0)
  }

  override fun stop(source: String) {
    known.value.manga?.let { scanner.stop(it.id, source) }
  }

  /** Chooses the best source by what the scans found, if it is better than the chosen one. */
  private fun pick(manga: Int, titles: Titles): Pair<SourceItem, SourceMatch>? {
    if (!options.value.autoPick) return null
    val kept = store.state.value
    val last = kept.match(manga)
    val probes = kept.counted(manga)
    val sources = offered(installed.value, last?.sourceId)
    val ranking = ranking(manga, kept, options.value)
    val next = nextPick(last, best(sources, kept.judged(manga), probes, ranking), probes, ranking.read) ?: return null
    // Over one by hand it counts as by hand: marked, that one would win on the other devices.
    val match = SourceMatch(next, auto = last == null || last.auto)
    val source = sources.first { it.id == next }
    keep(manga, match.toJson())
    search(manga, source, titles)
    return source to match
  }

  /** One the user wants without a source has a match that says so. */
  private suspend fun pickOnOpening(manga: Int) {
    store.loaded()
    installed.first { it.isNotEmpty() }
    // Those from before probes said what they were counted with.
    recount(manga) { it.offset == null }
    if ("$manga" !in store.state.value.matches) pick(manga, titles(manga))
  }

  private suspend fun recountOnChanges() {
    store.loaded()
    var last = store.state.value
    store.state.collect { now ->
      val before = last
      last = now
      if (now.seasons === before.seasons && now.offsets === before.offsets) return@collect
      (before.seasons.keys + now.seasons.keys + before.offsets.keys + now.offsets.keys)
        .filter { now.seasons[it] != before.seasons[it] || now.offsets[it] != before.offsets[it] }
        .forEach { manga -> manga.toIntOrNull()?.let { recount(it) } }
    }
  }

  /** From the kept lists, without asking any source. */
  private suspend fun recount(manga: Int, which: (Probe) -> Boolean = { true }) {
    known.update {
      val page = it.listed.page
      if (page?.manga != manga) it else it.copy(listed = it.listed.copy(count = count(page, it.listed.listed)))
    }
    for ((source, first) in store.state.value.probes(manga)) {
      if (!first.matched || !which(first)) continue
      val answer = files.chapters(manga, source)
      val listed = answer?.let { rows(it) }
      // Taken now: a scan may have found more meanwhile.
      val kept = store.state.value
      val probe = kept.probes(manga)[source] ?: continue
      val count = kept.count(manga, source, answer?.manga?.title.orEmpty(), listed.orEmpty(), clock())
      val next = probe.recounted(listed, count)
      if (next != probe) store.record(manga, source, next)
    }
  }

  private fun count(page: Page, listed: List<ChapterRow>) =
    store.state.value.count(page.manga, page.source.id, page.at?.title.orEmpty(), listed, clock())

  private suspend fun landed(manga: Int, source: String) {
    store.state.value.run { store.saw(manga, raised(manga, offered(manga), progressOf(manga))) }
    search.reread(manga, source)
    val at = files.chapters(manga, source)?.manga
    val kept = store.state.value
    val match = kept.match(manga)?.takeIf { it.sourceId == source } ?: return
    if (kept.judged(manga).excludes(source)) return keep(manga, null)
    if (at != null && at.url != match.manga?.url && kept.probes(manga)[source]?.matched == true) {
      // Its page moved, or no search had found it: the new one loads by itself.
      return keep(manga, match.copy(manga = at.copy(thumbnailUrl = null), pending = false).toJson())
    }
    page()?.takeIf { it.manga == manga && it.at != null }?.let { load(it, again = false) }
  }

  override fun exclude(source: String, reason: Reason): Job {
    val manga = known.value.manga?.id ?: return nothing()
    return scope.launch {
      store.judge(manga) { it.decide(source, reason, clock()) }
      if (match(manga)?.sourceId == source) keep(manga, null)
    }
  }

  override fun include(source: String): Job = whenIdle(setOf(source)) { it.decide(source, null, clock()) }

  override fun retryExcluded(): Job = whenIdle(null) { it.withoutAuto(clock()) }

  override fun resetExcluded(): Job = whenIdle(null) { it.reset(clock()) }

  /** A scan judging meanwhile would undo it, and the read after it wouldn't start. */
  private fun whenIdle(only: Set<String>?, change: (Judged) -> Judged): Job {
    val manga = known.value.manga ?: return nothing()
    val running = running(manga.id)
    if ((only ?: running).any { it in running }) return nothing()
    return scope.launch {
      store.judge(manga.id, change)
      run(only, manga).join()
    }
  }

  /** The sources being read by a scan. */
  private fun running(manga: Int) = store.scans.value[manga]?.sources.orEmpty()

  override fun loadIcons() = readIcons()

  override fun searchTitles(sources: List<String>) {
    val manga = known.value.manga ?: return
    val now = search.state.value
    val idle = sources.filter { now?.results?.get(it)?.failed != false }
    search.start(manga.id, idle, now?.title ?: titles(manga.id).search.firstOrNull() ?: manga.title)
  }

  override fun searchTitle(title: String) {
    val now = search.state.value ?: return
    if (title.isNotBlank()) search.start(now.manga, now.results.keys, title.trim())
  }

  override fun moreTitles(source: String) = search.more(source)

  override fun stopTitles(source: String?) = search.stop(source)

  override fun match(source: String, url: String): Job {
    val manga = known.value.manga ?: return nothing()
    val page = search.state.value?.results?.get(source)?.mangas?.find { it.url == url }
    // What the scan reads would land over the change.
    if (page == null || source in running(manga.id)) return nothing()
    return scope.launch {
      take(manga.id, source, ManualMatch(page))
      val followed = follow(manga.id)
      val unmatch: () -> Unit = { scope.launch { followed.forEach { forget(manga.id, it) } } }
      if (followed.isNotEmpty()) {
        undoing = unmatch
        val more = "Matched ${followed.size} more source${if (followed.size == 1) "" else "s"} by title"
        mutableSwitched.tryEmit(Said(more, "Unmatch"))
      }
      run(followed + source, manga, unmatch.takeIf { followed.isNotEmpty() }).join()
    }
  }

  override fun unmatch(source: String): Job {
    val manga = known.value.manga ?: return nothing()
    val manual = manual(manga.id, source) ?: return nothing()
    if (manual.byTitle) return scope.launch { forget(manga.id, source) }
    if (source in running(manga.id)) return nothing()
    return scope.launch {
      drop(manga.id, source)
      val item = source(source)
      if (item != null && match(manga.id)?.sourceId == source) {
        keep(manga.id, SourceMatch(source).toJson())
        search(manga.id, item, titles(manga.id, manga.titles)).join()
      }
      run(setOf(source), manga).join()
    }
  }

  private fun found(manga: Int, source: String) {
    val open = known.value.manga?.takeIf { it.id == manga } ?: return
    scope.launch {
      val followed = follow(manga, source)
      if (followed.isNotEmpty()) run(followed, open)
    }
  }

  /**
   * Gives the sources, or [only] one, the page they found with a title the
   * manga is known by, and answers which. None loses the match it has.
   */
  private suspend fun follow(manga: Int, only: String? = null): Set<String> {
    val kept = store.state.value
    val judged = kept.judged(manga)
    val searching = search.state.value?.takeIf { it.manga == manga } ?: return emptySet()
    val all = titles(manga).all
    val pages =
      searching.results
        .filterKeys {
          // One whose last read failed still has its page.
          val matched = it in kept.manual(manga) || it in searching.matched || kept.probes(manga)[it]?.matched == true
          val unwanted = judged.excludes(it) && judged.byHand(it)
          (only == null || it == only) && !matched && !unwanted && it !in running(manga)
        }
        .mapNotNull { (source, found) -> pickMatch(found.mangas, all)?.let { source to it } }
        .filter { (source, page) -> Triple(manga, source, page.url) !in declined }
    pages.forEach { (source, page) -> take(manga, source, ManualMatch(page, byTitle = true)) }
    return pages.map { it.first }.toSet()
  }

  /** One left out by hand is judged again by the read that follows. */
  private suspend fun take(manga: Int, source: String, match: ManualMatch) {
    store.keepManual(manga, source, match)
    if (store.state.value.judged(manga).excludes(source)) store.judge(manga) { it.unpin(source, clock()) }
    if (match(manga)?.sourceId == source)
      keep(manga, SourceMatch(source, match.page.copy(thumbnailUrl = null)).toJson())
    search.stop(source)
  }

  /** Takes back a page taken by its title, without searching: that would find it again. */
  private suspend fun forget(manga: Int, source: String) {
    val taken = manual(manga, source)?.takeIf { it.byTitle } ?: return
    declined += Triple(manga, source, taken.url)
    scanner.stop(manga, source)
    drop(manga, source)
    match(manga)?.takeIf { it.sourceId == source }?.let {
      keep(manga, it.copy(manga = null, pending = false).toJson())
    }
    source(source)?.let { record(manga, it, ProbeRead.NoMatch) }
  }

  /** Its chapters go too: kept, they would bring the page back. */
  private suspend fun drop(manga: Int, source: String) {
    store.keepManual(manga, source, null)
    files.drop(manga, source)
    search.reread(manga, source)
  }

  /** Answers the choice as it stands, unless a later one comes first. */
  private fun search(manga: Int, source: SourceItem, titles: Titles): Job {
    val search = ++searches
    known.update { it.copy(searching = it.searching + (manga to search)) }
    return scope.launch {
      // A source whose chapters are kept has the page it matched then.
      val found = attempt { reader.known(manga, source.id) ?: reader.find(source.id, titles) }
      fun counts() = known.value.searching[manga] == search
      if (!counts()) return@launch
      // First, so the notice says what went wrong as soon as it shows.
      if (found.getOrNull() == null) record(manga, source, found.exceptionOrNull()?.let(::failed) ?: ProbeRead.NoMatch)
      if (!counts()) return@launch
      val match = SourceMatch(source.id, auto = match(manga)?.auto == true)
      found
        .onSuccess { page -> keep(manga, match.copy(manga = page?.copy(thumbnailUrl = null), pending = false).toJson()) }
        .onFailure { keep(manga, match.toJson()) }
    }
  }

  /** The kept list, unless it is asked for [again] or the source is known to have more. */
  private fun load(page: Page, again: Boolean): Job {
    val (manga, source) = page
    val at = page.at ?: return nothing()
    val manual = manual(manga, source.id)
    known.update { it.copy(listed = if (it.listed.page == page) it.listed.copy(loading = true) else Listed(page)) }
    return scope.launch {
      store.loaded()
      val kept = files.chapters(manga, source.id)?.takeIf { it.manga.url == at.url }
      if (!again && kept != null) {
        val listed = listed(page, kept)
        if (reader.letsGo(manga, source.id, at.url, listed.rows)) return@launch lose(page)
        val probe = store.state.value.probes(manga)[source.id]
        val behind = probe?.matched == true && probe.latest > latestOf(listed.rows.map { it.number })
        list(page) { listed.copy(loading = behind) }
        if (!behind) return@launch
      }
      val read = reader.chapters(source.id, at)
      // Kept, they would bring back a page the user has just changed.
      val now = manual(manga, source.id)
      if (now != manual && now?.url != at.url) return@launch
      read
        .onSuccess { chapters ->
          val answer = StoredChapters(at.copy(thumbnailUrl = kept?.manga?.thumbnailUrl), chapters)
          val listed = listed(page, answer)
          if (reader.letsGo(manga, source.id, at.url, listed.rows)) return@launch lose(page)
          // Kept before it shows, so changing source and back never asks again.
          if (!store.state.value.judged(manga).excludes(source.id)) files.keep(manga, source.id, answer)
          // The offset may have changed during the write.
          val now = listed.copy(count = count(page, listed.listed))
          record(manga, source, ProbeRead.Chapters(now.rows, now.count))
          list(page) { now }
        }
        .onFailure { problem ->
          val showing = known.value.listed.run { this.page == page && rows.isNotEmpty() }
          if (again && showing) mutableProblems.tryEmit("Couldn't refresh chapters")
          record(manga, source, failed(problem))
          list(page) { it.copy(loading = false, problem = failed(problem).message) }
        }
    }
  }

  private suspend fun listed(page: Page, answer: StoredChapters): Listed {
    val rows = rows(answer)
    return Listed(page, rows, count(page, rows), loading = false)
  }

  /** It had only the prequel's chapters: the source has no match, and the manga no source. */
  private suspend fun lose(page: Page) {
    val (manga, source) = page
    record(manga, source, ProbeRead.NoMatch)
    search.reread(manga, source.id)
    if (match(manga)?.run { sourceId == source.id && this.manga?.url == page.at?.url } == true) keep(manga, null)
  }

  /** Unless another page took its place. */
  private fun list(page: Page, change: (Listed) -> Listed) =
    known.update { if (it.listed.page == page) it.copy(listed = change(it.listed)) else it }

  private suspend fun record(manga: Int, source: SourceItem, read: ProbeRead) =
    store.record(manga, source.id, toProbe(source, read, clock()))

  override suspend fun offset(source: String): OffsetForm? {
    val manga = known.value.manga?.id ?: return null
    val item = source(source) ?: return null
    val answer = files.chapters(manga, source)
    val numbers = answer?.let { rows(it) }.orEmpty().map { it.number }
    val kept = store.state.value
    val season = kept.season(manga).takeIf { answer != null }
    val auto = autoOffset(season, answer?.manga?.title.orEmpty(), numbers, clock())
    return OffsetForm(item, kept.offsets(manga)[source], auto, numbers)
  }

  override fun keepOffset(source: String, offset: Int?): Job {
    val manga = known.value.manga?.id ?: return nothing()
    return scope.launch { store.keepOffset(manga, source, offset) }
  }

  override suspend fun website(source: String, page: String?): String? {
    val manga = known.value.manga?.id ?: return null
    val chosen = match(manga)?.takeIf { it.sourceId == source }?.manga
    val at = page ?: (chosen ?: reader.known(manga, source))?.url
    val home = if (page == null) source(source)?.home else null
    val address = at?.let { reader.webUrl(source, it) }?.takeIf(::isWeb) ?: home
    if (address == null) mutableProblems.tryEmit("Couldn't open this manga's page")
    return address
  }
}

/** Those with the manga first, then the ones in doubt. */
private fun placeOf(probe: Probe?, suspicious: Boolean) = if (probe?.matched != true) 2 else if (suspicious) 1 else 0

/** One behind still has the manga, one without it may find it, and one that failed is the source's trouble. */
private val Reason.place
  get() =
    when (this) {
      Reason.Behind -> 0
      Reason.NoMatch -> 1
      Reason.Error -> 2
      Reason.Numbers, Reason.Other -> 3
    }
