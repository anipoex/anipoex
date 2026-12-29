package com.anipoex.shared.community

import kotlin.test.Test
import kotlin.test.assertEquals

private fun text(vararg spans: Span) = Block.Text(spans.toList())

class MarkdownTest {
  private fun assertParsed(markdown: String, vararg blocks: Block) = assertEquals(blocks.toList(), parseMarkdown(markdown))

  @Test
  fun stylesNest() =
    assertParsed(
      "a __b *c*__ ~~d~~ [e](https://example.com/e) snake_case_name",
      text(
        Span("a "),
        Span("b ", bold = true),
        Span("c", bold = true, italic = true),
        Span(" "),
        Span("d", strike = true),
        Span(" "),
        Span("e", link = "https://example.com/e"),
        Span(" snake_case_name"),
      ),
    )

  @Test
  fun aSpoilerMaySpanLines() =
    assertParsed(
      "a ~!b\nimg220(https://example.com/i.png)\nc!~ d",
      text(Span("a "), Span("b", spoiler = true)),
      Block.Image("https://example.com/i.png", spoiler = true),
      text(Span("c", spoiler = true), Span(" d")),
    )

  @Test
  fun aLoneMarkStaysText() {
    assertParsed("so cute~! anyway\nnext", text(Span("so cute~! anyway")), text(Span("next")))
    assertParsed("~!~~a~~!~ after", text(Span("a", strike = true, spoiler = true), Span(" after")))
  }

  @Test
  fun aSpoilerKeepsTheStyleAroundIt() =
    assertParsed(
      "**b ~!s!~ m**",
      text(Span("b ", bold = true), Span("s", bold = true, spoiler = true), Span(" m", bold = true)),
    )

  @Test
  fun anImageSplitsItsLine() =
    assertParsed(
      "> q<br>x img50%(https://example.com/i.png) y",
      Block.Text(listOf(Span("q")), quote = true),
      text(Span("x ")),
      Block.Image("https://example.com/i.png"),
      text(Span(" y")),
    )

  @Test
  fun whatItDoesNotKnowStaysText() = assertParsed("~~~center~~~ youtube(id)", text(Span("center youtube(id)")))

  @Test
  fun aScreenReaderKeepsSpoilersHidden() {
    fun spoken(markdown: String, revealed: Boolean = false) = parseMarkdown(markdown).spoken(revealed)
    assertEquals("It was Spoiler, hidden. all along", spoken("It was ~!the **sister**!~ all along"))
    assertEquals("It was the sister all along", spoken("It was ~!the **sister**!~ all along", revealed = true))
    assertEquals("It was Spoiler, hidden, sadly", spoken("It was ~!him!~, sadly"))
    assertEquals("Spoiler, hidden. sadly", spoken("~!him!~ **sadly**"))
    assertEquals("It was fine. But slow. Why?", spoken("It was fine.\n\nBut slow\n\nWhy?"))
  }

  @Test
  fun aHiddenRunIsDrawnAsOneWord() {
    val block = parseMarkdown("So ~!he **dies** here!~, sadly").single() as Block.Text
    assertEquals(listOf(Span("So "), Span("Spoiler", spoiler = true), Span(", sadly")), block.shown(revealed = false))
    assertEquals(block.spans, block.shown(revealed = true))
  }

  @Test
  fun aCopyKeepsSpoilersHidden() {
    val blocks = parseMarkdown("~!It was **him**!~\n\n> fair")
    assertEquals("[Spoiler]\n\n> fair", blocks.plain(revealed = false))
    assertEquals("It was him\n\n> fair", blocks.plain(revealed = true))
  }

  @Test
  fun aHiddenLinkIsNotOffered() {
    val blocks = parseMarkdown("[a](https://a.example) ~![b](https://b.example)!~ img(https://c.example)")
    assertEquals(listOf("Open link", "Open image"), blocks.links(revealed = false).map { it.label })
    assertEquals(listOf("Open link", "Open link 2", "Open image"), blocks.links(revealed = true).map { it.label })
  }
}
