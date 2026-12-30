package com.anipoex.shared.sources

import com.anipoex.shared.extensions.Chapter
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.seconds
import kotlin.time.measureTime

private class Expected(val name: String, val volume: String?, val chapter: String?)

private fun n(name: String, volume: String?, chapter: String?) = Expected(name, volume, chapter)

private fun chapter(
  name: String = "Chapter 1",
  number: Double = 1.0,
  url: String = name,
  scanlator: String? = null,
  dateUpload: Long = 0,
) = Chapter(url, name, number, scanlator, dateUpload)

/** Names newest first, as sources list them; most cases are Mihon's own tests. */
private fun numbers(mangaTitle: String, vararg expected: Expected) =
  assertEquals(
    expected.map { ChapterNumbering(it.volume, it.chapter) },
    parseChapterNumbers(mangaTitle, expected.map { chapter(it.name, -1.0) }),
  )

private fun numberOf(manga: String, name: String, given: Double = -1.0) =
  toChapters(listOf(chapter(name, given)), manga).single().number

class ChaptersTest {
  @Test
  fun aNameGivesItsNumber() {
    val names =
      listOf(
        Triple("", "Ch.4", 4.0),
        Triple("", "Chapter 12.5", 12.5),
        Triple("", "Vol.2 Ch.10", 10.0),
        Triple("", "Capítulo 51", 51.0),
        Triple("", "Cap. 12.5", 12.5),
        Triple("", "Oneshot", -1.0),
        Triple("Mokushiroku Alice", "Mokushiroku Alice Vol.1 Ch.4: Misrepresentation", 4.0),
        Triple("Mokushiroku Alice", "Mokushiroku Alice Vol. 1 Ch. 4: Misrepresentation", 4.0),
        Triple("Mokushiroku Alice", "Mokushiroku Alice Vol.1 Ch.4.1: Misrepresentation", 4.1),
        Triple("Mokushiroku Alice", "Mokushiroku Alice Vol.1 Ch.4.4: Misrepresentation", 4.4),
        Triple("Mokushiroku Alice", "Mokushiroku Alice Vol.1 Ch.4.a: Misrepresentation", 4.1),
        Triple("Mokushiroku Alice", "Mokushiroku Alice Vol.1 Ch.4.b: Misrepresentation", 4.2),
        Triple("Mokushiroku Alice", "Mokushiroku Alice Vol.1 Ch.4.extra: Misrepresentation", 4.99),
        Triple("Bleach", "Bleach 567 Down With Snowwhite", 567.0),
        Triple("Bleach", "Bleach 567.1 Down With Snowwhite", 567.1),
        Triple("Bleach", "Bleach 567.4 Down With Snowwhite", 567.4),
        Triple("Bleach", "Bleach 567.a Down With Snowwhite", 567.1),
        Triple("Bleach", "Bleach 567.b Down With Snowwhite", 567.2),
        Triple("Bleach", "Bleach 567.extra Down With Snowwhite", 567.99),
        Triple("Solanin", "Solanin 028 Vol. 2", 28.0),
        Triple("Solanin", "Solanin 028.1 Vol. 2", 28.1),
        Triple("Solanin", "Solanin 028.4 Vol. 2", 28.4),
        Triple("Solanin", "Solanin 028.a Vol. 2", 28.1),
        Triple("Solanin", "Solanin 028.b Vol. 2", 28.2),
        Triple("Solanin", "Solanin 028.extra Vol. 2", 28.99),
        Triple("Onepunch-Man", "Onepunch-Man Punch Ver002 028", 28.0),
        Triple("Onepunch-Man", "Onepunch-Man Punch Ver002 028.1", 28.1),
        Triple("Onepunch-Man", "Onepunch-Man Punch Ver002 028.4", 28.4),
        Triple("Onepunch-Man", "Onepunch-Man Punch Ver002 028.a", 28.1),
        Triple("Onepunch-Man", "Onepunch-Man Punch Ver002 028.b", 28.2),
        Triple("Onepunch-Man", "Onepunch-Man Punch Ver002 028.extra", 28.99),
        Triple("random", "Vol.1 Ch.5v.2: Alones", 5.0),
        Triple("Ayame 14", "Ayame 14 1 - The summer of 14", 1.0),
        Triple("Mokushiroku Alice", "Mokushiroku Alice Vol.1 Ch. 4: Misrepresentation", 4.0),
        Triple("Ayame 14", "Vol.1 Ch.1: March 25 (First Day Cohabiting)", 1.0),
        Triple("random", "Vol.001 Ch.003: Kaguya Doesn't Know Much", 3.0),
        Triple("Onepunch-Man", "Onepunch-Man Punch Ver002 086 : Creeping Darkness [3]", 86.0),
        Triple("Ansatsu Kyoushitsu", "Ansatsu Kyoushitsu 011v002: Assembly Time", 11.0),
        Triple("Tokyo ESP", "Tokyo ESP 027: Part 002: Chapter 001", 27.2),
        Triple("One-punch Man", "Mag Version 195.5", 195.5),
        Triple("random", "Foo", -1.0),
        Triple("random", "Fairy Tail 404: 00:00", 404.0),
        Triple("random", "Asu No Yoichi 19a", 19.1),
        Triple("random", "Asu No Yoichi 19i", 19.9),
        Triple("Fairy Tail", "Fairy Tail 404.extravol002", 404.99),
        Triple("Fairy Tail", "Fairy Tail 404 extravol002", 404.99),
        Triple("Fairy Tail", "Fairy Tail 404.omakevol002", 404.98),
        Triple("Fairy Tail", "Fairy Tail 404 omakevol002", 404.98),
        Triple("Fairy Tail", "Fairy Tail 404.specialvol002", 404.97),
        Triple("Fairy Tail", "Fairy Tail 404 specialvol002", 404.97),
        Triple("One Piece", "One Piece 300,a", 300.1),
        Triple("One Piece", "One Piece Ch,123,extra", 123.99),
        Triple("One Piece", "One Piece the sunny, goes swimming 024,005", 24.005),
        Triple("Solo Leveling", "ch 122-a", 122.1),
        Triple("Solo Leveling", "Solo Leveling Ch.123-extra", 123.99),
        Triple("Solo Leveling", "Solo Leveling, 024-005", 24.005),
        Triple("Solo Leveling", "Ch.191-200 Read Online", 191.2),
        Triple("D.I.C.E", "D.I.C.E[Season 001] Ep. 007", 7.0),
        Triple("The Gamer", "S3 - Chapter 20", 20.0),
        Triple("One Outs", "One Outs 001", 1.0),
        Triple("The Sister of the Woods with a Thousand Young", "The 1st Night", 1.0),
        Triple("The Sister of the Woods with a Thousand Young", "The 2nd Night", 2.0),
        Triple("The Sister of the Woods with a Thousand Young", "The 3rd Night", 3.0),
        Triple("The Sister of the Woods with a Thousand Young", "The 4th Night", 4.0),
        Triple("", "Chapter 1.5 Part I", 1.5),
        Triple("", "Chapter 1.5 Part II", 1.5),
        Triple("", "Chapter 12 Part 3", 12.3),
        Triple("", "Vol.2 Chapter 7 - Part IV", 7.4),
        Triple("", "Part 3", 3.0),
        Triple("Mokushiroku Alice", "Mokushiroku Alice Vol.3", -1.0),
        Triple("Mokushiroku Alice", "Vol.3 12", 12.0),
        Triple("", "Vol-3 Chapter 2", 2.0),
        Triple("", "Mob's 100", 100.0),
        Triple("", "Vol.2 Ch.5", 5.0),
        Triple("", "Vol.2 Ch.3", 3.0),
        Triple("", "Ch.4", 4.0),
        Triple("", "Chapter 5 Part 3", 5.3),
      )
    for ((title, name, number) in names) assertEquals(number, numberOf(title, name), name)
  }

