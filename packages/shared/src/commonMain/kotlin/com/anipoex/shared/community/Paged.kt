package com.anipoex.shared.community

import com.anipoex.shared.session.Session
import com.apollographql.apollo.exception.ApolloException
import com.apollographql.apollo.exception.ApolloHttpException
import kotlin.time.Clock
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/** A list as far as it was read. */
data class Paged<out T>(
  val items: List<T> = emptyList(),
  val loading: Boolean = false,
  /** The last page asked didn't come: `more` asks for it again. */
  val failed: Boolean = false,
  /** Read too fast: the next page waits for a tap. */
  val paused: Boolean = false,
  val ended: Boolean = false,
)

internal class Page<out T>(val items: List<T>, val next: Boolean)

private const val BUDGET = 5

/** A fling through hundreds of rows would spend the 30 requests a minute that AniList gives the whole app. */
internal class Pace(private val now: () -> Instant = Clock.System::now) {
  private var recent = emptyList<Instant>()

  /** Whether a page may load now: a tap always may. */
  fun take(tapped: Boolean): Boolean {
    recent = recent.filter { now() - it < 1.minutes }
    val go = tapped || recent.size < BUDGET
    if (go) recent = recent + now()
    return go
  }
}

/** Asks for the pages of one list, one at a time. [show] has every change. */
internal class Pager<T>(
  private val session: Session,
  private val scope: CoroutineScope,
  private val pace: Pace,
  first: Paged<T> = Paged(),
  next: Int = 1,
  private val id: (T) -> Int,
  private val show: (Paged<T>) -> Unit,
  private val ask: suspend (token: String, page: Int) -> Page<T>,
) {
  private var load: Job? = null

  /** The page to ask for next. */
  var next = next
    private set

  var list = first
    private set(value) {
      field = value
      show(value)
    }

  /** The end of the list came into view, or the user [tapped] its button. */
  fun more(tapped: Boolean = false): Job? {
    if (list.loading || list.ended || !tapped && (list.failed || list.paused)) return null
    if (!pace.take(tapped)) {
      list = list.copy(paused = true)
      return null
    }
    list = list.copy(loading = true, failed = false, paused = false)
    return scope.launch { load() }.also { load = it }
  }

  private suspend fun load() {
    try {
      val page = session.ask { ask(it, next) } ?: return stop(failed = true)
      next++
      list = list.copy((list.items + page.items).distinctBy(id), loading = false, ended = !page.next)
    } catch (error: ApolloException) {
      stop(failed = !error.limited, paused = error.limited)
    }
  }

  private fun stop(failed: Boolean = false, paused: Boolean = false) {
    list = list.copy(loading = false, failed = failed, paused = paused)
  }

  /** What the user did, or what changed on AniList, outside of a new page. */
  fun edit(change: (Paged<T>) -> Paged<T>) {
    list = change(list)
  }

  /** A page on its way never arrives. */
  fun cancel() {
    if (load?.isActive != true) return
    load?.cancel()
    stop()
  }
}

/** AniList asked to slow down. */
internal val ApolloException.limited
  get() = (this as? ApolloHttpException)?.statusCode == 429
