package com.anipoex.shared.downloads

import com.anipoex.shared.extensions.Chapter
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val URL = "https://example.org/c/12"

class NamesTest {
  private fun path(name: String, number: Double = 12.0, title: String = "Title", source: String = "Source A") =
    chapterPath(21, title, "1234", source, Chapter(URL, name, number))

  @Test
  fun theHashIsTheExpoApps() {
    assertEquals("bf5d1a08", chapterHash(URL))
    assertEquals("cca287ad", chapterHash("/capítulo/ñ-1"))
    assertEquals("2d2ab1cd", chapterHash("/c/😀"))
    assertEquals("03d29841", chapterHash("/c/10"))
  }

  @Test
  fun aPathIsTheExpoApps() {
    assertEquals("downloads/Title [21]/Source A [1234]/Chapter 12 [bf5d1a08].cbz", path("Chapter 12"))
    assertEquals("downloads/Title [21]/Source A [1234]/Chapter 12.5 [bf5d1a08].cbz", path("", 12.5))
    assertEquals("downloads/Title [21]/Source A [1234]/Chapter [bf5d1a08].cbz", path("", -1.0))
    assertEquals("downloads/Manga [21]/Source [1234]/x [bf5d1a08].cbz", path("x", title = "?", source = "*"))
  }

  @Test
  fun forbiddenCharactersGo() {
    assertEquals("abc", safeName("a/b:c*?", "x"))
    assertEquals("Chapter 3", safeName("...", "Chapter 3"))
    assertEquals("A", safeName("A. ", "x"))
    assertEquals("a b", safeName("a\u0000 \n  b\u007f", "x"))
  }

  @Test
  fun aLongNameIsCutBetweenLetters() {
    assertEquals(120, safeName("a".repeat(300), "x").length)
    assertEquals("a".repeat(119), safeName("a".repeat(119) + "😀", "x"))
    assertEquals("あ".repeat(66), safeName("あ".repeat(120), "x"))
  }

  @Test
  fun theIdIsInTheLastBrackets() {
    assertEquals("a1b2c3d4", idOf("Cap. 12 [vol 2] [a1b2c3d4].cbz"))
    assertEquals("a1b2c3d4", idOf("Cap. 12 [a1b2c3d4] (1).cbz"))
    assertNull(idOf("notes.txt"))
    // A title can open one and never close it.
    assertEquals("21", idOf("Title [Official [21]"))
  }

  @Test
  fun onlyTheAppsOwnLayoutIsADownload() {
    assertTrue(isDownload("downloads/Title [21]/Source A [1234]/Ch 1 [a1b2c3d4].cbz"))
    assertTrue(isDownload("downloads/Title [local_abc]/Source A [1234]/Ch 1 [a1b2c3d4].CBZ"))
    for (path in listOf(
      "downloads/Some comic.cbz",
      "downloads/x/y.cbz",
      "downloads/Title [21]/Ch 1 [a1b2c3d4].cbz",
      "downloads/Title/Source A [1234]/Ch 1 [a1b2c3d4].cbz",
      "downloads/Title [21]/Source A/Ch 1 [a1b2c3d4].cbz",
      "downloads/Title [21]/Source A [1234]/Ch 1 [vol 2].cbz",
      "downloads/Title [21]/Source A [1234]/Ch 1 [a1b2c3d4].zip",
      "downloads/Title [21]/Source A [1234]/x/Ch 1 [a1b2c3d4].cbz",
      "other/Title [21]/Source A [1234]/Ch 1 [a1b2c3d4].cbz",
    )) assertFalse(isDownload(path), path)
  }

  @Test
  fun pagesSortByName() {
    assertEquals("001", pageName(0, 9))
    assertEquals("0001", pageName(0, 1500))
    assertEquals("1000", pageName(999, 1500))
  }

  @Test
  fun comicInfoEscapes() {
    val chapter = Chapter("https://example.org/c/1?a=1&b=2", "Chapter 1", 1.5, "Group A")
    val xml = comicInfo("Tom & \"Jerry's\" <Show>", chapter)
    assertTrue(xml.startsWith("<?xml version=\"1.0\" encoding=\"utf-8\"?>"))
    for (tag in listOf(
      "<Series>Tom &amp; &quot;Jerry&apos;s&quot; &lt;Show&gt;</Series>",
      "<Number>1.5</Number>",
      "<Title>Chapter 1</Title>",
      "<ScanInformation>Group A</ScanInformation>",
      "<Web>https://example.org/c/1?a=1&amp;b=2</Web>",
    )) assertTrue(tag in xml, tag)
    val bare = comicInfo("T", Chapter(URL, "Extra"))
    assertFalse("Number" in bare || "ScanInformation" in bare)
  }
}
