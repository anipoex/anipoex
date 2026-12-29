package com.anipoex.shared.library

import com.anipoex.shared.anilist.json
import com.anipoex.shared.anilist.offline
import com.anipoex.shared.tracking.Day
import com.anipoex.shared.tracking.ListStatus
import com.apollographql.apollo.api.http.HttpHeader
import com.apollographql.apollo.api.http.HttpResponse
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.currentTime
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest

private const val SAVE = "SaveTracking"

private val TODAY = Day(2026, 12, 28)

private fun invalid() = json(400, """{"data":null,"errors":[{"message":"validation","status":400}]}""")

class BatchTest {
  private val account = FakeAccount(listOf("Best", "Later"), 1..5)
  private val device = Reopening(account)

  private suspend fun TestScope.open() = device.open(this)

  private fun test(body: suspend TestScope.() -> Unit) = runTest(timeout = 10.seconds, testBody = body)

  private fun times(operation: String) = account.aniList.asked.count { it == operation }

  @Test
  fun aStatusRunsItsRulesOnEachManga() = test {
    val app = open()
    val job = app.library.setStatus(setOf(1, 2), ListStatus.Completed, TODAY)!!
    for (manga in 1..2) {
      val form = app.form(manga)
      assertEquals(Triple(ListStatus.Completed, 40, TODAY), Triple(form.status, form.progress, form.completedAt))
    }
    job.join()
    assertEquals(listOf("COMPLETED" to 40, "COMPLETED" to 40, "CURRENT" to 5), (1..3).map { account.rows[it]!!.run { status to progress } })
    assertTrue(app.waiting().isEmpty())
  }

  @Test
  fun aDateWithOnlyItsYearStays() = test {
    val app = open()
    app.library.setStatus(setOf(1), ListStatus.Completed, TODAY)!!.join()
    val sent = account.aniList.variables[SAVE]!!
    assertFalse("startedAt" in sent, "2019 would become today")
    assertTrue("completedAt" in sent)
  }

  @Test
  fun leavingCompletedErasesAFinishWithOnlyItsYear() = test {
    account.rows[1]!!.run {
      status = "COMPLETED"
      finished = 2020
    }
    val app = open()
    app.library.setStatus(setOf(1), ListStatus.Paused, TODAY)!!.join()
    val sent = account.aniList.variables[SAVE]!!
    assertEquals("""{"day":null,"month":null,"year":null}""", sent["completedAt"].toString())
    assertFalse("startedAt" in sent)
  }

  @Test
  fun aRateLimitAsksForNothingElse() = test {
    val app = open()
    var left = 2
    account.instead = { operation, _ ->
      if (operation == "DeleteTracking" && left-- > 0) null
      else HttpResponse.Builder(429).headers(listOf(HttpHeader("Retry-After", "17"))).build()
    }
    val before = times("Library")
    app.library.remove((1..5).toSet())!!.join()
    assertEquals(before, times("Library"))
    assertFalse(app.library.state.value.failed)
  }

  @Test
  fun oneThatAlreadyHasItSendsNothing() = test {
    account.rows[1]!!.status = "PAUSED"
    val app = open()
    app.library.setStatus(setOf(1, 2), ListStatus.Paused, TODAY)!!.join()
    assertEquals(listOf(2), account.changed)
    assertNull(app.library.setStatus(setOf(1, 2), ListStatus.Paused, TODAY))
  }

  @Test
  fun aListHeldBySomeIsMixedAndAddsToAll() = test {
    account.hold(1, "Best", "Later")
    account.rows[2]!!.status = "PAUSED"
    val app = open()
    assertEquals(Picked(1, ListStatus.Reading, listOf(PickedList("Best", Held.All), PickedList("Later", Held.All))), app.library.picked(setOf(1)))
    assertEquals(Picked(2, null, listOf(PickedList("Best", Held.Some), PickedList("Later", Held.Some))), app.library.picked(setOf(1, 2, 99)))

    app.library.setList(setOf(1, 2), "Best", true)!!.join()
    assertEquals(listOf(2), account.changed)
    assertEquals(listOf(listOf("Best", "Later"), listOf("Best")), (1..2).map(account::lists))

    app.library.setList(setOf(1, 2), "Best", false)!!.join()
    assertEquals(listOf(listOf("Later"), emptyList()), (1..2).map(account::lists))
    assertEquals(Held.None, app.library.picked(setOf(1, 2)).lists.first().held)
  }

