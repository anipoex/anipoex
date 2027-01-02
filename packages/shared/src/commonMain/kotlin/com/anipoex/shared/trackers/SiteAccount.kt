package com.anipoex.shared.trackers

import com.anipoex.shared.Saved
import com.anipoex.shared.session.TokenStore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

private const val KEY = "mangaupdates-user"

/** [viewer] is whose AniList it goes with: nobody else's saves may go to this list. */
@Serializable internal data class SiteUser(val name: String, val viewer: Int)

/** The sign-in on this device. */
internal class SiteAccount(private val store: TokenStore, private val saved: Saved) {
  /** With no [token], the site ended the session of [user]. */
  data class State(val user: SiteUser? = null, val token: String? = null)

  private val mutableState = MutableStateFlow(stored())
  val state: StateFlow<State> = mutableState

  /** False when the device can't keep it. */
  fun enter(user: SiteUser, token: String): Boolean {
    if (!store.write(token)) return false
    keep(State(user, token))
    return true
  }

  /** The site refused [token]; who it was of stays, to sign in again. */
  fun expire(token: String) {
    if (state.value.token != token) return
    store.write(null)
    keep(State(state.value.user))
  }

  fun leave() {
    store.write(null)
    keep(State())
  }

  private fun keep(state: State) {
    saved.write(KEY, Json.encodeToString(state.user))
    mutableState.value = state
  }

  private fun stored(): State {
    val user =
      try {
        saved.read(KEY)?.let { Json.decodeFromString<SiteUser?>(it) }
      } catch (_: IllegalArgumentException) {
        null
      }
    // On Apple's systems the token outlives the app.
    return if (user == null) State() else State(user, store.read())
  }
}
