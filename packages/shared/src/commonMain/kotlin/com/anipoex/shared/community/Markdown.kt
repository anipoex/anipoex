package com.anipoex.shared.community

data class Span(
  val text: String,
  val bold: Boolean = false,
  val italic: Boolean = false,
  val strike: Boolean = false,
  val spoiler: Boolean = false,
  val link: String? = null,
)

/** A line of a comment. */
sealed interface Block {
  data class Text(val spans: List<Span>, val quote: Boolean = false) : Block

  data class Image(val url: String, val spoiler: Boolean = false) : Block
}

private class Match(val range: IntRange, val inner: String, val style: (Span) -> Span)

private fun interface Rule {
  fun find(text: String, from: Int): Match?
}

/** The limit keeps a line full of unclosed links from freezing the app. */
private const val URL = """https?://[^)\s]{1,2000}+"""
private val LINK = Regex("""\[([^\[\]]+)\]\(($URL)\)""")

/**
 * Not one pattern for both ends: with no [close] left, it would look for one
 * again from each opening, and a long line would freeze the app.
 */
private fun run(open: String, close: String = open, style: (Span) -> Span): Rule {
  val opening = Regex(open)
  val closing = Regex(close)
  return Rule { text, from ->
    val start = opening.find(text, from)?.range ?: return@Rule null
    // At least one character between them.
    val end = closing.find(text, minOf(start.last + 2, text.length))?.range ?: return@Rule null
    Match(start.first..end.last, text.substring(start.last + 1, end.first), style)
  }
}

/** The earliest match wins; on a tie, the first rule. */
private val INLINE =
  listOf(
    Rule { text, from ->
      LINK.find(text, from)?.let { Match(it.range, it.groupValues[1]) { style -> style.copy(link = it.groupValues[2]) } }
    },
    run("""\*\*""") { it.copy(bold = true) },
    run("__") { it.copy(bold = true) },
    run("~~") { it.copy(strike = true) },
    run("""\*(?!\s)""", """\*""") { it.copy(italic = true) },
    run("""(?<!\w)_(?!\s)""", """_(?!\w)""") { it.copy(italic = true) },
  )

// Closed spoilers become these marks first: a lone `~!` ("kawaii~!") stays
// text, and `~~!~` can't close one early.
private const val OPEN = '\uE000'
private const val CLOSE = '\uE001'

private val LINE_BREAK = Regex("""<br\s*/?>""", RegexOption.IGNORE_CASE)
private val QUOTE = Regex("""^\s*>\s?(.*)$""")

// `img(url)`, `img220(url)` and `img50%(url)`.
private val IMAGE = Regex("""img\d*%?\(($URL)\)""", RegexOption.IGNORE_CASE)

/**
 * AniList's forum markdown, one block a line; a spoiler may span several. The
 * `~~~` that centers is dropped, and any markup it doesn't know stays as text.
 */
internal fun parseMarkdown(markdown: String): List<Block> {
  val marked = markSpoilers(markdown.replace(LINE_BREAK, "\n").replace("~~~", ""))
  return Parser().apply { marked.lines().forEach(::line) }.blocks
}

private fun markSpoilers(text: String): String = buildString {
  var from = 0
  while (true) {
    val open = text.indexOf("~!", from)
    val close = if (open < 0) -1 else text.indexOf("!~", open + 2)
    if (close < 0) break
    append(text, from, open).append(OPEN).append(text, open + 2, close).append(CLOSE)
    from = close + 2
  }
  append(text, from, text.length)
}

private class Parser {
  val blocks = mutableListOf<Block>()
  private var spoiler = false

  fun line(raw: String) {
    val quote = QUOTE.find(raw)?.groupValues?.get(1)
    val line = quote ?: raw
    var from = 0
    for (image in IMAGE.findAll(line)) {
      text(line.substring(from, image.range.first), quote != null)
      blocks += Block.Image(image.groupValues[1], spoiler)
      from = image.range.last + 1
    }
    text(line.substring(from), quote != null)
  }

  private fun text(text: String, quote: Boolean) {
    val spans = spans(text, Span(""))
    if (spans.any { it.text.isNotBlank() }) blocks += Block.Text(spans, quote)
  }

