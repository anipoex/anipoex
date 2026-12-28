package com.anipoex.shared.extensions

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.cancel
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

private const val AHEAD = 5

/** A chapter being read; [close] it to stop fetching what nobody will see. */
class OpenChapter internal constructor(private val fetch: List<suspend () -> String>) {
  val size get() = fetch.size

  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
  private val lock = Mutex()

  // shortcut: a kept file is trusted to stay. The engine's cache drops the
  // oldest past 500: ask it again if chapters ever get longer than that.
  private val images = mutableMapOf<Int, Deferred<String>>()

  /** The page's file, fetching the next ones too. A failed page is tried again. */
  @Throws(Exception::class)
  suspend fun image(index: Int): String = lock.withLock {
    (index..minOf(index + AHEAD, fetch.lastIndex)).map { page ->
      images[page]?.takeUnless { it.isCancelled } ?: scope.async { fetch[page]() }.also { images[page] = it }
    }.first()
  }.await()

  fun close() = scope.cancel()
}
