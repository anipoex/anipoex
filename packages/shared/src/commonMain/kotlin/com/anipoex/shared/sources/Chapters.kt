package com.anipoex.shared.sources

import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.tracking.localDay
import kotlin.math.floor
import kotlin.math.min
import kotlin.math.round

/** Whose a chapter is, on a page that carries more than one season. */
enum class SeasonPart { This, Earlier, Next }

/**
 * [id] is its url. [number] is negative without one: -1, also on another
 * season's, so nothing counts it; or the negative the source gave.
 */
data class ChapterRow(
  val id: String,
  val number: Double,
  val title: String,
  /** "Sep 12, 2025", or empty. */
  val date: String,
  val scanlator: String?,
  val memo: String?,
  val part: SeasonPart = SeasonPart.This,
  /** The number of one of the sequel's in this manga's count: 82 after 81. */
  val beyond: Double? = null,
)

/** As text, like "10.5" or "19a"; null when the name has none. */
internal data class ChapterNumbering(val volume: String?, val chapter: String?)

/** [letter] is a sub-chapter's, like the a in 19a. */
private class Recognized(val value: Double, val letter: Char? = null) {
  val text
    get() = numberText(value) + (letter ?: "")
}

// 12, 12.5, 12a, 12.extra
private const val NUMBER_PATTERN = "([0-9]+)(\\.[0-9]+)?(\\.?[a-z]+)?"
// "Vol.1 Ch. 4: Name" -> 4
private val BASIC = Regex("ch\\. *$NUMBER_PATTERN")
private val NUMBER = Regex(NUMBER_PATTERN)
// "Punch Ver002 028" -> "Punch  028"
private val UNWANTED = Regex("\\b(?:ver|version)[^a-z]?[0-9]+")
// "12 special" -> "12special"
private val UNWANTED_SPACE = Regex("\\s(?=extra|special|omake)")
// Short forms only right before the number, since "s" also ends words.
private val VOLUME = Regex("\\b(?:(?:vol(?:ume)?|season)[^a-z0-9]? *|[vs]\\.?)([0-9]+(?:\\.[0-9]+)?)\\b")
private val PART = Regex("\\bpart\\.? *([0-9]+|i{1,3}|iv|vi{0,3}|ix|x)\\b")
private val ANY_NUMBER = Regex("[0-9]+(?:\\.[0-9]+)?")
// What follows is the chapter number, even if every similar name shares it.
private val CHAPTER_PREFIX = Regex("(?:\\b(?:ch|chap|chapter|ep|episode)\\.? *|#)$")
private val BONUS = Regex("\\b(?:extra|bonus|omake|special|side ?story|afterword|interlude)")
private val PROLOGUE = Regex("\\b(?:prologue|one.?shot|pilot)\\b")
private val ROMAN = listOf("i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x")

/**
 * Numbered over the whole list, like Mihon's chapter sync. A repeated url keeps
 * its first chapter, so repeats neither group nor neighbour.
 */
internal fun toChapters(listed: List<Chapter>, mangaTitle: String): List<ChapterRow> {
  val chapters = listed.distinctBy { it.url }
  return chapters.zip(parseChapterNumbers(mangaTitle, chapters)) { chapter, numbering ->
    ChapterRow(
      id = chapter.url,
      number = numbering.chapter?.let(::toDouble) ?: -1.0,
      title = chapter.name,
      date = if (chapter.dateUpload == 0L) "" else localDay(chapter.dateUpload / 1000).label,
      scanlator = chapter.scanlator,
      memo = chapter.memo,
    )
  }
}

/** From the source's numbers to AniList's. */
internal fun List<ChapterRow>.inSeason(count: Count): List<ChapterRow> =
  if (count.offset <= 0 && count.end == null) this else map { it.inSeason(count) }

private fun ChapterRow.inSeason(count: Count): ChapterRow {
  if (number < 0) return this
  // Rounded: 100.1 - 81 is 19.099999999999994.
  val shifted = if (count.offset > 0) round((number - count.offset) * 1000) / 1000 else number
  return when {
    count.offset > 0 && shifted < 1 -> copy(number = -1.0, part = SeasonPart.Earlier)
    // 81.5 belongs to 81, as in the gaps.
    count.end != null && floor(shifted) > count.end -> copy(number = -1.0, part = SeasonPart.Next, beyond = shifted)
    else -> copy(number = shifted)
  }
}

/** Some of the prequel's chapters and none of this manga's. */
internal fun List<ChapterRow>.onlyPrequel() = any { it.part == SeasonPart.Earlier } && none { it.number >= 0 }

