package com.anipoex.shared.community

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runTest

@OptIn(ExperimentalCoroutinesApi::class)
class LikesTest {
  private val sent = mutableListOf<Int>()
  private val shown = mutableMapOf<Int, Like>()
  private var failures = 0
  private var answer: suspend () -> Like? = { Like(true, 4) }

  private fun TestScope.likes() =
    Likes(backgroundScope, { sent += it; answer() }, { comment, like -> shown[comment] = like }, { failures++ })

  @Test
  fun aTapShowsAtOnceAndGoesOutLater() = runTest {
    likes().tap(1, Like(false, 3))
    assertEquals(Like(true, 4), shown[1])
    assertEquals(emptyList(), sent)
    advanceTimeBy(1.seconds)
    assertEquals(listOf(1), sent)
  }

  @Test
  fun likingTwiceSendsNothing() = runTest {
    val likes = likes()
    likes.tap(1, Like(false, 3))
    likes.tap(1, shown.getValue(1))
    assertEquals(Like(false, 3), shown[1])
    advanceTimeBy(5.seconds)
    assertEquals(emptyList(), sent)
  }

  @Test
  fun aRefusedLikeGoesBack() = runTest {
    answer = { null }
    likes().tap(1, Like(true, 9))
    assertEquals(Like(false, 8), shown[1])
    advanceTimeBy(1.seconds)
    assertEquals(Like(true, 9) to 1, shown[1] to failures)
  }

  @Test
  fun aTapWhileItFlewIsSentToo() = runTest {
    answer = { delay(2.seconds); if (sent.size == 1) Like(true, 1) else Like(false, 0) }
    val likes = likes()
    likes.tap(1, Like(false, 0))
    advanceTimeBy(1.seconds)
    likes.tap(1, shown.getValue(1))
    advanceTimeBy(10.seconds)
    assertEquals(listOf(1, 1), sent)
    assertEquals(Like(false, 0), shown[1])
  }

  @Test
  fun eachCommentHasItsOwn() = runTest {
    val likes = likes()
    likes.tap(1, Like(false, 0))
    likes.tap(-2, Like(false, 0))
    advanceTimeBy(1.seconds)
    assertEquals(listOf(1, -2), sent)
  }
}
