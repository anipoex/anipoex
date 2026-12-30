package com.anipoex.shared.sources

/** What the sources' list says of a page that numbers on from an earlier season. */
data class SeasonStart(val line: String, val text: String, val note: String)

internal fun seasonStart(offset: Int): SeasonStart? {
  if (offset <= 0) return null
  val first = offset + 1
  return SeasonStart(
    "This season starts at chapter $first",
    "Some sources keep counting from the earlier season, so chapter $first there is chapter 1 here.",
    "To change it, use Chapter offset… in the source's menu.",
  )
}

private const val EARLIER = "Nothing here is this season yet."

/** A source's offset, to edit and give to [Sources.keepOffset]. */
class OffsetForm internal constructor(
  val source: SourceItem,
  /** The user's; null while it is the automatic one. */
  val own: Int?,
  private val auto: AutoOffset,
  /** The page's, as the source gives them. */
  private val numbers: List<Double>,
) {
  val title = "Chapter offset"
  val label = "Chapters before this season"

  val automatic
    get() = auto.offset

  val automaticLabel = "Use automatic (${if (automatic > 0) automatic else "none"})"

  /** What it starts with. */
  val value
    get() = own ?: automatic

  /** A step off the automatic one makes it the user's. */
  fun isCustom(value: Int) = own != null || value != automatic

  fun isChanged(value: Int, custom: Boolean) = if (custom) value != own else own != null

  /** Where [value] comes from, and what it makes of the page's numbers. */
  fun note(value: Int, custom: Boolean): String {
    val earlier = onlyEarlier(value, numbers)
    if (custom) return "Set by you. ${if (earlier) EARLIER else example(value)}"
    val result =
      when {
        earlier -> " $EARLIER"
        // They already say that the page starts at 1.
        auto.reason == OffsetReason.Restarts || auto.reason == OffsetReason.Unsure -> ""
        else -> " ${example(value)}"
      }
    return "Automatic: ${auto.why}$result"
  }

  private fun example(value: Int) =
    if (value > 0) "Chapter ${value + 1} here is chapter 1 on AniList." else "Chapters here are numbered as on AniList."
}

private val AutoOffset.why
  get() =
    when (reason) {
      OffsetReason.None -> "no earlier season to count."
      OffsetReason.After -> "AniList can't tell, and this page starts after $prequel ($offset chapters)."
      OffsetReason.Continues -> "numbering continues from $prequel ($offset chapters)."
      OffsetReason.Title -> "AniList can't tell, and this page carries $prequel's title ($offset chapters)."
      OffsetReason.Prequel -> "this page ends where $prequel does ($offset chapters)."
      OffsetReason.Restarts -> "numbering starts at 1 here."
      OffsetReason.Unsure -> "AniList can't tell yet, so numbering starts at 1 here."
    }
