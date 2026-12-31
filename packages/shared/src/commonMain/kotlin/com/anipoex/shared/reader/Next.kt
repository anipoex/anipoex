package com.anipoex.shared.reader

import com.anipoex.shared.sources.ChapterRow
import com.anipoex.shared.sources.SeasonPart
import com.anipoex.shared.sources.isRead
import com.anipoex.shared.sources.numberText

/** A chapter and where to open it: the page, from 1, and how far down it. */
data class Place(val chapter: ChapterRow, val page: Int = 1, val offset: Double = 0.0)

/** What the button of a manga's page opens. */
data class Resume(
  val label: String,
  val spoken: String,
  /** "c.12"; null without a number. */
  val badge: String? = null,
  /** Null when there is no source to read from yet. */
  val chapter: ChapterRow? = null,
  /** The chapter with a page kept, and "Page 8 of 40". */
  val reading: String? = null,
  val page: String? = null,
)

/** Its own group's first. Lists go newest first, so without a number it is the row above. */
internal fun nextChapter(chapters: List<ChapterRow>, current: ChapterRow): ChapterRow? {
  if (current.number < 0) return chapters.getOrNull(chapters.indexOfFirst { it.id == current.id } - 1)
  val lowest = chapters.filter { it.number > current.number }.minOfOrNull { it.number } ?: return null
  val same = chapters.filter { it.number == lowest }
  return same.find { it.scanlator != null && it.scanlator == current.scanlator } ?: same.first()
}

/** The lowest unread. Without numbers only a manga not started has one: its oldest. */
internal fun continueChapter(chapters: List<ChapterRow>, progress: Int): ChapterRow? =
  chapters.filter { it.number >= 0 && !isRead(progress, it.number) }.minByOrNull { it.number }
    ?: chapters.lastOrNull { it.part == SeasonPart.This }.takeIf { progress == 0 }

private fun Position.isAt(source: String?, chapter: String) = sourceId == source && chapterId == chapter

/** Another source cuts its pages its own way, so only the very same chapter keeps the page. */
internal fun Position.place(source: String, chapters: List<ChapterRow>): Place? {
  chapters.find { isAt(source, it.id) }?.let { return Place(it, page, offset) }
  if (number < 0) return null
  val same = chapters.filter { it.number == number }
  return (same.find { it.scanlator == scanlator } ?: same.firstOrNull())?.let { Place(it) }
}

/** Null with nothing left to read, or while it isn't known. */
internal fun resume(source: String?, chapters: List<ChapterRow>, progress: Int, at: Position?): Resume? {
  if (source == null) return Resume("Pick a source", "Pick a source")
  val reading = at?.place(source, chapters)?.chapter
  val chapter = reading ?: continueChapter(chapters, progress) ?: return null
  val label = if (progress > 0 || reading != null) "Continue" else "Start reading"
  val number = chapter.number.takeIf { it >= 0 }?.let(::numberText)
  val kept = at?.takeIf { it.pastTop && it.sourceId == source }
  return Resume(
    label,
    spoken = label + number?.let { ", chapter $it" }.orEmpty(),
    badge = number?.let { "c.$it" },
    chapter = chapter,
    reading = kept?.chapterId,
    page = kept?.run { "Page $page of $pages" },
  )
}
