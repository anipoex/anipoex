package com.anipoex.shared

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest

private const val OFF = "You're offline · Changes stay on this device"

@OptIn(ExperimentalCoroutinesApi::class)
class ConnectionTest {
  private var up = true
  private var waiting = 0
  private var looks = 0
  private val inFront = MutableStateFlow(true)
  private val told = mutableListOf<String>()
  private var backs = 0

  private fun test(body: suspend TestScope.(Connection) -> Unit) = runTest {
    val connection =
      Connection(inFront, { waiting }, backgroundScope) {
        looks++
        up
      }
    backgroundScope.launch { connection.said.collect { told += it.text } }
    backgroundScope.launch { connection.back.collect { backs++ } }
    pass(1)
    body(connection)
  }

  private fun TestScope.pass(seconds: Int) {
    advanceTimeBy(seconds.seconds)
    runCurrent()
  }

  @Test
  fun theFirstLookIsSilent() {
    up = false
    test {
      pass(60)
      assertEquals(emptyList(), told)
      up = true
      pass(20)
      assertEquals(listOf("Back online"), told)
      assertEquals(1, backs)
    }
  }

  @Test
  fun offlineIsSaidOnce() = test {
    up = false
    pass(15)
    assertEquals(emptyList(), told)
    pass(3)
    assertEquals(listOf(OFF), told)
    pass(60)
    assertEquals(listOf(OFF), told)
  }

  @Test
  fun alreadySaidByAScanItIsNotSaidAgain() = test { connection ->
    up = false
    connection.announced()
    pass(20)
    assertEquals(emptyList(), told)
    up = true
    pass(20)
    up = false
    pass(20)
    assertEquals(listOf("Back online", OFF), told)
  }

  @Test
  fun aFlickerSaysNothing() = test { connection ->
    up = false
    connection.check()
    pass(2)
    up = true
    connection.check()
    pass(10)
    assertEquals(emptyList(), told)
  }

  @Test
  fun whatAScanSaidOfAFlickerIsForgotten() = test { connection ->
    up = false
    connection.check()
    connection.announced()
    pass(1)
    up = true
    connection.check()
    pass(10)
    up = false
    pass(20)
    assertEquals(listOf(OFF), told)
  }

  @Test
  fun leavingBeforeItIsSaidLeavesItForLater() = test { connection ->
    up = false
    connection.check()
    pass(1)
    inFront.value = false
    pass(10)
    assertEquals(emptyList(), told)
    inFront.value = true
    pass(4)
    assertEquals(listOf(OFF), told)
  }

  @Test
  fun backOnlineCountsWhatWaited() = test { connection ->
    up = false
    pass(20)
    told.clear()
    up = true
    waiting = 2
    connection.check()
    pass(1)
    waiting = 0
    pass(4)
    assertEquals(listOf("Back online · Sending 2 changes"), told)
    assertEquals("Back online · Sending 1 change", backOnline(1))
  }

  @Test
  fun offScreenItNeitherLooksNorSays() = test {
    inFront.value = false
    pass(1)
    looks = 0
    up = false
    pass(120)
    assertEquals(0, looks)
    assertEquals(emptyList(), told)
    inFront.value = true
    pass(4)
    assertEquals(listOf(OFF), told)
  }

  @Test
  fun whoeverWaitsMakesItLookOffScreen() = test { connection ->
    inFront.value = false
    up = false
    connection.check()
    val seen = mutableListOf<Boolean>()
    val waits = backgroundScope.launch { connection.online.collect { seen += it } }
    pass(20)
    up = true
    pass(15)
    assertEquals(listOf(false, true), seen)
    assertEquals(1, backs)
    waits.cancel()
    pass(1)
    looks = 0
    pass(60)
    assertEquals(0, looks)
  }

  @Test
  fun allShareOneLook() = test { connection ->
    repeat(3) { backgroundScope.launch { connection.online.collect {} } }
    pass(1)
    looks = 0
    pass(60)
    assertEquals(4, looks)
  }
}
