package com.anipoex.shared.trackers

import com.anipoex.shared.library.AniListLibrary
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.TrackingForm
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

/** What one side has; the rating is the site's, 0 for none. */
private data class Side(val status: ListStatus, val chapter: Int, val rating: Double) {
  override fun toString() =
    listOfNotNull(status.label, "ch. $chapter", "★ ${"$rating".removeSuffix(".0")}".takeIf { rating > 0 })
      .joinToString()
}

private class Pick(val manga: Int, val series: String, val title: String, val mine: Side?, val theirs: Side?) {
  // A side with no score has nothing to lose.
  val differ =
    mine != null && theirs != null &&
      (mine.copy(rating = 0.0) != theirs.copy(rating = 0.0) ||
        mine.rating > 0 && theirs.rating > 0 && mine.rating != theirs.rating)

  fun question(): LinkQuestion {
    val title = "Link to “$title”?"
    if (!differ)
      return LinkQuestion(
        title, "Your saves of this manga go to your $SITE list too.", listOf(LinkOption("Link", mine = true)),
      )
    val options =
      listOf(LinkOption("Keep this one's ($mine)", mine = true), LinkOption("Keep $SITE' ($theirs)", mine = false))
    return LinkQuestion(
      title,
      "It's already on your $SITE list with other values. Keep which?",
      if (theirs!!.chapter > mine!!.chapter) options.reversed() else options,
    )
  }
}

/** Why it can't be linked now, in words for the user. */
private class LinkProblem(message: String) : Exception(message)

private fun signInAgain() = LinkProblem("Sign in to $SITE again")

/** Links a manga to a series once both sides say the same, or the user picked one. */
internal class Linker(
  private val site: MangaUpdates,
  private val account: SiteAccount,
  private val links: TrackerLinks,
  private val sends: Sends,
  private val sender: Sender,
  private val library: AniListLibrary,
  private val scope: CoroutineScope,
) {
  val choice = MutableStateFlow<LinkChoice?>(null)

  val linked = MutableSharedFlow<Linked>(extraBufferCapacity = 1)

  private var pick: Pick? = null
  private var reading: Job? = null
  private var linking: Job? = null

  fun choose(manga: Int, series: String, title: String) {
    if (linking?.isActive == true) {
      if (choice.value == null)
        choice.value = LinkChoice(manga, "Still making the last link. Try again in a moment", failed = true)
      return
    }
    close()
    reading = run(manga, "Reading your $SITE list…", "Couldn't read your $SITE list") {
      val picked = read(manga, series, title)
      pick = picked
      choice.value = LinkChoice(manga, question = picked.question())
    }
  }

  fun keep(mine: Boolean) {
    val picked = pick ?: return
    pick = null
    linking = run(picked.manga, "Linking…", "Couldn't link it") {
      link(picked, mine)
      choice.value = null
      linked.tryEmit(Linked(picked.manga, picked.title))
    }
  }

  /** A link already being made goes on: AniList may have its values by now. */
  fun close() {
    reading?.cancel()
    pick = null
    choice.value = null
  }

  private fun run(manga: Int, note: String, failure: String, work: suspend () -> Unit): Job {
    choice.value = LinkChoice(manga, note)
    return scope.launch {
      try {
        work()
      } catch (problem: LinkProblem) {
        choice.value = LinkChoice(manga, problem.message, failed = true)
      } catch (_: SiteProblem) {
        choice.value = LinkChoice(manga, failure, failed = true)
      }
    }
  }

  private suspend fun read(manga: Int, series: String, title: String): Pick {
    checkLanded(manga)
    val token = account.state.value.token ?: throw signInAgain()
    sendRemovals(manga, series)
    try {
      val mine = library.tracking(manga)?.side()
      val listed = site.read(token, series) ?: return Pick(manga, series, title, mine, null)
      // Kept as Reading there, a Rereading stays as it is.
      val status = mine?.status?.takeIf { it.onSite == listed.status } ?: listed.status
      return Pick(manga, series, title, mine, Side(status, listed.chapter, site.rating(token, series)))
    } catch (problem: SiteProblem) {
      if (problem.kind != SiteProblem.Kind.Auth) throw problem
      account.expire(token)
      throw signInAgain()
    }
  }

  private fun TrackingForm.side() = status?.let { Side(it, progress, library.state.value.scale?.toTen(score) ?: 0.0) }

  /** One still to go would undo the choice. */
  private suspend fun checkLanded(manga: Int) {
    library.state.first { library.settled(manga) || it.waiting.any { change -> change.manga == manga } }
    if (!library.settled(manga)) throw LinkProblem("Your last change hasn't reached AniList yet")
  }

  /** One still waiting would be lost to the link, or undo it later. */
  private suspend fun sendRemovals(manga: Int, series: String) {
    fun waiting() = sends.removalsOf(series) + setOf(manga).filter { sends.waiting.value[it]?.remove == true }
    if (waiting().isEmpty()) return
    waiting().forEach(sends::retry)
    sender.now().join()
    if (waiting().isEmpty()) return
    throw if (account.state.value.token == null) signInAgain()
    else LinkProblem("The last removal hasn't reached $SITE yet")
  }

  private suspend fun link(pick: Pick, mine: Boolean) {
    checkLanded(pick.manga)
    // Before the link, so a save that fails leaves nothing linked.
    if (!mine && pick.theirs != null) take(pick.manga, pick.theirs)
    links.link(pick.manga, pick.series)
    // What waited was for the series it was linked to before.
    sends.forget(pick.manga)
    if (mine && pick.mine != null) sends.queue(pick.manga, lower = true, score = pick.mine.rating > 0)
  }

  private suspend fun take(manga: Int, theirs: Side) {
    val scale = library.state.value.scale ?: throw LinkProblem("Couldn't link it")
    val before = library.tracking(manga) ?: TrackingForm()
    val score = if (theirs.rating > 0) scale.ofTen(theirs.rating) else before.score
    val after = before.copy(status = theirs.status, progress = theirs.chapter, score = score)
    library.save(manga, before, after)?.join()
    if (library.settled(manga) && library.tracking(manga)?.side() == after.side()) return
    // What the user did meanwhile isn't this one's to undo.
    if (library.tracking(manga) == after) library.discard(manga)
    throw LinkProblem("Couldn't link it")
  }
}