  @Test
  fun theNumberTheSourceGaveIsKept() {
    assertEquals(7.0, numberOf("", "Vol.1 Chapter 3", 7.0))
    assertEquals(-2.0, numberOf("", "Chapter 3", -2.0))
    assertEquals(2.0, numberOf("", "Chapter 2", -1.0))
    assertEquals(-1.0, numberOf("", "Foo", -1.0))
    assertEquals(
      listOf(ChapterNumbering("1", "7"), ChapterNumbering(null, "2")),
      parseChapterNumbers("", listOf(chapter("Vol.1 Chapter 3", 7.0), chapter("Chapter 2", -1.0))),
    )
  }

  @Test
  fun aLetterCountsAsTenths() {
    val texts = mapOf("12" to 12.0, "10.5" to 10.5, "19a" to 19.1, "19i" to 19.9, "1.5a" to 1.5, "-2" to -2.0)
    for ((text, number) in texts) assertEquals(number, toDouble(text), text)
  }

  @Test
  fun basicChPrefix() {
    numbers("Mokushiroku Alice", n("Mokushiroku Alice Vol.1 Ch.4: Misrepresentation", "1", "4"))
  }

  @Test
  fun basicChPrefixWithSpaceAfterPeriod() {
    numbers("Mokushiroku Alice", n("Mokushiroku Alice Vol. 1 Ch. 4: Misrepresentation", "1", "4"))
  }

