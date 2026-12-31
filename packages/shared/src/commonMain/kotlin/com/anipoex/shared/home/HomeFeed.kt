package com.anipoex.shared.home

import com.anipoex.shared.Saved
import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.wait
import com.anipoex.shared.community.limited
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.library.Publication
import com.anipoex.shared.parsed
import com.anipoex.shared.search.Country
import com.anipoex.shared.search.SearchFormat
import com.anipoex.shared.search.SearchParams
import com.anipoex.shared.search.SearchSort
import com.anipoex.shared.session.Session
import com.anipoex.shared.tracking.today
import com.apollographql.apollo.exception.ApolloException
import kotlin.time.Duration
import kotlin.time.Duration.Companion.hours
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.joinAll
import kotlinx.coroutines.launch
import kotlinx.coroutines.plus
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.longOrNull

/** What AniList gave for a section. */
internal sealed interface Answer {
  class Found(val items: List<MangaItem>, val params: SearchParams) : Answer

  class Names(val names: List<String>) : Answer

  class Done(val items: List<Activity>) : Answer

  class Log(val log: ReadingLog) : Answer
}

internal data class Feed(
  val answers: Map<SectionId, Answer> = emptyMap(),
  /** Those whose last question went unanswered. */
  val failed: Set<SectionId> = emptySet(),
  val retrying: Boolean = false,
)

/** How long the answer of each section AniList is asked for stays good. */
internal val FEED: Map<SectionId, Duration> =
  mapOf(
    SectionId.Trending to 12.hours,
    SectionId.Genres to 12.hours,
    SectionId.Releasing to 12.hours,
    SectionId.New to 12.hours,
    SectionId.Top to 12.hours,
    SectionId.Manhwa to 12.hours,
    // Only while there is nothing to suggest.
    SectionId.Because to 12.hours,
    SectionId.Reading to 10.minutes,
    SectionId.Following to 10.minutes,
    SectionId.Global to 10.minutes,
  )

private fun SectionId.params(): SearchParams? =
  when (this) {
    SectionId.Trending -> SearchParams(sort = SearchSort.Trending)
    SectionId.Releasing -> SearchParams(status = Publication.Releasing, sort = SearchSort.Popularity)
    SectionId.New -> SearchParams(year = today().year, sort = SearchSort.Popularity)
    SectionId.Top -> SearchParams(sort = SearchSort.Score)
    SectionId.Because -> SearchParams(format = SearchFormat.Manga, year = today().year, sort = SearchSort.Score)
    SectionId.Manhwa -> SearchParams(country = Country.Korea, sort = SearchSort.Popularity)
    else -> null
  }

// The Expo app's: when each last came, on this device only.
private const val FETCHED = "home-fetched"
private const val LOG = "reading-stats"

/** Fills a cold Home soon, without a burst of all of them. */
private const val AT_ONCE = 3
private val RETRY = 1.minutes

