package com.anipoex.shared.downloads

import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.sources.numberText

/** In the folder the user picks: what else it holds isn't the app's. */
internal const val DOWNLOADS = "downloads"

private const val MAX_NAME = 120
/** Android's disks take 255, with the id and the ending. */
private const val MAX_BYTES = 200
private const val FORBIDDEN = "/\\:*?\"<>|"
private val SPACES = Regex("\\s+")
private val ID = Regex("\\[([^\\[\\]]*)\\]")
private val HASH = Regex("[0-9a-f]{8}")

/** FNV-1a, as the Expo app names its files: a renamed chapter is still the same one. */
internal fun chapterHash(url: String): String {
  var hash = 0x811c9dc5u
  for (char in url) hash = (hash xor char.code.toUInt()) * 0x01000193u
  return hash.toString(16).padStart(8, '0')
}

/** One that every system and cloud accepts. */
internal fun safeName(name: String, fallback: String): String {
  fun String.ended() = trimEnd('.', ' ')
  var safe = name.filter { it !in FORBIDDEN && it.code > 0x1f && it.code != 0x7f }.replace(SPACES, " ").trim().ended()
  while (safe.length > MAX_NAME || safe.encodeToByteArray().size > MAX_BYTES) {
    safe = safe.dropLast(if (safe.last().isLowSurrogate()) 2 else 1)
  }
  return safe.ended().ifEmpty { fallback }
}

/** The Expo app's, which can share the folder. */
internal fun chapterPath(manga: Int, title: String, source: String, sourceName: String, chapter: Chapter): String {
  val unnamed = if (chapter.number >= 0) "Chapter ${numberText(chapter.number)}" else "Chapter"
  return listOf(
    DOWNLOADS,
    "${safeName(title, "Manga")} [$manga]",
    "${safeName(sourceName, "Source")} [$source]",
    "${safeName(chapter.name, unnamed)} [${chapterHash(chapter.url)}].cbz",
  ).joinToString("/")
}

/** Each folder and file is found by it, so the user can rename the rest. */
internal fun idOf(name: String): String? = ID.findAll(name).lastOrNull()?.groupValues?.get(1)

/**
 * The app's layout and nothing else: on a disk that ignores case, the user's
 * own `Downloads` is the same folder.
 */
internal fun isDownload(path: String): Boolean {
  val parts = path.split("/")
  return parts.size == 4 &&
    parts[0] == DOWNLOADS &&
    !idOf(parts[1]).isNullOrEmpty() &&
    !idOf(parts[2]).isNullOrEmpty() &&
    parts[3].endsWith(".cbz", ignoreCase = true) &&
    HASH.matches(idOf(parts[3]).orEmpty())
}

/** From 1, with zeros so that they sort. */
internal fun pageName(index: Int, count: Int) = "${index + 1}".padStart(maxOf(3, "$count".length), '0')