  @Test
  fun basicChPrefixWithDecimal() {
    numbers("Mokushiroku Alice", n("Mokushiroku Alice Vol.1 Ch.4.1: Misrepresentation", "1", "4.1"))
    numbers("Mokushiroku Alice", n("Mokushiroku Alice Vol.1 Ch.4.4: Misrepresentation", "1", "4.4"))
  }

  @Test
  fun basicChPrefixWithAlphaPostfix() {
    numbers("Mokushiroku Alice", n("Mokushiroku Alice Vol.1 Ch.4.a: Misrepresentation", "1", "4a"))
    numbers("Mokushiroku Alice", n("Mokushiroku Alice Vol.1 Ch.4.b: Misrepresentation", "1", "4b"))
    numbers("Mokushiroku Alice", n("Mokushiroku Alice Vol.1 Ch.4.extra: Misrepresentation", "1", "4.99"))
  }

  @Test
  fun nameContainingOneNumber() {
    numbers("Bleach", n("Bleach 567 Down With Snowwhite", null, "567"))
  }

  @Test
  fun nameContainingOneNumberAndDecimal() {
    numbers("Bleach", n("Bleach 567.1 Down With Snowwhite", null, "567.1"))
    numbers("Bleach", n("Bleach 567.4 Down With Snowwhite", null, "567.4"))
  }

  @Test
  fun nameContainingOneNumberAndAlpha() {
    numbers("Bleach", n("Bleach 567.a Down With Snowwhite", null, "567a"))
    numbers("Bleach", n("Bleach 567.b Down With Snowwhite", null, "567b"))
    numbers("Bleach", n("Bleach 567.extra Down With Snowwhite", null, "567.99"))
  }

  @Test
  fun chapterContainingMangaTitleAndNumber() {
    numbers("Solanin", n("Solanin 028 Vol. 2", "2", "28"))
  }

  @Test
  fun chapterContainingMangaTitleAndNumberDecimal() {
    numbers("Solanin", n("Solanin 028.1 Vol. 2", "2", "28.1"))
    numbers("Solanin", n("Solanin 028.4 Vol. 2", "2", "28.4"))
  }

  @Test
  fun chapterContainingMangaTitleAndNumberAlpha() {
    numbers("Solanin", n("Solanin 028.a Vol. 2", "2", "28a"))
    numbers("Solanin", n("Solanin 028.b Vol. 2", "2", "28b"))
    numbers("Solanin", n("Solanin 028.extra Vol. 2", "2", "28.99"))
  }

  @Test
  fun extremeCase() {
    numbers("Onepunch-Man", n("Onepunch-Man Punch Ver002 028", null, "28"))
  }

