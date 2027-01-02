package com.anipoex.shared.trackers

import com.anipoex.shared.community.Paged
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow

/** In place of a list: [retry] when asking again can help. */
data class SearchNote(val title: String, val text: String?, val retry: Boolean = false)

/** Looking for the series of [manga]. */
data class LinkSearch(
  val manga: Int,
  /** The one it has now. */
  val linked: String?,
  val text: String = "",
  val found: Paged<Series> = Paged(),
  internal val busy: Boolean = false,
) {
  val note: SearchNote?
    get() =
      when {
        text.isEmpty() -> SearchNote("Search $SITE", "Type a title to find its series.")
        found.items.isNotEmpty() || found.loading -> null
        busy -> SearchNote("$SITE is busy", "Try again in a minute.", retry = true)
        found.failed -> SearchNote("Couldn't search $SITE", null, retry = true)
        else -> SearchNote("Nothing on $SITE", "No series match “$text”.")
      }
}

/** One answer to [LinkQuestion]: keeps what this device has, or the site's. */
data class LinkOption(val label: String, val mine: Boolean)

/** The first option is the one further along. */
data class LinkQuestion(val title: String, val text: String, val options: List<LinkOption>)

/** A series picked for [manga], until it is linked. */
data class LinkChoice(
  val manga: Int,
  /** What goes on, or what went wrong when it [failed]. */
  val note: String? = null,
  val failed: Boolean = false,
  val question: LinkQuestion? = null,
)

/** A manga was linked to the series called [title]. */
data class Linked(val manga: Int, val title: String) {
  /** To tell the user. */
  val text = "Linked to “$title”"
}

/** The user's list on MangaUpdates, which gets each save of the manga linked to it. Call it from the main thread. */
interface Tracker {
  val state: StateFlow<TrackerState>

  /** Null while closed. */
  val search: StateFlow<LinkSearch?>

  val choice: StateFlow<LinkChoice?>

  val linked: Flow<Linked>

  /** The password goes to the site and isn't kept. */
  fun signIn(name: String, password: String)

  /** Its form closed: one still on its way keeps nothing. */
  fun stopSignIn()

  fun signOut()

  /** [title] is what it looks for first. */
  fun openSearch(manga: Int, title: String)

  fun find(text: String)

  fun more(tapped: Boolean = false)

  /** Of those found: [choice] has what to ask. */
  fun pick(series: Series)

  fun closeSearch()

  /** For one whose values there are others. */
  fun choose(manga: Int, title: String)

  fun keep(mine: Boolean)

  fun closeChoice()

  /** With [remove], the series leaves the user's list there. */
  fun unlink(manga: Int, remove: Boolean)

  fun sendNow(manga: Int)

  /** What to add to the question before taking any of [manga] off the lists; null when the site keeps them all. */
  fun removalNote(manga: Set<Int>): String?
}
