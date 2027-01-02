package com.anipoex.ui.trackers

import com.anipoex.shared.community.Confirm
import com.anipoex.shared.library.Waiting
import com.anipoex.shared.trackers.LinkChoice
import com.anipoex.shared.trackers.LinkSearch
import com.anipoex.shared.trackers.Linked
import com.anipoex.shared.trackers.Series
import com.anipoex.shared.trackers.Tracker
import com.anipoex.shared.trackers.TrackerKind
import com.anipoex.shared.trackers.TrackerLogos
import com.anipoex.shared.trackers.TrackerRow
import com.anipoex.shared.trackers.TrackerState
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow

internal data class FakeSite(
  override val name: String? = "Reader",
  override val expired: Boolean = false,
  override val signingIn: Boolean = false,
  override val problem: String? = null,
  val row: TrackerRow? = null,
  val logos: TrackerLogos = TrackerLogos(TrackerKind.Linked, null, "Tracked on AniList"),
  val ask: Confirm? = null,
) : TrackerState {
  override fun leaving() = ask

  override fun row(manga: Int, listed: Boolean) = row

  override fun logos(manga: Int, unsent: List<Waiting>) = logos
}

/** Notes what it was asked for. */
internal class FakeTracker(start: FakeSite = FakeSite(name = null)) : Tracker {
  override val state = MutableStateFlow(start)
  override val search = MutableStateFlow<LinkSearch?>(null)
  override val choice = MutableStateFlow<LinkChoice?>(null)
  override val linked = MutableSharedFlow<Linked>(extraBufferCapacity = 1)
  val asked = mutableListOf<String>()
  var note: String? = null

  override fun signIn(name: String, password: String) {
    asked += "sign in $name $password"
  }

  override fun stopSignIn() {
    asked += "stop"
  }

  override fun signOut() {
    asked += "sign out"
  }

  override fun openSearch(manga: Int, title: String) {
    asked += "search $manga $title"
    search.value = LinkSearch(manga, null, title)
  }

  override fun find(text: String) {
    asked += "find $text"
  }

  override fun more(tapped: Boolean) {
    asked += "more"
  }

  override fun pick(series: Series) {
    asked += "pick ${series.id}"
  }

  override fun closeSearch() {
    search.value = null
  }

  override fun choose(manga: Int, title: String) {
    asked += "choose $manga $title"
  }

  override fun keep(mine: Boolean) {
    asked += "keep $mine"
    choice.value = null
  }

  override fun closeChoice() {
    choice.value = null
  }

  override fun unlink(manga: Int, remove: Boolean) {
    asked += "unlink $manga $remove"
  }

  override fun sendNow(manga: Int) {
    asked += "send $manga"
  }

  override fun removalNote(manga: Set<Int>) = note
}