  @Test
  fun extremeCaseWithDecimal() {
    numbers("Onepunch-Man", n("Onepunch-Man Punch Ver002 028.1", null, "28.1"))
    numbers("Onepunch-Man", n("Onepunch-Man Punch Ver002 028.4", null, "28.4"))
  }

  @Test
  fun extremeCaseWithAlpha() {
    numbers("Onepunch-Man", n("Onepunch-Man Punch Ver002 028.a", null, "28a"))
    numbers("Onepunch-Man", n("Onepunch-Man Punch Ver002 028.b", null, "28b"))
    numbers("Onepunch-Man", n("Onepunch-Man Punch Ver002 028.extra", null, "28.99"))
  }

  @Test
  fun chapterContainingDotV2() {
    numbers("random", n("Vol.1 Ch.5v.2: Alones", "1", "5"))
  }

  @Test
  fun numberInMangaTitle() {
    numbers("Ayame 14", n("Ayame 14 1 - The summer of 14", null, "1"))
  }

  @Test
  fun spaceBetweenChX() {
    numbers("Mokushiroku Alice", n("Mokushiroku Alice Vol.1 Ch. 4: Misrepresentation", "1", "4"))
  }

  @Test
  fun chapterTitleWithChSubstring() {
    numbers("Ayame 14", n("Vol.1 Ch.1: March 25 (First Day Cohabiting)", "1", "1"))
  }

  @Test
  fun chapterContainingMultipleZeros() {
    numbers("random", n("Vol.001 Ch.003: Kaguya Doesn't Know Much", "1", "3"))
  }

  @Test
  fun chapterWithVersionBeforeNumber() {
    numbers("Onepunch-Man", n("Onepunch-Man Punch Ver002 086 : Creeping Darkness [3]", null, "86"))
  }

  @Test
  fun versionAttachedToChapterNumber() {
    numbers("Ansatsu Kyoushitsu", n("Ansatsu Kyoushitsu 011v002: Assembly Time", null, "11"))
  }

  @Test
  fun numberAfterMangaTitleWithChapterInChapterTitleCase() {
    numbers("Tokyo ESP", n("Tokyo ESP 027: Part 002: Chapter 001", null, "27b"))
  }

  @Test
  fun numberAfterUnwantedTag() {
    numbers("One-punch Man", n("Mag Version 195.5", null, "195.5"))
  }

  @Test
  fun unparseableChapter() {
    numbers("random", n("Foo", null, null))
  }

  @Test
  fun chapterWithTimeInTitle() {
    numbers("random", n("Fairy Tail 404: 00:00", null, "404"))
  }

  @Test
  fun chapterWithAlphaWithoutDot() {
    numbers("random", n("Asu No Yoichi 19a", null, "19a"))
  }

  @Test
  fun chapterTitleContainingExtraAndVol() {
    numbers("Fairy Tail", n("Fairy Tail 404.extravol002", null, "404.99"))
    numbers("Fairy Tail", n("Fairy Tail 404 extravol002", null, "404.99"))
  }

  @Test
  fun chapterTitleContainingOmakeJapaneseExtraAndVol() {
    numbers("Fairy Tail", n("Fairy Tail 404.omakevol002", null, "404.98"))
    numbers("Fairy Tail", n("Fairy Tail 404 omakevol002", null, "404.98"))
  }

  @Test
  fun chapterTitleContainingSpecialAndVol() {
    numbers("Fairy Tail", n("Fairy Tail 404.specialvol002", null, "404.97"))
    numbers("Fairy Tail", n("Fairy Tail 404 specialvol002", null, "404.97"))
  }

  @Test
  fun chapterTitleContainingCommas() {
    numbers("One Piece", n("One Piece 300,a", null, "300a"))
    numbers("One Piece", n("One Piece Ch,123,extra", null, "123.99"))
    numbers("One Piece", n("One Piece the sunny, goes swimming 024,005", null, "24.005"))
  }

