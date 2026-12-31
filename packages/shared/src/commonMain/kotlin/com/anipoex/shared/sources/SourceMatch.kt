package com.anipoex.shared.sources

import com.anipoex.shared.detail.TitleRow
import com.anipoex.shared.extensions.SourceManga
import com.anipoex.shared.library.decomposed
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.put

private val json = Json { ignoreUnknownKeys = true }

/** The user wants none, unlike a manga that never had one. */
internal val DESELECTED = buildJsonObject { put("deselected", true) }

/**
 * The chosen source and its answer: [manga] is null while its search is
 * [pending], and when it found nothing.
 */
internal data class SourceMatch(
  val sourceId: String,
  val manga: SourceManga? = null,
  val pending: Boolean = manga == null,
  /** Chosen by a scan, which may change it. */
  val auto: Boolean = false,
) {
  /** The Expo app's shape, which it syncs: no `manga` is pending, a null one is no match. */
  fun toJson() = buildJsonObject {
    put("sourceId", sourceId)
    if (!pending) put("manga", manga?.let { json.encodeToJsonElement(it) } ?: JsonNull)
    if (auto) put("auto", true)
  }
}

/** Null for anything else: the first builds kept a bare source id. */
internal fun readMatch(value: JsonElement?): SourceMatch? {
  val stored = value as? JsonObject ?: return null
  val source = (stored["sourceId"] as? JsonPrimitive)?.takeIf { it.isString } ?: return null
  val manga =
    when (val page = stored["manga"]) {
      null, JsonNull -> null
      else -> page(page) ?: return null
    }
  return SourceMatch(source.content, manga, "manga" !in stored, (stored["auto"] as? JsonPrimitive)?.booleanOrNull == true)
}

private fun page(value: JsonElement): SourceManga? {
  val texts = listOf("url", "title").map { (value as? JsonObject)?.get(it) as? JsonPrimitive }
  if (texts.any { it?.isString != true }) return null
  return try {
    json.decodeFromJsonElement<SourceManga>(value)
  } catch (_: IllegalArgumentException) {
    null
  }
}

private val ACCENTS = Regex("[\\u0300-\\u036f]")
private val APOSTROPHES = Regex("['’ʼ`]")
// The marks left turn a kana into another, and here they are still apart from it.
private val NOT_LETTERS = Regex("[^\\p{L}\\p{N}\\p{M}]+")

/** Apostrophes join their word: "Ren'ai" is "renai". */
internal fun normalized(title: String) =
  title.lowercase().decomposed().replace(ACCENTS, "").replace(APOSTROPHES, "").replace(NOT_LETTERS, " ").trim()

private val LONG_O = Regex("o[ou]")

/** Without spaces and romaji long vowels too: "Zunōsen" is "Zunousen". */
private fun titleKey(title: String) = normalized(title).replace(" ", "").replace(LONG_O, "o").replace("uu", "u")

private val TAG = Regex("[(\\[]([^)\\]]*)[)\\]]")

// Any other tag can name another work: "One-punch Man (ONE)" is the webcomic.
private val EDITION = setOf("official", "colored", "coloured", "remake")

private fun withoutEdition(title: String) =
  title.replace(TAG) { tag -> if (normalized(tag.groupValues[1]).split(" ").all { it in EDITION }) " " else tag.value }

/** Never a near match, which would take "Monsters" for "Monster". */
internal fun pickMatch(results: List<SourceManga>, titles: List<String>): SourceManga? {
  val wanted = titles.map(::titleKey).toSet() - ""
  return results.find { titleKey(it.title) in wanted } ?: results.find { titleKey(withoutEdition(it.title)) in wanted }
}

// A suggestion only: sequels and spin-offs reach it too.
private const val SIMILAR = 0.7

/** The letter pairs of a title, each with how many times it comes. */
private fun pairs(title: String) = normalized(title).replace(" ", "").zipWithNext().groupingBy { it }.eachCount()

/** Sørensen–Dice, from 0 to 1. */
private fun likeness(one: Map<Pair<Char, Char>, Int>, other: Map<Pair<Char, Char>, Int>): Double {
  val shared = one.entries.sumOf { (pair, count) -> minOf(count, other[pair] ?: 0) }
  return 2.0 * shared / (one.values.sum() + other.values.sum()).coerceAtLeast(1)
}

/** The closest to a title when none equals one; null when none comes near. */
internal fun bestSimilar(results: List<SourceManga>, titles: List<String>): SourceManga? {
  if (pickMatch(results, titles) != null) return null
  val known = titles.map(::pairs)
  return results
    .map { result -> result to pairs(result.title).let { own -> known.maxOfOrNull { likeness(own, it) } ?: 0.0 } }
    .filter { it.second >= SIMILAR }
    .maxByOrNull { it.second }
    ?.first
}

/**
 * [search] is what to ask a source for, in order; [all], what counts as the
 * manga. Those of the [prequel], whose page may carry it, are the last resort.
 */
internal class Titles(val search: List<String>, val all: List<String>, val prequel: Titles? = null) {
  /** [all], each once. */
  val each
    get() = all.each()
}

private fun List<String>.each() = filter { normalized(it).isNotEmpty() }.distinctBy(::normalized)

// Each can wait the whole timeout.
private const val MAX_QUERIES = 5
private const val PREQUEL_QUERIES = 2

/** [taught] are the names its pages chosen by hand have, often one AniList doesn't know. */
internal fun searchTitles(
  rows: List<TitleRow>,
  taught: List<String> = emptyList(),
  prequels: List<String> = emptyList(),
): Titles {
  fun named(label: String) = rows.find { it.label == label }?.title
  val main = listOfNotNull(named("Romaji"), named("English")).ifEmpty { rows.take(1).map { it.title } }
  val synonyms = rows.filter { it.label == "Also known as" && isLatin(it.title) }.map { it.title }
  val subtitles = (main + synonyms).mapNotNull(::subtitle)
  val search = (main + subtitles + taught.filter(::isLatin) + synonyms).each()
  val prequel = Titles(prequels.filter(::isLatin).each().take(PREQUEL_QUERIES), prequels)
  return Titles(search.take(MAX_QUERIES), rows.map { it.title } + subtitles + taught, prequel)
}

/** Some sources list a manga by it. One of a single word is often a sequel's. */
private fun subtitle(title: String) =
  title.substringAfter(':', "").trim().takeIf { normalized(it).split(" ").size >= 2 }

/** Sources search Latin text; other scripts rarely find any. */
private fun isLatin(title: String) = title.all { !it.isLetter() || it < '\u0250' || it in '\u1e00'..'\u1eff' }