/** Progress counts the last chapter read, so 0 reads none. */
fun isRead(progress: Int, number: Double): Boolean = number >= 0 && progress > 0 && number <= progress

/**
 * Mihon's way: numbers every similar name shares aren't the chapter's, and
 * chapters without one take their neighbours'.
 * @see https://github.com/mihonapp/mihon/blob/main/domain/src/main/java/tachiyomi/domain/chapter/service/ChapterRecognition.kt
 */
internal fun parseChapterNumbers(mangaTitle: String, chapters: List<Chapter>): List<ChapterNumbering> {
  val names = chapters.map { cleanName(mangaTitle, it.name) }
  // Removed first, so the 2 in "Group 2 Chapter 386" can't be picked.
  val shared = findSharedNumbers(names, chapters)
  val numbers =
    chapters
      .mapIndexed { index, chapter ->
        if (isKnown(chapter.number)) Recognized(chapter.number) else parseName(names[index].without(shared[index]))
      }
      .toMutableList()
  // From the name only: newer chapters may not have a volume yet.
  val volumes = names.map { name -> VOLUME.find(name)?.let { it.groupValues[1].toDouble() } }.toMutableList()
  fillChapterNumbers(names, numbers, volumes)
  return chapters.indices.map { ChapterNumbering(volumes[it]?.let(::numberText), numbers[it]?.text) }
}

// -1 and below mean none, except -2, which some sources use on purpose.
private fun isKnown(number: Double) = number == -2.0 || number > -1

private fun cleanName(mangaTitle: String, name: String) = name.lowercase().replace(mangaTitle.lowercase(), "")

/** To three decimals, which also drops a source number's float noise. */
internal fun numberText(value: Double): String {
  val rounded = round(value * 1000) / 1000
  return if (rounded == floor(rounded) && rounded < 1e15) rounded.toLong().toString() else rounded.toString()
}

/** A letter counts only without decimals, .1 for a up to .9 for i. */
internal fun toDouble(number: String): Double {
  val letter = number.last().takeIf { it in 'a'..'z' } ?: return number.toDouble()
  val value = number.dropLast(1).toDouble()
  val tenths = letter - 'a' + 1
  return if (tenths < 10 && '.' !in number) value + tenths / 10.0 else value
}

/** Each range, in order, becomes a space. */
private fun String.without(ranges: List<IntRange>): String {
  if (ranges.isEmpty()) return this
  return buildString {
    var from = 0
    for (range in ranges) {
      append(this@without, from, range.first).append(' ')
      from = range.last + 1
    }
    append(this@without, from, this@without.length)
  }
}

/** The numbers equal in every name of a group of 3+ that differ only in their numbers. */
private fun findSharedNumbers(names: List<String>, chapters: List<Chapter>): List<List<IntRange>> {
  val matches = names.map { ANY_NUMBER.findAll(it).toList() }
  val shared = MutableList(names.size) { emptyList<IntRange>() }
  // Keyed by all but the numbers, so the nth number means the same in each.
  val groups = names.indices.filter { !isKnown(chapters[it].number) }.groupBy { names[it].replace(ANY_NUMBER, "#") }
  for (group in groups.values) {
    // Fewer names could share a number by chance.
    if (group.size < 3) continue
    val first = matches[group[0]]
    val sharedSlots = first.indices.filter { slot -> group.all { matches[it].getOrNull(slot)?.value == first[slot].value } }
    // Something has to be left to tell the chapters apart.
    if (sharedSlots.size == first.size) continue
    // Parts share their chapter's number: "Chapter 5 Part 1", "Chapter 5 Part 2".
    val removable =
      sharedSlots.filter { !CHAPTER_PREFIX.containsMatchIn(names[group[0]].substring(0, first[it].range.first)) }
    for (index in group) shared[index] = removable.map { matches[index][it].range }
  }
  return shared
}

/**
 * Within a volume only, since numbers may start over in the next one:
 * 2, ?, 4 -> 3; 10, ?, 11 -> 10.5; 100, Afterword -> 100.5; a prologue -> 0.
 */
