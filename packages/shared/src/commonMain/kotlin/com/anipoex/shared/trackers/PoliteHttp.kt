package com.anipoex.shared.trackers

import com.anipoex.shared.SOURCE_CODE
import com.anipoex.shared.sync.Http
import com.anipoex.shared.sync.HttpAnswer
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeSource
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import okio.IOException

private const val API = "https://api.mangaupdates.com/v1"

/** Its search allows about two a second. */
private val GAP = 600.milliseconds

/** It doesn't always say for how long to wait. */
private val LEAST = 5.seconds

/** Nobody looks at a spinner for longer. */
private val MOST = 1.minutes

/** They ask to wait; the site's 412 is its delay between two updates. */
private val WAIT = setOf(412, 429, 503)

/** Why MangaUpdates didn't do it, without anything that was sent. */
internal class SiteProblem(val kind: Kind, message: String, val status: Int = 0) : Exception(message) {
  enum class Kind {
    Offline,
    /** It asked to wait twice, or for too long. */
    Busy,
    /** The session is over, or the sign-in was wrong. */
    Auth,
    /** Its server broke. */
    Failing,
    Refused,
  }

  /** It can work later as it is. */
  val passes
    get() = kind == Kind.Offline || kind == Kind.Busy || kind == Kind.Failing
}

internal fun noAnswer() = SiteProblem(SiteProblem.Kind.Offline, "No connection to $SITE")

/**
 * Requests as the site's rules ask for: named, spaced, and held when it says so.
 * @see https://api.mangaupdates.com/
 */
internal class PoliteHttp(
  private val http: Http,
  version: String,
  private val time: TimeSource.WithComparableMarks = TimeSource.Monotonic,
) {
  private val agent = "anipoex/$version (+$SOURCE_CODE)"
  private val turn = Mutex()
  private var free = time.markNow()

  suspend fun send(method: String, path: String, token: String? = null, body: String? = null): HttpAnswer {
    val headers = buildMap {
      put("User-Agent", agent)
      put("Accept", "application/json")
      if (body != null) put("Content-Type", "application/json")
      if (token != null) put("Authorization", "Bearer $token")
    }
    // OkHttp refuses these without a body.
    val sent = body ?: "".takeIf { method == "POST" || method == "PUT" }
    var again = true
    while (true) {
      takeTurn()
      val answer =
        try {
          http.send(method, "$API$path", headers, sent)
        } catch (_: IOException) {
          throw noAnswer()
        }
      if (answer.status in WAIT) {
        val wait = maxOf(answer.headers["retry-after"]?.toLongOrNull()?.seconds ?: LEAST, LEAST)
        free = maxOf(free, time.markNow() + wait)
        if (!again || wait > MOST) throw SiteProblem(SiteProblem.Kind.Busy, "$SITE is busy")
        again = false
        continue
      }
      if (answer.status in 200..299) return answer
      val kind =
        when (answer.status) {
          401 -> SiteProblem.Kind.Auth
          in 500..599 -> SiteProblem.Kind.Failing
          else -> SiteProblem.Kind.Refused
        }
      throw SiteProblem(kind, "$SITE answered ${answer.status}", answer.status)
    }
  }

  private suspend fun takeTurn() =
    turn.withLock {
      // Another request can be told to wait meanwhile.
      while (free.hasNotPassedNow()) delay(-free.elapsedNow())
      free = time.markNow() + GAP
    }
}
