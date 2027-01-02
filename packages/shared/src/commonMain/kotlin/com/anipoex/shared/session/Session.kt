package com.anipoex.shared.session

import com.anipoex.shared.Env
import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.ChangeRefused
import com.anipoex.shared.anilist.TokenRefused
import com.apollographql.apollo.exception.ApolloException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

/** The system's secure storage. */
interface TokenStore {
  fun read(): String?

  /** Null deletes it. False when the system refused. */
  fun write(token: String?): Boolean
}

data class Viewer(val id: Int, val name: String, val avatarUrl: String?)

sealed interface SessionState {
  data class SignedOut(val problem: String? = null) : SessionState

  /** Without a viewer until AniList answers. */
  data class SignedIn(val viewer: Viewer? = null) : SessionState
}

/** Call it from the main thread. The platform opens [signInUrl] and hands back the [answer]. */
class Session
internal constructor(
  private val store: TokenStore,
  clientId: String,
  private val aniList: AniList,
  private val scope: CoroutineScope,
) {
  val signInUrl = "${Env.ANILIST_AUTHORIZE_URL}?client_id=$clientId&response_type=token"

  internal var token = store.read()
    private set

  internal val viewer
    get() = (state.value as? SessionState.SignedIn)?.viewer

  /** The user signed out, and not AniList. */
  internal val left = MutableSharedFlow<Unit>(extraBufferCapacity = 1)

  private var load: Job? = null
  private var forgetting: Job? = null

  private val mutableState =
    MutableStateFlow(if (token == null) SessionState.SignedOut() else SessionState.SignedIn())
  val state: StateFlow<SessionState> = mutableState

  /** Where the sign-in page ended, or null when the user closed it. */
  fun answer(redirect: String?) {
    settle(redirect)
  }

  internal fun settle(redirect: String?): Job {
    when (val answer = redirect?.let(::parseRedirect) ?: Redirect.Denied) {
      Redirect.Denied -> fail(null)
      Redirect.Invalid -> fail("AniList didn't send a sign-in. Try again.")
      is Redirect.Token ->
        if (store.write(answer.value)) {
          token = answer.value
          forget()
          mutableState.value = SessionState.SignedIn()
        } else {
          fail("This device couldn't save the sign-in.")
        }
    }
    return refresh()
  }

  /** A sign-in that went nowhere; one that already worked stays. */
  fun fail(problem: String?) {
    if (token == null) mutableState.value = SessionState.SignedOut(problem)
  }

  /** The last known viewer first, so the app opens offline. */
  internal fun refresh(): Job = load?.takeIf { it.isActive } ?: scope.launch { fetch() }.also { load = it }

  private suspend fun fetch() {
    val asked = token ?: return
    forgetting?.join()
    fun show(viewer: Viewer) {
      if (token == asked) mutableState.value = SessionState.SignedIn(viewer)
    }
    if (viewer == null) aniList.knownViewer()?.let(::show)
    try {
      show(aniList.viewer(asked))
    } catch (_: TokenRefused) {
      refused(asked)
    } catch (_: ApolloException) {
      // No network is no reason to sign out: the next refresh tries again.
    }
  }

  /** Null without a session, which a refused token ends. */
  internal suspend fun <T> ask(question: suspend (token: String) -> T): T? {
    val asked = token ?: return null
    return try {
      question(asked)
    } catch (_: TokenRefused) {
      refused(asked)
      null
    }
  }

  /** Null too when AniList didn't take it or didn't answer. */
  internal suspend fun <T> tried(change: suspend (token: String) -> T): T? =
    try {
      ask(change)
    } catch (_: ApolloException) {
      null
    } catch (_: ChangeRefused) {
      null
    }

  internal fun refused(asked: String) {
    if (token == asked) signOut("AniList ended this session. Sign in again.")
  }

  /** Nothing of one account may reach the next. */
  private fun forget() {
    load?.cancel()
    forgetting = scope.launch { aniList.forget() }
  }

  fun signOut() {
    signOut(null)
    left.tryEmit(Unit)
  }

  private fun signOut(problem: String?) {
    token = null
    forget()
    val deleted = store.write(null)
    mutableState.value =
      SessionState.SignedOut(
        if (deleted) problem else "This device couldn't delete the saved sign-in."
      )
  }
}