private fun fillChapterNumbers(names: List<String>, numbers: MutableList<Recognized?>, volumes: MutableList<Double?>) {
  for (run in nullRuns(numbers)) {
    val count = run.count()
    // A source's -2 says nothing of position: nothing is numbered off it.
    val newer = numbers.getOrNull(run.first - 1)?.takeIf { it.value >= 0 }
    val older = numbers.getOrNull(run.last + 1)?.takeIf { it.value >= 0 }
    val newerVolume = volumes.getOrNull(run.first - 1)
    val olderVolume = volumes.getOrNull(run.last + 1)
    val withinVolume = run.all { volumes[it] == null || volumes[it] == olderVolume }
    val bonuses = run.count { BONUS.containsMatchIn(names[it]) }
    if (newer != null && older != null) {
      // Out of order chapters tell nothing about the ones between them.
      if (newer.value <= older.value || newerVolume != olderVolume || !withinVolume) continue
      val whole = listOf(newer, older).all { it.letter == null && it.value % 1 == 0.0 }
      // A bonus isn't a missing chapter even if it fits: 2, Bonus, 4 -> 2.5.
      if (bonuses == 0 && whole && newer.value - older.value - 1 == count.toDouble()) {
        for (index in run) numbers[index] = Recognized(older.value + (run.last + 1 - index))
      } else {
        // Never past the next whole number: it may be a chapter to come.
        fillBetween(numbers, run, older.value, min(newer.value, floor(older.value) + 1))
      }
    } else if (older != null) {
      // Newer chapters without a number may as well be announcements.
      if (bonuses == count && withinVolume) fillBetween(numbers, run, older.value, floor(older.value) + 1)
    } else if (newer != null && newer.value > 0) {
      // When the first chapter is already 0, that's the prologue.
      for (index in run) {
        if (!PROLOGUE.containsMatchIn(names[index])) continue
        numbers[index] = Recognized(0.0)
        if (volumes[index] == null && newerVolume != null) volumes[index] = 0.0
      }
    }
  }
}

/** The ranges of consecutive chapters without a number. */
private fun nullRuns(numbers: List<Recognized?>): List<IntRange> = buildList {
  var start = 0
  while (start < numbers.size) {
    if (numbers[start] != null) {
      start++
      continue
    }
    var end = start
    while (end + 1 < numbers.size && numbers[end + 1] == null) end++
    add(start..end)
    start = end + 1
  }
}

/** .5, .6… after the whole number, oldest lowest (10, ?, ?, 11), else evenly spread. */
private fun fillBetween(numbers: MutableList<Recognized?>, run: IntRange, lower: Double, upper: Double) {
  val count = run.count()
  val tenths = (5..9).map { floor(lower) + it / 10.0 }.filter { it > lower && it < upper }
  // Tenths run out after a 2.9 or past five chapters; all stay below upper.
  val step = (upper - lower) / (count + 1)
  for (index in run) {
    val place = run.last - index
    val value = if (tenths.size >= count) tenths[place] else lower + step * (place + 1)
    numbers[index] = Recognized(round(value * 1000) / 1000)
  }
}

/** A part after the number becomes its letter: 12 Part 3 -> 12c. */
private fun parseName(name: String): Recognized? {
  // The volume can't also be the chapter number.
  val withoutVolume = name.replace(VOLUME, " ")
  val match = PART.find(withoutVolume)
  val part = match?.groupValues?.get(1)?.let { it.toIntOrNull() ?: (ROMAN.indexOf(it) + 1) } ?: 0
  if (match != null && part in 1..26) {
    val number = parseNumber(withoutVolume.removeRange(match.range))
    // A letter written in the number is what the source numbers the chapter by.
    if (number != null) return if (number.letter != null) number else Recognized(number.value, 'a' + (part - 1))
  }
  // Without another number, as in "Part 3", the part is the chapter number.
  return parseNumber(withoutVolume)
}

/** The number after "ch.", else the first, minus version tags if several. */
private fun parseNumber(name: String): Recognized? {
  // Some sources write decimals and letters with these: 300,a and 122-a.
  val clean = name.trim().replace(',', '.').replace('-', '.').replace(UNWANTED_SPACE, "")
  val first = NUMBER.find(clean) ?: return null
  if (first.next() == null) return first.recognized()
  val withoutTags = clean.replace(UNWANTED, "")
  return (BASIC.find(withoutTags) ?: NUMBER.find(withoutTags) ?: first).recognized()
}

/** 12.5 -> 12.5, 12.extra -> 12.99, 12.a -> 12a. */
private fun MatchResult.recognized(): Recognized? {
  val (whole, decimal, alpha) = destructured
  val value = (whole + decimal).toDouble()
  if (value.isInfinite()) return null
  if (decimal.isEmpty()) {
    if ("extra" in alpha) return Recognized(value + 0.99)
    if ("omake" in alpha) return Recognized(value + 0.98)
    if ("special" in alpha) return Recognized(value + 0.97)
  }
  // Only a to i, the decimals they stood for; others are words, like 5v2.
  return Recognized(value, alpha.trimStart('.').singleOrNull()?.takeIf { it in 'a'..'i' })
}