  @Test
  fun chapterTitleContainingHyphens() {
    numbers("Solo Leveling", n("ch 122-a", null, "122a"))
    numbers("Solo Leveling", n("Solo Leveling Ch.123-extra", null, "123.99"))
    numbers("Solo Leveling", n("Solo Leveling, 024-005", null, "24.005"))
    numbers("Solo Leveling", n("Ch.191-200 Read Online", null, "191.2"))
  }

  @Test
  fun chaptersContainingSeason() {
    numbers("D.I.C.E", n("D.I.C.E[Season 001] Ep. 007", "1", "7"))
  }

  @Test
  fun chaptersInFormatSxChapterXx() {
    numbers("The Gamer", n("S3 - Chapter 20", "3", "20"))
  }

  @Test
  fun chaptersEndingWithS() {
    numbers("One Outs", n("One Outs 001", null, "1"))
  }

  @Test
  fun chaptersContainingOrdinals() {
    numbers("The Sister of the Woods with a Thousand Young", n("The 1st Night", null, "1"))
    numbers("The Sister of the Woods with a Thousand Young", n("The 2nd Night", null, "2"))
    numbers("The Sister of the Woods with a Thousand Young", n("The 3rd Night", null, "3"))
    numbers("The Sister of the Woods with a Thousand Young", n("The 4th Night", null, "4"))
  }

  @Test
  fun partsAreLetters() {
    numbers("", n("Chapter 1.5 Part I", null, "1.5a"))
    numbers("", n("Chapter 1.5 Part II", null, "1.5b"))
    numbers("", n("Chapter 12 Part 3", null, "12c"))
    numbers("", n("Vol.2 Chapter 7 - Part IV", "2", "7d"))
    numbers("", n("Part 3", null, "3"))
  }

  @Test
  fun volumeIsNotTakenAsTheChapterNumber() {
    numbers("Mokushiroku Alice", n("Mokushiroku Alice Vol.3", "3", null))
    numbers("Mokushiroku Alice", n("Vol.3 12", "3", "12"))
  }

  @Test
  fun seasonsAreVolumes() {
    numbers("", n("Vol-3 Chapter 2", "3", "2"))
    numbers("", n("Mob's 100", null, "100"))
  }

  @Test
  fun volumesAreOnlyTakenFromTheName() {
    numbers("", n("Vol.2 Ch.5", "2", "5"), n("Ch.4", null, "4"), n("Vol.2 Ch.3", "2", "3"))
  }

  @Test
  fun numbersEverySimilarNameSharesAreIgnored() {
    numbers("", n("Group 2 Chapter 387", null, "387"), n("Group 2 Chapter 386", null, "386"), n("Group 2 Chapter 385", null, "385"))
  }

  @Test
  fun sharedNumbersAfterAChapterPrefixAreKept() {
    numbers("", n("Chapter 5 Part 3", null, "5c"), n("Chapter 5 Part 2", null, "5b"), n("Chapter 5 Part 1", null, "5a"))
  }

  @Test
  fun chaptersWithoutANumberFillTheMissingWholeNumbers() {
    numbers("", n("Chapter 4", null, "4"), n("The Return", null, "3"), n("Chapter 2", null, "2"))
    numbers("", n("Chapter 5", null, "5"), n("Rain", null, "4"), n("Snow", null, "3"), n("Chapter 2", null, "2"))
  }

  @Test
  fun chaptersWithoutANumberGoBetweenTheChaptersAroundThem() {
    numbers("", n("Chapter 11", null, "11"), n("Bonus: Beach Episode", null, "10.5"), n("Chapter 10", null, "10"))
    numbers("", n("Chapter 13", null, "13"), n("Intermission", null, "10.5"), n("Chapter 10", null, "10"))
    numbers("", n("Chapter 11", null, "11"), n("Rain", null, "10.6"), n("Snow", null, "10.5"), n("Chapter 10", null, "10"))
    numbers("", n("Chapter 4", null, "4"), n("Side Story", null, "2.5"), n("Chapter 2", null, "2"))
    numbers("", n("Chapter 3", null, "3"), n("Extra", null, "2.6"), n("Chapter 2.5", null, "2.5"))
    numbers("", n("Chapter 3", null, "3"), n("Extra", null, "2.95"), n("Chapter 2.9", null, "2.9"))
  }

