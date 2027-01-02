package com.anipoex.shared.trackers

import com.anipoex.shared.library.AniListLibrary
import kotlin.time.Duration
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** The site's own wait between two updates, so a run of saves is one. */
private val PAUSE = 5.seconds
private val RETRY = 1.minutes

/** What only the user can settle, so it is told apart from a refusal. */
internal const val DIFFERS = "Already on your $SITE list with other values"

/** Takes to the site what AniList already has. */
internal class Sender(
  private val site: MangaUpdates,
  private val account: SiteAccount,
  private val links: TrackerLinks,
  private val sends: Sends,
  private val library: AniListLibrary,
  private val scope: CoroutineScope,
) {
  private val mutableSending = MutableStateFlow(emptySet<Int>())

  /** On their way, or just asked for. */
  val sending: StateFlow<Set<Int>> = mutableSending

  private var run: Job? = null
  private var again = false
  private var wake: Job? = null
  /** What waits for the library: a manga, or null for all. */
  private val held = mutableMapOf<Int?, Job>()

  init {
    scope.launch {
      combine(sends.waiting, account.state) { waiting, account -> waiting.isNotEmpty() && account.token != null }
        .collect { if (it) after(PAUSE) }
    }
  }

  /** Sends all that waits, one at a time. Asked for while it does, it goes over them once more. */
  fun now(): Job {
    again = true
    return run?.takeIf { it.isActive }
      ?: scope
        .launch {
          while (again) {
            again = false
            sendAll()
          }
        }
        .also { run = it }
  }

  /** One the site refused. */
  fun retry(manga: Int): Job {
    sends.retry(manga)
    return now()
  }

  /** What changed elsewhere too. Never a lower chapter: this device's may be old. */
  fun now(manga: Int): Job {
    mutableSending.update { it + manga }
    // No score here says nothing of the one there.
    library.tracking(manga)?.let { sends.queue(manga, score = it.score > 0) }
    return retry(manga).also { job -> job.invokeOnCompletion { mutableSending.update { it - manga } } }
  }

  private fun after(wait: Duration) {
    wake?.cancel()
    wake = scope.launch {
      delay(wait)
      now()
    }
  }

  private suspend fun sendAll() {
    for (manga in sends.waiting.value.keys) {
      val (user, token) = account.state.value
      if (user == null || token == null) return
      // The lists of someone else, or not known yet.
      if (library.owner != user.viewer) return hold(null) { library.owner == account.state.value.user?.viewer }
      val send = sends.waiting.value[manga]?.takeIf { it.error == null } ?: continue
      mutableSending.update { it + manga }
      try {
        if (send.remove) remove(manga, send, token) else save(manga, send, token)
      } catch (problem: SiteProblem) {
        if (problem.kind == SiteProblem.Kind.Auth) return account.expire(token)
        if (problem.passes) return after(RETRY)
        sends.fail(manga, send, problem.message.orEmpty())
      } finally {
        mutableSending.update { it - manga }
      }
    }
  }

  private suspend fun remove(manga: Int, send: Send, token: String) {
    // Added back on another device, which queues nothing here.
    if (links[manga] == send.series && library.tracking(manga) != null)
      return if (library.settled(manga)) sends.drop(manga, send) else holdFor(manga)
    val theirs = site.read(token, send.series)
    // Added back during the read, it is a save now.
    if (account.state.value.token != token || sends.waiting.value[manga]?.remove != true) return
    if (theirs != null) site.remove(token, send.series)
    sends.done(manga, send)
  }

  private suspend fun save(manga: Int, send: Send, token: String) {
    val series = links[manga] ?: return sends.drop(manga, send)
    fun dropped() = account.state.value.token != token || manga !in sends.waiting.value || links[manga] != series
    if (!library.settled(manga)) return holdFor(manga)
    val theirs = site.read(token, series)
    if (dropped()) return
    // What it shows then is a change AniList doesn't have yet.
    if (!library.settled(manga)) return holdFor(manga)
    val mine = library.tracking(manga)
    val status = mine?.status ?: return sends.drop(manga, send)
    if (send.added && theirs != null && (theirs.status != status.onSite || theirs.chapter != mine.progress))
      return sends.fail(manga, send, DIFFERS)
    val scale = library.state.value.scale
    if (send.score && scale == null) return hold(manga) { library.state.value.scale != null }
    val rating = if (send.score) scale?.toTen(mine.score) else null
    if (send.added) sends.settle(manga)
    val chapter = if (send.lower) mine.progress else maxOf(mine.progress, theirs?.chapter ?: 0)
    site.save(token, series, status, chapter, theirs)
    if (rating != null && !dropped())
      try {
        site.rate(token, series, rating)
      } catch (problem: SiteProblem) {
        // The token just worked: this is about the score.
        if (problem.kind != SiteProblem.Kind.Auth) throw problem
        return sends.fail(manga, send, "$SITE refused the score")
      }
    if (!dropped()) sends.done(manga, send)
  }

  private fun holdFor(manga: Int) = hold(manga) { library.settled(manga) }

  private fun hold(manga: Int?, until: () -> Boolean) {
    if (held[manga]?.isActive == true) return
    held[manga] = scope.launch {
      library.state.first { until() }
      after(PAUSE)
    }
  }
}
