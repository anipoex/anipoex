package com.anipoex.shared.home

import com.anipoex.shared.Saved
import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.session.Session
import kotlin.time.Duration
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Instant
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.Json

private const val LOG = "reading-stats"
private val FRESH = 10.minutes

/** The reads Home's card and Stats share, on this device only. */
internal class Readings(
  private val aniList: AniList,
  private val session: Session,
  private val saved: Saved,
  private val now: () -> Instant,
) {
  private val mutableState = MutableStateFlow(read())

  /** The last account's asked for, which may not be the viewer's. */
  val state: StateFlow<ReadingLog?> = mutableState

  /** Home and Stats asking together share the answer. */
  private val turn = Mutex()

  fun of(viewer: Int?): ReadingLog? = state.value?.takeIf { it.user == viewer }

  /** As AniList fails, it throws. Asked again soon, only the [days] still missing are. */
  suspend fun refresh(token: String, days: Int): ReadingLog =
    turn.withLock {
      val viewer = checkNotNull(session.viewer).id
      val now = now()
      val known = of(viewer)
      // Below zero the clock was set back.
      val fresh = known != null && now - Instant.fromEpochSeconds(known.at) in Duration.ZERO..<FRESH
      if (known != null && fresh && known.reaches(days, now.epochSeconds)) return known
      val log =
        known.refreshed(viewer, now.epochSeconds, days, fresh) { since, until ->
          aniList.logged(token, viewer, since, until)
        }
      saved.write(LOG, Json.encodeToString(log))
      mutableState.value = log
      log
    }

  private fun read(): ReadingLog? =
    try {
      saved.read(LOG)?.let { Json.decodeFromString<ReadingLog>(it) }
    } catch (_: IllegalArgumentException) {
      null
    }
}
