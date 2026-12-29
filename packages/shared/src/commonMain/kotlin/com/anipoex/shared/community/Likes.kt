package com.anipoex.shared.community

import kotlin.time.Duration.Companion.milliseconds
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

internal data class Like(val liked: Boolean, val count: Int) {
  fun turned(on: Boolean) = Like(on, count + if (on == liked) 0 else if (on) 1 else -1)
}

/**
 * Shows each tap at once and sends it when they pause: AniList's like only
 * flips, so an even number of them sends nothing.
 */
internal class Likes(
  private val scope: CoroutineScope,
  /** Flips it on AniList and gives what it says now; null when it failed. */
  private val send: suspend (comment: Int) -> Like?,
  private val show: (comment: Int, Like) -> Unit,
  private val failed: () -> Unit,
  private val pause: suspend () -> Unit = { delay(800.milliseconds) },
) {
  private class Held(var server: Like) {
    var want = server.liked
    var taps = 0
    var job: Job? = null
  }

  private val held = mutableMapOf<Int, Held>()

  /** [current] is what it shows now. */
  fun tap(comment: Int, current: Like) {
    val like = held.getOrPut(comment) { Held(current) }
    like.want = !like.want
    like.taps++
    show(comment, like.server.turned(like.want))
    if (like.job == null) like.job = scope.launch { settle(comment, like) }
  }

  private suspend fun settle(comment: Int, like: Held) {
    do {
      val taps = like.taps
      pause()
      if (like.taps != taps) continue
      if (like.want == like.server.liked) break
      val said = send(comment)
      if (said == null) {
        show(comment, like.server)
        failed()
        break
      }
      like.server = said
      show(comment, said.turned(like.want))
    } while (like.want != like.server.liked || like.taps != taps)
    held -= comment
  }
}
