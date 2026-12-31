package com.anipoex.shared.downloads

import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.sources.numberText

private val ENTITIES = mapOf('&' to "&amp;", '<' to "&lt;", '>' to "&gt;", '"' to "&quot;", '\'' to "&apos;")

/** The chapter's `ComicInfo.xml`, as Mihon writes it into a CBZ. */
internal fun comicInfo(title: String, chapter: Chapter): String {
  fun tag(name: String, value: String) =
    "  <$name>${value.toCharArray().joinToString("") { ENTITIES[it] ?: "$it" }}</$name>"
  return listOfNotNull(
    "<?xml version=\"1.0\" encoding=\"utf-8\"?>",
    "<ComicInfo>",
    tag("Series", title),
    if (chapter.number >= 0) tag("Number", numberText(chapter.number)) else null,
    tag("Title", chapter.name),
    chapter.scanlator?.let { tag("ScanInformation", it) },
    tag("Web", chapter.url),
    "</ComicInfo>",
  ).joinToString("\n")
}