  /**
   * Left to right, so a spoiler mark inside a bold run is met in order. Each
   * rule keeps its next match: searched anew each time, a long line hangs.
   */
  private fun spans(text: String, style: Span): List<Span> = buildList {
    val next = INLINE.map { it.find(text, 0) }.toMutableList()
    var from = 0
    while (true) {
      val match = next.filterNotNull().minByOrNull { it.range.first } ?: break
      addAll(plain(text.substring(from, match.range.first), style))
      addAll(spans(match.inner, match.style(style)))
      from = match.range.last + 1
      for (i in INLINE.indices) next[i]?.let { if (it.range.first < from) next[i] = INLINE[i].find(text, from) }
    }
    addAll(plain(text.substring(from), style))
  }

  private fun plain(text: String, style: Span): List<Span> = buildList {
    var from = 0
    fun flush(to: Int) {
      if (to > from) add(style.copy(text = text.substring(from, to), spoiler = spoiler))
      from = to + 1
    }
    text.forEachIndexed { at, char ->
      if (char == OPEN || char == CLOSE) {
        flush(at)
        spoiler = char == OPEN
      }
    }
    flush(text.length)
  }
}

internal val List<Block>.hasSpoiler
  get() = any {
    when (it) {
      is Block.Image -> it.spoiler
      is Block.Text -> it.spans.any(Span::spoiler)
    }
  }

/** Joined as sentences, without doubling a stop that a part already has. */
internal fun sentences(parts: List<String>): String =
  parts
    .map(String::trim)
    .filter(String::isNotEmpty)
    .fold("") { said, part -> if (said.isEmpty()) part else if (said.last() in STOPS) "$said $part" else "$said. $part" }

private val STOPS = setOf('.', '!', '?', '…', ':')
private const val HIDDEN = "Spoiler, hidden"

/** To draw: unless [revealed], each run of spoilers is the one word "Spoiler". */
fun Block.Text.shown(revealed: Boolean): List<Span> =
  if (revealed) spans
  else spans.mapIndexedNotNull { index, span ->
    if (!span.spoiler) span else if (spans.getOrNull(index - 1)?.spoiler == true) null else Span("Spoiler", spoiler = true)
  }

/** As a screen reader says it: a spoiler not [revealed] is only named. */
internal fun List<Block>.spoken(revealed: Boolean): String = sentences(
  map {
    when (it) {
      is Block.Image -> if (it.spoiler && !revealed) HIDDEN else "Image"
      is Block.Text -> spokenSpans(it.spans, revealed)
    }
  }
)

/** A hidden run is one placeholder, with a stop after it unless the text has one. */
private fun spokenSpans(spans: List<Span>, revealed: Boolean): String {
  val said = StringBuilder()
  var hidden = false
  for (span in spans) {
    if (span.spoiler && !revealed) {
      if (!hidden) said.append(HIDDEN)
      hidden = true
      continue
    }
    var text = span.text
    if (hidden && text.isNotBlank()) {
      hidden = false
      if (text.trimStart().first() !in STOPS + setOf(',', ';')) {
        while (said.last().isWhitespace()) said.deleteAt(said.length - 1)
        said.append(". ")
        text = text.trimStart()
      }
    }
    said.append(text)
  }
  return said.toString()
}

/** To copy: a spoiler not [revealed] stays hidden. */
internal fun List<Block>.plain(revealed: Boolean): String =
  joinToString("\n\n") { block ->
    when (block) {
      is Block.Image -> if (block.spoiler && !revealed) "[Spoiler]" else block.url
      is Block.Text -> {
        var hidden = false
        val text = block.spans.joinToString("") { span ->
          val hide = span.spoiler && !revealed
          (if (!hide) span.text else if (hidden) "" else "[Spoiler]").also { hidden = hide }
        }
        if (block.quote) "> $text" else text
      }
    }
  }

/** What a comment's menu can open: "Open link", "Open image 2". */
data class CommentLink(val label: String, val url: String)

internal fun List<Block>.links(revealed: Boolean): List<CommentLink> {
  fun labeled(label: String, urls: List<String>) =
    urls.distinct().mapIndexed { index, url -> CommentLink(if (index == 0) label else "$label ${index + 1}", url) }
  val spans = filterIsInstance<Block.Text>().flatMap { it.spans }.filter { revealed || !it.spoiler }
  val images = filterIsInstance<Block.Image>().filter { revealed || !it.spoiler }
  return labeled("Open link", spans.mapNotNull { it.link }) + labeled("Open image", images.map { it.url })
}
