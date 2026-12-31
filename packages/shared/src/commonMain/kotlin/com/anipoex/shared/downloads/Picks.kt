package com.anipoex.shared.downloads

import com.anipoex.shared.sources.ChapterRow
import com.anipoex.shared.sources.SeasonPart
import com.anipoex.shared.sources.isRead

/** What "Download" offers for a manga. */
enum class DownloadPick(val label: String, internal val most: Int = Int.MAX_VALUE) {
  Next("Next chapter", 1),
  Next5("Next 5", 5),
  Next10("Next 10", 10),
  Unread("Unread"),
  All("All"),
}

/** Those for many manga at once. */
val batchPicks = listOf(DownloadPick.Next, DownloadPick.Unread, DownloadPick.All)

/** The oldest first: one for each number of this season, and none of those [stored], by their hash. */
internal fun pick(chapters: List<ChapterRow>, pick: DownloadPick, read: Int, stored: Set<String>): List<ChapterRow> {
  val own = chapters.filter { it.part == SeasonPart.This }
  val group = groupOf(own, read, stored)
  val left =
    own
      // Each one without a number is on its own.
      .groupBy<ChapterRow, Any> { if (it.number < 0) it.id else it.number }
      .values
      .filter { copies -> pick == DownloadPick.All || copies.first().number > read }
      .filter { copies -> copies.none { chapterHash(it.id) in stored } }
      .map { copies -> copies.find { group != null && it.scanlator == group } ?: copies.first() }
  val (numbered, others) = left.partition { it.number >= 0 }
  return (numbered.sortedBy { it.number } + others.asReversed()).take(pick.most)
}

/** Who translated the highest chapter that is read or downloaded. */
internal fun groupOf(chapters: List<ChapterRow>, read: Int, stored: Set<String>): String? =
  chapters
    .filter { isRead(read, it.number) || chapterHash(it.id) in stored }
    .maxByOrNull { it.number }
    ?.scanlator