  @Test
  fun chaptersWithoutANumberAtTheEnds() {
    numbers("", n("Afterword", null, "100.5"), n("Chapter 100", null, "100"))
    numbers("", n("Hiatus Announcement", null, null), n("Chapter 100", null, "100"))
    numbers("", n("Chapter 1", null, "1"), n("Prologue", null, "0"))
    numbers("", n("Chapter 1", null, "1"), n("Character Profiles", null, null))
  }

  @Test
  fun aPrologueBeforeChaptersInVolumesIsInVolume0() {
    numbers("", n("Vol.1 Ch.1", "1", "1"), n("Prologue", "0", "0"))
    numbers("", n("Vol.1 Ch.1", "1", "1"), n("Vol.2 Prologue", "2", "0"))
  }

  @Test
  fun chaptersWithoutANumberAreOnlyNumberedWithinAVolume() {
    numbers("", n("Vol.1 Ch.3", "1", "3"), n("Rain", null, "2"), n("Vol.1 Ch.1", "1", "1"))
    numbers("", n("Vol.2 Ch.3", "2", "3"), n("Rain", null, null), n("Vol.1 Ch.1", "1", "1"))
    numbers("", n("Vol.2 Ch.3", "2", "3"), n("Vol.2 Rain", "2", null), n("Ch.1", null, "1"))
    numbers("", n("Vol.2 Ch.3", "2", "3"), n("Vol.1 Rain", "1", null), n("Vol.2 Ch.1", "2", "1"))
    numbers("", n("Extra", null, "10.5"), n("Vol.2 Ch.10", "2", "10"))
    numbers("", n("Vol.2 Extra", "2", "10.5"), n("Vol.2 Ch.10", "2", "10"))
    numbers("", n("Vol.3 Extra", "3", null), n("Vol.2 Ch.10", "2", "10"))
  }

  @Test
  fun ignoresASharedSeasonOrTitleNumberTheOldReadingTook() {
    numbers("", n("Temporada 2 Capítulo 5", null, "5"), n("Temporada 2 Capítulo 4", null, "4"), n("Temporada 2 Capítulo 3", null, "3"))
    numbers("Kaiju No. 8", n("Kaiju No.8 Chapter 100", null, "100"), n("Kaiju No.8 Chapter 99", null, "99"), n("Kaiju No.8 Chapter 98", null, "98"))
  }

  @Test
  fun rowsKeepTheOrderAndTheWordsOfTheSource() {
    val rows =
      toChapters(listOf(chapter("Ch.2 - Hello", 2.0, "/b", scanlator = "A"), chapter("Ch.1", 1.0, "/a")), "")
    assertEquals(listOf("/b", "/a"), rows.map { it.id })
    assertEquals(listOf(2.0, 1.0), rows.map { it.number })
    assertEquals("Ch.2 - Hello", rows[0].title)
    assertEquals(listOf("A", null), rows.map { it.scanlator })
  }

  @Test
  fun rowsAreNumberedOverTheWholeList() {
    val names = listOf("Group 2 Chapter 11", "Bonus", "Group 2 Chapter 10", "Group 2 Chapter 9", "Prologue")
    assertEquals(listOf(11.0, 10.5, 10.0, 9.0, 0.0), toChapters(names.map { chapter(it, -1.0) }, "").map { it.number })
    assertEquals(1.0, toChapters(listOf(chapter("Ayame 14 1", -1.0)), "Ayame 14").single().number)
    assertEquals(-1.0, toChapters(listOf(chapter("Oneshot", -1.0)), "").single().number)
  }