  @Test
  fun aBatchBuildsOnWhatIsStillWaiting() = test {
    val app = open()
    account.instead = { _, _ -> offline() }
    app.library.setStatus(setOf(1, 2), ListStatus.Paused, TODAY)!!.join()
    app.library.setList(setOf(1, 2), "Best", true)!!.join()
    app.library.setList(setOf(1), "Later", true)!!.join()
    assertEquals(listOf(1, 2), app.waiting())

    account.instead = { _, _ -> null }
    account.changed.clear()
    app.library.refresh().join()
    assertEquals(listOf(1, 2), account.changed)
    assertEquals("PAUSED" to listOf("Best", "Later"), account.rows[1]!!.status to account.lists(1))
    assertEquals("PAUSED" to listOf("Best"), account.rows[2]!!.status to account.lists(2))
  }

  @Test
  fun aRateLimitKeepsTheRestForLater() = test {
    val app = open()
    var left = 2
    account.instead = { operation, _ ->
      if (operation != SAVE || left-- != 0) null
      else HttpResponse.Builder(429).headers(listOf(HttpHeader("Retry-After", "17"))).build()
    }
    app.library.setStatus((1..5).toSet(), ListStatus.Paused, TODAY)!!.join()
    assertEquals(listOf(3, 4, 5), app.waiting())
    app.library.state.first { it.waiting.isEmpty() }
    assertEquals(17_000, currentTime)
    assertEquals(listOf(1, 2, 3, 3, 4, 5), account.changed)
  }

  @Test
  fun closingTheAppHalfwaySendsTheRest() = test {
    val app = open()
    val third = CompletableDeferred<Unit>()
    account.instead = { operation, manga ->
      if (operation == SAVE && manga == 3) {
        third.complete(Unit)
        awaitCancellation()
      } else null
    }
    app.library.setStatus((1..5).toSet(), ListStatus.Paused, TODAY)
    third.await()
    app.close()

    account.instead = { _, _ -> null }
    open().library.state.first { it.lists.isNotEmpty() && it.waiting.isEmpty() }
    assertEquals(listOf(1, 2, 3, 3, 4, 5), account.changed)
    assertTrue(account.rows.values.all { it.status == "PAUSED" })
  }

  @Test
  fun manyRefusalsAreSaidOnce() = test {
    val app = open()
    account.instead = { operation, manga -> if (operation == SAVE && manga != 2) invalid() else null }
    val said = mutableListOf<String>()
    val listening = async { app.library.problems.collect { said += it } }
    runCurrent()
    app.library.setStatus(setOf(1, 2, 3, 4), ListStatus.Paused, TODAY)!!.join()
    runCurrent()
    listening.cancel()
    assertEquals(listOf("3 changes couldn't be saved. Retry them in Settings."), said)
    assertEquals(listOf(1, 3, 4), app.library.state.value.waiting.filter { it.refused }.map { it.manga })

    account.instead = { _, _ -> null }
    app.library.retry(3)!!.join()
    assertEquals("PAUSED", account.rows[3]!!.status)
  }

  @Test
  fun aSaveFromTheSheetGoesBetweenTwoOfABatch() = test {
    val app = open()
    val first = CompletableDeferred<Unit>()
    val answer = CompletableDeferred<Unit>()
    account.instead = { operation, manga ->
      if (operation == SAVE && manga == 1) {
        first.complete(Unit)
        answer.await()
      }
      null
    }
    val batch = app.library.setStatus(setOf(1, 2, 3), ListStatus.Paused, TODAY)!!
    first.await()
    val save = app.library.save(5, app.form(5), app.form(5).copy(score = 8.0))!!
    runCurrent()
    answer.complete(Unit)
    save.join()
    batch.join()
    assertEquals(listOf(1, 5, 2, 3), account.changed)
  }

  @Test
  fun removingManyAsksForTheListsOnce() = test {
    val app = open()
    val before = times("Library")
    app.library.remove(setOf(1, 2, 3))!!.join()
    assertEquals(setOf(4, 5), account.rows.keys)
    assertEquals(setOf(4, 5), app.library.ids("CURRENT"))
    assertEquals(before + 1, times("Library"))
  }
}
