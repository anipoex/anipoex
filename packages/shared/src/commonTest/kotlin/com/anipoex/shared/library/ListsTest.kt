package com.anipoex.shared.library

import com.anipoex.shared.anilist.json
import com.anipoex.shared.anilist.offline
import com.anipoex.shared.tracking.Day
import com.anipoex.shared.tracking.ListStatus
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest

private const val SAVE = "SaveTracking"
private const val LISTS = "SetCustomLists"
private const val NOT_DELETED = "Couldn't delete the list"
private const val NOT_RENAMED = "Couldn't rename the list"

class ListsTest {
  /** A holds 1 and 2, B holds 2 and 3, C holds 4; 5 is in none. */
  private val account = FakeAccount(listOf("A", "B", "C"), 1..5).apply {
    hold(1, "A")
    hold(2, "A", "B")
    hold(3, "B")
    hold(4, "C")
  }
  private val device = Reopening(account)

  private suspend fun TestScope.open() = device.open(this)

  private fun test(body: suspend TestScope.() -> Unit) = runTest(timeout = 10.seconds, testBody = body)

  private fun Reopening.App.lists() = (1..5).associateWith { form(it).lists }.filterValues { it.isNotEmpty() }

  private fun Reopening.App.names() = library.state.value.names

  private suspend fun Reopening.App.sent() = library.state.first { it.waiting.isEmpty() }

  private val withoutA = mapOf(2 to listOf("B"), 3 to listOf("B"), 4 to listOf("C"))

  @Test
  fun deletingTheFirstListKeepsTheOthersManga() = test {
    val app = open()
    assertNull(app.library.deleteList("A"))
    assertEquals(listOf("B", "C"), app.names())
    assertEquals(withoutA, app.lists(), "right before AniList is")
    app.sent()
    assertEquals(withoutA, app.lists())
    assertEquals(setOf(1, 2, 3, 4), account.changed.toSet())
    assertEquals(withoutA, (1..5).associateWith(account::lists).filterValues { it.isNotEmpty() })
  }

  @Test
  fun aNewListDoesNotGetADeletedOnesManga() = test {
    val app = open()
    assertNull(app.library.deleteList("C"))
    app.sent()
    assertNull(app.library.createList("New"))
    assertEquals(emptyList(), account.lists(4))
    assertEquals(setOf(4), account.changed.toSet(), "the earlier lists never moved")
  }

  @Test
  fun closingTheAppHalfwayFinishesTheRepair() = test {
    val app = open()
    val second = CompletableDeferred<Unit>()
    account.instead = { operation, _ ->
      if (operation == SAVE && account.changed.size == 2) {
        second.complete(Unit)
        awaitCancellation()
      } else null
    }
    app.library.deleteList("A")
    second.await()
    app.close()

    account.instead = { _, _ -> null }
    val reopened = open()
    assertEquals(withoutA, reopened.lists())
    reopened.sent()
    assertEquals(withoutA, (1..5).associateWith(account::lists).filterValues { it.isNotEmpty() })
  }

  @Test
  fun withNoAnswerItAsksWhatHappened() = test {
    val app = open()
    account.instead = { operation, _ ->
      if (operation != LISTS) null
      else {
        account.names = listOf("B", "C")
        offline()
      }
    }
    assertNull(app.library.deleteList("A"), "it was deleted")
    app.sent()
    assertEquals(withoutA, (1..5).associateWith(account::lists).filterValues { it.isNotEmpty() })

    account.instead = { operation, _ -> if (operation == LISTS) offline() else null }
    account.changed.clear()
    assertEquals(NOT_DELETED, app.library.deleteList("B"))
    assertEquals(listOf("B", "C"), app.names())
    assertEquals(withoutA, app.lists())
    assertTrue(account.changed.isEmpty() && app.waiting().isEmpty())
  }

  @Test
  fun closingTheAppBeforeTheAnswerStillFinishes() = test {
    val app = open()
    val asked = CompletableDeferred<Unit>()
    account.instead = { operation, _ ->
      if (operation == LISTS) {
        account.names = listOf("B", "C")
        asked.complete(Unit)
        awaitCancellation()
      } else null
    }
    val deletion = async { app.library.deleteList("A") }
    asked.await()
    app.close()
    assertEquals(NOT_DELETED, deletion.await())

    account.instead = { _, _ -> null }
    val reopened = open()
    reopened.sent()
    assertEquals(withoutA, reopened.lists())
    assertEquals(withoutA, (1..5).associateWith(account::lists).filterValues { it.isNotEmpty() })
  }

  @Test
  fun aSecondDeletionBeforeTheRepairEndsIsRightToo() = test {
    val app = open()
    account.instead = { operation, _ -> if (operation == SAVE) offline() else null }
    assertNull(app.library.deleteList("A"))
    assertNull(app.library.deleteList("B"))
    assertEquals(mapOf(4 to listOf("C")), app.lists())
    account.instead = { _, _ -> null }
    app.sent()
    assertEquals(mapOf(4 to listOf("C")), (1..5).associateWith(account::lists).filterValues { it.isNotEmpty() })
    assertTrue(account.rows.values.all { row -> row.held.all { it == 0 } }, "nothing left for the next list")
  }

