package com.anipoex.shared.tracking

import com.anipoex.shared.Saved
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

internal class Notes : Saved {
  val written = mutableMapOf<String, String>()

  override fun read(key: String) = written[key]

  override fun write(key: String, value: String) {
    written[key] = value
  }
}

class PendingTest {
  private val saved = Notes()
  private val before = TrackingForm(ListStatus.Reading, 10, 7.0, startedAt = Day(2025, 1, 2), lists = listOf("A", "B"))

  private fun pending(viewer: Int = 7) = PendingChanges(saved).apply { open(viewer) }

  @Test
  fun onlyWhatChangedIsKept() {
    assertEquals(Edits(score = 8.0), edits(before, before.copy(score = 8.0)))
    assertEquals(Edits(startedAt = FuzzyDay()), edits(before, before.copy(startedAt = null)))
    assertEquals(Edits(), edits(before, before.copy(lists = listOf("B", "A"))))
    assertEquals(Edits(lists = emptyList()), edits(before, before.copy(lists = emptyList())))
  }

  @Test
  fun whatItWasBeforeStaysFromTheFirstChange() {
    var known = Before("Example", ListStatus.Reading, 10, 7.0)
    val pending = PendingChanges(saved) { known }.apply { open(7) }
    pending.edit(1, Edits(progress = 11), add = false)
    known = known.copy(progress = 11)
    pending.remove(1)
    assertEquals(10, pending()[1]?.before?.progress)
  }

  @Test
  fun discardingARepairOnItsOwnDropsIt() {
    val pending = PendingChanges(saved) { Before("Example", ListStatus.Reading, 10, 7.0) }.apply { open(7) }
    pending.edit(1, Edits(score = 8.0), add = false)
    pending.relisting = Relisting("A", null, mapOf(1 to listOf("B")))
    pending.relisted()
    pending.discard(1)
    assertEquals(Edits(lists = listOf("B")), pending[1]?.edits)
    pending.discard(1)
    assertNull(pending[1])
  }

  @Test
  fun editsGoOverWhatAniListHas() {
    val elsewhere = before.copy(progress = 20)
    val edits = edits(before, before.copy(score = 8.0, startedAt = null))
    assertEquals(elsewhere.copy(score = 8.0, startedAt = null), edits.over(elsewhere))
  }

  @Test
  fun anEntryAddedWithNoStatusIsBeingRead() {
    val pending = pending()
    pending.edit(1, Edits(score = 8.0), add = true)
    assertEquals(Pending(Edits(status = ListStatus.Reading, score = 8.0), add = true), pending[1])
    pending.edit(1, Edits(status = ListStatus.Planning), add = false)
    assertEquals(ListStatus.Planning, pending[1]?.edits?.status)
  }

  @Test
  fun editsMergeFieldByField() {
    val pending = pending()
    pending.edit(1, Edits(score = 8.0, progress = 11), add = false)
    pending.edit(1, Edits(progress = 9), add = false)
    assertEquals(Pending(Edits(score = 8.0, progress = 9)), pending[1])
  }

  @Test
  fun addingAfterARemovalStartsAfresh() {
    val pending = pending()
    pending.edit(1, Edits(score = 8.0), add = false)
    pending.remove(1)
    assertEquals(Pending(remove = true), pending[1])
    pending.edit(1, Edits(status = ListStatus.Planning), add = true)
    val kept = pending[1]!!
    assertTrue(kept.add && !kept.remove)
    assertEquals(TrackingForm(ListStatus.Planning), kept.edits.over(before))
  }

  @Test
  fun readingGoesOverHandEdits() {
    val pending = pending()
    val read = Read(12, 12, Day(2026, 1, 2))
    pending.edit(1, Edits(score = 8.0), add = false)
    pending.refuse(1)
    pending.read(1, read)
    assertEquals(Pending(Edits(score = 8.0), read), pending()[1])
    pending.edit(1, Edits(score = 9.0), add = false)
    assertEquals(read, pending[1]?.read)
    assertEquals(ListStatus.Completed to 12, read.over(before).run { status to progress })
    pending.edit(1, Edits(status = ListStatus.Reading), add = false)
    assertEquals(ListStatus.Reading to 12, pending[1]?.read?.over(before)?.run { status to progress })
    pending.edit(1, Edits(progress = 11), add = false)
    assertNull(pending[1]?.read)
  }

  @Test
  fun pendingChangesSurviveARestartForTheirAccount() {
    pending().edit(1, Edits(completedAt = FuzzyDay(2025, 6, 10), lists = listOf("A")), add = false)
    assertEquals(Edits(completedAt = FuzzyDay(2025, 6, 10), lists = listOf("A")), pending()[1]?.edits)
    assertNull(pending(viewer = 8)[1])
  }

  @Test
  fun aNewEditForgetsTheRefusal() {
    val pending = pending()
    pending.edit(1, Edits(score = 8.0), add = false)
    pending.refuse(1)
    assertTrue(pending()[1]!!.refused)
    pending.edit(1, Edits(score = 9.0), add = false)
    assertEquals(Pending(Edits(score = 9.0)), pending[1])
  }

  @Test
  fun unreadablePendingIsDropped() {
    saved.write("pending.7", "{nonsense")
    assertTrue(pending().all.isEmpty())
  }
}
