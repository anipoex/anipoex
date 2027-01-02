package com.anipoex.shared

import com.anipoex.shared.sources.Said
import com.anipoex.shared.sync.plural
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.merge
import kotlinx.coroutines.flow.shareIn
import kotlinx.coroutines.launch

/** No system says when it comes or goes without a permission or a library. */
private val BETWEEN_LOOKS = 15.seconds

/** One that comes and goes in less says nothing. */
private val SETTLED = 3.seconds

internal fun backOnline(waiting: Int) =
  if (waiting == 0) "Back online" else "Back online · Sending ${plural(waiting, "change")}"

/** Whether there is a connection, looked at only while someone needs it: the app on screen, or work that waits. */
class Connection
internal constructor(
  inFront: StateFlow<Boolean>,
  /** How many changes to the lists wait to be sent. */
  private val waiting: () -> Int,
  scope: CoroutineScope,
  private val look: suspend () -> Boolean = ::online,
) {
  /** Null until the first look. */
  private val last = MutableStateFlow<Boolean?>(null)
  private val looks =
    flow<Nothing> {
        while (true) {
          check()
          delay(BETWEEN_LOOKS)
        }
      }
      .shareIn(scope, SharingStarted.WhileSubscribed())

  /** [online] without looking. */
  internal val seen: StateFlow<Boolean?> = last

  /** While it is collected, the connection is looked at again and again. */
  internal val online: Flow<Boolean> = merge(last.filterNotNull(), looks)

  internal val back: Flow<Unit> = last.filterNotNull().drop(1).filter { it }.map {}

  private val mutableSaid = MutableSharedFlow<Said>(extraBufferCapacity = 1)

  /** With the button that opens what waits to be sent. */
  val said: Flow<Said> = mutableSaid

  /** As the user knows it. */
  private var known: Boolean? = null
  private var announced = false

  init {
    scope.launch { inFront.collectLatest { if (it) online.collectLatest(::tell) } }
  }

  internal suspend fun check(): Boolean = look().also { last.value = it }

  /** Someone else told the user that there is none. */
  internal fun announced() {
    announced = true
  }

  private suspend fun tell(online: Boolean) {
    if (known == null) known = online
    if (online == known) {
      announced = false
      return
    }
    // Before the wait, which is enough to send them all.
    val count = waiting()
    delay(SETTLED)
    known = online
    val quiet = !online && announced
    announced = false
    val text = if (online) backOnline(count) else "You're offline · Changes stay on this device"
    if (!quiet) mutableSaid.tryEmit(Said(text, "View"))
  }
}