  @Test
  fun aRenameKeepsItsMangaAndItsPlace() = test {
    val app = open()
    assertNull(app.library.renameList("A", " Z "))
    assertEquals(listOf("Z", "B", "C"), account.names)
    assertEquals(listOf("Z", "B", "C"), app.names())
    assertEquals(listOf("Z", "B"), app.form(2).lists)
    assertEquals(2, app.library.state.value.lists.first { it.title == "Z" }.count)
    assertTrue(account.changed.isEmpty())
  }

  @Test
  fun aRenameReachesChangesStillWaiting() = test {
    val app = open()
    account.instead = { operation, _ -> if (operation == SAVE) offline() else null }
    app.library.setList(setOf(5), "A", true)!!.join()
    assertNull(app.library.renameList("A", "Z"))
    assertEquals(listOf("Z"), app.form(5).lists)
    account.instead = { _, _ -> null }
    app.sent()
    assertEquals(listOf("Z"), account.lists(5))
  }

  @Test
  fun aRenameOnlyTakesAFreeName() = test {
    val app = open()
    assertEquals("You already have this list", app.library.renameList("A", "b"))
    assertEquals("Enter a name", app.library.renameList("A", " "))
    assertNull(app.library.renameList("A", "A"))
    assertTrue(LISTS !in account.aniList.asked)
    assertNull(app.library.renameList("A", "a"), "its own name in another case")
    assertEquals(NOT_RENAMED, app.library.renameList("Gone", "New"))
  }

  @Test
  fun namesRepeatedOnAniListDoNotMove() = test {
    account.names = listOf("A", "B", "B", "C")
    account.hold(4, "C")
    val app = open()
    assertNull(app.library.renameList("C", "D"))
    assertEquals(listOf("A", "B", "B", "D"), account.names)
    assertNull(app.library.deleteList("A"))
    assertEquals(listOf("B", "B", "D"), account.names)
    app.sent()
    assertEquals(listOf("D"), account.lists(4))
  }

  @Test
  fun whatIsBeingRemovedStaysRemoved() = test {
    val app = open()
    account.instead = { operation, _ -> if (operation == "DeleteTracking") offline() else null }
    app.library.remove(2)!!.join()
    assertNull(app.library.deleteList("A"))
    assertNull(app.library.tracking(2))
    account.instead = { _, _ -> null }
    app.sent()
    assertTrue(2 !in account.rows)
  }

  @Test
  fun aListPickedWhileItDeletesCounts() = test {
    val app = open()
    val asked = CompletableDeferred<Unit>()
    val answer = CompletableDeferred<Unit>()
    account.instead = { operation, _ ->
      if (operation == LISTS) {
        asked.complete(Unit)
        answer.await()
      }
      null
    }
    val deletion = async { app.library.deleteList("A") }
    asked.await()
    app.library.setList(setOf(3), "C", true)
    app.library.setStatus(setOf(1), ListStatus.Paused, Day(2026, 12, 28))
    answer.complete(Unit)
    assertNull(deletion.await())
    app.sent()
    assertEquals(listOf("B", "C"), account.lists(3))
    assertEquals("PAUSED" to emptyList(), account.rows[1]!!.status to account.lists(1))
  }

  @Test
  fun offlineNothingChanges() = test {
    val app = open()
    val before = app.lists()
    account.instead = { _, _ -> offline() }
    assertEquals(NOT_DELETED, app.library.deleteList("A"))
    assertEquals(NOT_RENAMED, app.library.renameList("A", "Z"))
    assertTrue(LISTS !in account.aniList.asked)
    assertEquals(before, app.lists())

    account.instead = { operation, _ ->
      if (operation == LISTS) json(400, """{"data":null,"errors":[{"message":"validation","status":400}]}""") else null
    }
    assertEquals(NOT_DELETED, app.library.deleteList("A"))
    assertEquals(NOT_RENAMED, app.library.renameList("A", "Z"))
    assertEquals(before, app.lists())
    assertTrue(app.waiting().isEmpty())
  }

  @Test
  fun deletingOneAlreadyGoneWorks() = test {
    val app = open()
    account.names = listOf("B", "C")
    assertNull(app.library.deleteList("A"))
    assertTrue(LISTS !in account.aniList.asked)
  }

  @Test
  fun deletingSaysWhatStays() {
    fun asked(count: Int) = leavingList(MangaList("custom:A", "A", count)).run { title to description }
    assertEquals("Delete “A”?" to "Its 2 manga stay on your list under their status. This also deletes it on AniList.", asked(2))
    assertEquals("Delete “A”?" to "This also deletes it on AniList.", asked(0))
  }
}