/** The sections AniList is asked for, each alone and only once its answer is old. */
internal class HomeFeed(
  private val aniList: AniList,
  private val session: Session,
  /** Those shown that AniList is asked for, in their order. */
  private val wanted: StateFlow<List<SectionId>>,
  private val saved: Saved,
  private val scope: CoroutineScope,
  private val onListed: (List<Int>) -> Unit,
  private val now: () -> Instant,
) {
  private val mutableState = MutableStateFlow(Feed())
  val state: StateFlow<Feed> = mutableState

  /** Nothing is asked for until Home first shows. */
  private var shown = false
  private var account = child()
  private var token: String? = session.token

  private var asking = MutableStateFlow(emptySet<SectionId>())
  private val failedAt = mutableMapOf<SectionId, Instant>()
  private var gate = Semaphore(AT_ONCE)

  /** While AniList's own wait lasts, nothing goes out. */
  private var hold: Job? = null

  init {
    scope.launch { session.state.collect { if (session.token != token) reopen() } }
    scope.launch { wanted.collect { check() } }
  }

  private fun child() = scope + SupervisorJob(scope.coroutineContext[Job])

  private fun reopen() {
    token = session.token
    account.cancel()
    account = child()
    asking = MutableStateFlow(emptySet())
    failedAt.clear()
    hold = null
    gate = Semaphore(AT_ONCE)
    mutableState.value = Feed()
    check()
  }

  fun opened() {
    shown = true
    check()
  }

  fun retry() {
    failedAt.clear()
    mutableState.update { it.copy(retrying = true) }
    val asked = check()
    account.launch {
      asked?.join()
      // Some may have been asked for just before.
      asking.first { it.isEmpty() }
      mutableState.update { it.copy(retrying = false) }
    }
  }

  private fun check(): Job? {
    if (!shown || token == null) return null
    val sections = wanted.value
    return account.launch {
      for (id in sections) if (id !in state.value.answers) known(id)?.let { put(id, it) }
      if (hold?.isActive != true) sections.filter(::stale).map { id -> launch { ask(id) } }.joinAll()
    }
  }

  private fun put(id: SectionId, answer: Answer) =
    mutableState.update { it.copy(it.answers + (id to answer), it.failed - id) }

  private fun stale(id: SectionId): Boolean {
    if (id in asking.value || failedAt[id]?.let { now() - it in Duration.ZERO..<RETRY } == true) return false
    val at = fetched()[id.key]?.let { (it as? JsonPrimitive)?.longOrNull } ?: return true
    // Below zero the clock was set back.
    val age = now() - Instant.fromEpochMilliseconds(at)
    return id !in state.value.answers || age !in Duration.ZERO..FEED.getValue(id)
  }

  private fun fetched() = saved.read(FETCHED).parsed()

  private suspend fun ask(id: SectionId) {
    // This account's: another one starts with its own.
    val asking = asking
    if (id in asking.value) return
    asking.update { it + id }
    try {
      gate.withPermit {
        // Another one's refusal stops those still in line: they go when the wait ends.
        if (hold?.isActive == true) return
        val answer = session.ask { fetch(id, it) } ?: return
        put(id, answer)
        failedAt -= id
        val at = JsonPrimitive(now().toEpochMilliseconds())
        saved.write(FETCHED, JsonObject(fetched() + (id.key to at)).toString())
      }
    } catch (error: ApolloException) {
      if (error.limited) hold(error.wait())
      else {
        failedAt[id] = now()
        mutableState.update { it.copy(failed = it.failed + id) }
      }
    } finally {
      asking.update { it - id }
    }
  }

  private fun hold(wait: Duration) {
    hold?.cancel()
    hold =
      account.launch {
        delay(wait)
        hold = null
        check()
      }
  }

  private suspend fun fetch(id: SectionId, token: String): Answer =
    when (id) {
      SectionId.Genres -> Answer.Names(aniList.genres(token))
      SectionId.Reading -> {
        val viewer = checkNotNull(session.viewer).id
        val log =
          log().refreshed(viewer, now().epochSeconds) { since, until -> aniList.logged(token, viewer, since, until) }
        saved.write(LOG, Json.encodeToString(log))
        Answer.Log(log)
      }
      SectionId.Following,
      SectionId.Global -> Answer.Done(aniList.activity(token, following = id == SectionId.Following))
      else -> {
        val params = checkNotNull(id.params())
        val found = aniList.search(token, params, page = 1).items
        onListed(found.filter { it.listed }.map { it.id })
        Answer.Found(found, params)
      }
    }

  private fun log(): ReadingLog? =
    try {
      saved.read(LOG)?.let { Json.decodeFromString<ReadingLog>(it) }
    } catch (_: IllegalArgumentException) {
      null
    }

  private suspend fun known(id: SectionId): Answer? =
    when (id) {
      SectionId.Genres -> aniList.knownGenres()?.let(Answer::Names)
      SectionId.Reading -> log()?.takeIf { it.user == session.viewer?.id }?.let(Answer::Log)
      SectionId.Following,
      SectionId.Global -> aniList.knownActivity(following = id == SectionId.Following)?.let(Answer::Done)
      else -> id.params()?.let { params -> aniList.knownSearch(params)?.let { Answer.Found(it.items, params) } }
    }
}