  @Test
  fun aRepeatedUrlKeepsItsFirstChapterAndCountsOnce() {
    val rows =
      toChapters(
        listOf(
          chapter("Group 2 Chapter 3", -1.0, "/3"),
          chapter("Group 2 Chapter 2", -1.0, "/2"),
          chapter("Group 2 Chapter 9", -1.0, "/2"),
        ),
        "",
      )
    assertEquals(listOf("/3" to 2.0, "/2" to 2.0), rows.map { it.id to it.number })
  }

  @Test
  fun floatNoiseFromTheSourceIsDropped() =
    assertEquals(10.1, toChapters(listOf(chapter(number = 10.100000381469727)), "").single().number)

  @Test
  fun aSourceWithNoDateGivesNone() {
    assertEquals("", toChapters(listOf(chapter()), "").single().date)
    // Noon in UTC: the same day almost everywhere.
    assertEquals("Sep 12, 2025", toChapters(listOf(chapter(dateUpload = 1_757_678_400_000)), "").single().date)
  }

  @Test
  fun readGoesUpToTheProgress() {
    assertTrue(isRead(13, 13.0))
    assertTrue(isRead(13, 12.5))
    assertFalse(isRead(13, 14.0))
    assertFalse(isRead(12, 12.5))
    assertFalse(isRead(0, 0.0))
    assertTrue(isRead(1, 0.0), "chapter 0, once started")
    assertFalse(isRead(5, -1.0), "no number")
  }

  /** Names are a third party's text. */
  @Test
  fun hostileNamesAndLongListsEndSoon() {
    val hostile = listOf("9".repeat(20_000), "ch.".repeat(10_000), "vol ".repeat(10_000), " ".repeat(20_000) + "x", "1.".repeat(10_000))
    val took = measureTime {
      for (name in hostile) numberOf("", name)
      assertEquals(3_000, toChapters(List(3_000) { chapter("Vol.1 Chapter ${3_000 - it}: Name", -1.0) }, "Name").size)
    }
    assertTrue(took < 5.seconds, "$took")
  }

  private val seasons =
    listOf("Notice" to -1.0, "121" to 121.0, "100.1" to 100.1, "82" to 82.0, "81.5" to 81.5, "81" to 81.0, "1" to 1.0)
      .map { (name, number) -> chapter(name, number) }

  private fun counted(offset: Int, end: Int? = null) = toChapters(seasons, "").inSeason(Count(offset, end))

  @Test
  fun aPageThatNumbersOnIsNumberedAsAniListDoes() {
    val rows = counted(81)
    assertEquals(listOf(-1.0, 40.0, 19.1, 1.0, -1.0, -1.0, -1.0), rows.map { it.number })
    assertEquals(listOf("81.5", "81", "1"), rows.filter { it.part == SeasonPart.Earlier }.map { it.title })
    assertEquals(toChapters(seasons, ""), counted(0), "nothing taken off, nothing changes")
  }

  @Test
  fun whatIsPastTheEndIsTheSequels() {
    val first = counted(0, end = 81)
    assertEquals(listOf(-1.0, -1.0, -1.0, -1.0, 81.5, 81.0, 1.0), first.map { it.number })
    assertEquals(listOf(121.0, 100.1, 82.0), first.filter { it.part == SeasonPart.Next }.map { it.beyond })
    // A second season of 20 after 81: 121 is its 40.
    val second = counted(81, end = 20)
    assertEquals(listOf(-1.0, -1.0, 19.1, 1.0, -1.0, -1.0, -1.0), second.map { it.number })
    assertEquals(listOf(40.0), second.filter { it.part == SeasonPart.Next }.map { it.beyond })
  }

  @Test
  fun aPageWithNothingOfThisSeasonIsThePrequels() {
    assertFalse(counted(81).onlyPrequel())
    assertTrue(counted(121).onlyPrequel())
    assertFalse(counted(0).onlyPrequel())
  }

  @Test
  fun aSourcesNegativeStaysWithAnOffset() {
    assertEquals(-2.0, toChapters(listOf(chapter("Notice", -2.0)), "").inSeason(Count(81)).single().number)
  }
}
