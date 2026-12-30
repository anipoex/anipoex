package com.anipoex.shared.sources

import com.anipoex.shared.community.Confirm
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow

/** What the button under a [Notice] does: open the sources, or `refresh`. */
enum class Remedy(val label: String) {
  Choose("Choose a source"),
  Another("Choose another source"),
  Retry("Try again"),
}

/** Said where the chapters would be. */
data class Notice(
  val title: String,
  val description: String,
  val remedy: Remedy?,
  /** Offers `searchTitles` in the chosen source, under this name. */
  val search: String? = null,
)

data class SourceRow(
  val source: SourceItem,
  val status: SourceStatus,
  val chosen: Boolean,
  /** What the last read said when it failed. */
  val error: String?,
  /** It has a page to open. */
  val website: Boolean,
  val scanning: Boolean = false,
  /** Its numbers are far from the others': likely another manga. */
  val suspicious: Boolean = false,
  /** Its site asked for a Cloudflare check: it loads slower. */
  val challenged: Boolean = false,
  /** It was read and doesn't have the manga. */
  val unmatched: Boolean = false,
  /** What it found, while it searches by title. */
  val rail: Rail? = null,
  /** `offset` has something to change. */
  val offsetEditable: Boolean = false,
  /** Its page has nothing of this season yet. */
  val onlyEarlier: Boolean = false,
) {
  /** Why it could be left out, the likely one first. */
  val reasons: List<Reason>
    get() = if (suspicious) listOf(Reason.Numbers) + (Reason.entries - Reason.Numbers) else Reason.entries

  val language
    get() = source.lang.uppercase()

  /** The whole row in words. */
  val spoken
    get() = listOfNotNull(source.baseName, language, "Cloudflare check".takeIf { challenged }, status.spoken, earlier).joinToString()

  /** Said after its age. */
  val earlier
    get() = "only earlier seasons".takeIf { onlyEarlier }
}

/** Asked before [Sources.resetExcluded]. */
fun resettingExclusions() =
  Confirm(
    "Reset exclusions?",
    "Your manual choices for this manga are cleared too, and every source is scanned again.",
    confirm = "Reset",
    cancel = "Cancel",
    destructive = true,
  )

/** A source that isn't read for this manga. */
data class ExcludedRow(
  val source: SourceItem,
  val reason: Reason,
  /** The user said so; else a scan did, and can take it back. */
  val byHand: Boolean,
  val error: String?,
  val website: Boolean,
  val scanning: Boolean = false,
  val rail: Rail? = null,
) {
  val language
    get() = source.lang.uppercase()

  val scanningLabel
    get() = SCANNING

  /** Who left it out. */
  val by
    get() = if (byHand) "you" else "auto"

  val spoken
    get() = "${source.baseName}, $language, " +
      if (scanning) SCANNING else "${reason.badge}, excluded by ${if (byHand) "you" else "a scan"}"
}

internal const val SCANNING = "scanning…"

data class SourcesState(
  /** The best to read from first. */
  val sources: List<SourceRow> = emptyList(),
  /** Those left out, by reason and then by name. */
  val excluded: List<ExcludedRow> = emptyList(),
  /** Of the scan of every source, while it runs. */
  val scan: ScanProgress? = null,
  /** Some source is being read by a scan. */
  val busy: Boolean = false,
  val chosen: SourceItem? = null,
  /** Of this manga, in the source's order. */
  val chapters: List<ChapterRow> = emptyList(),
  /** The prequel's and the sequel's on the same page, which no progress counts. */
  val earlier: List<ChapterRow> = emptyList(),
  val next: List<ChapterRow> = emptyList(),
  /** When the page counts the earlier seasons first. */
  val seasonStart: SeasonStart? = null,
  /** The last chapter read. */
  val progress: Int = 0,
  /** Nothing to show yet, and an answer on its way. */
  val loading: Boolean = false,
  /** Asked again, with the last answer on screen. */
  val refreshing: Boolean = false,
  val notice: Notice? = null,
  val switches: List<SourceSwitch> = emptyList(),
  /** Being searched in the sources that have a `rail`. */
  val title: TitleQuery? = null,
) {
  /** Chapters only another source has; 0 when none. */
  val ahead: Int
    get() = switches.maxOfOrNull { it.ahead } ?: 0

  /** `offset` has something to change in the chosen source. */
  val offsetEditable: Boolean
    get() = sources.any { it.chosen && it.offsetEditable }

  /** What the menu that changes the source is called. */
  val switchLabel: String
    get() = "Switch source" + if (ahead == 0) "" else ", another source has $ahead more chapter${if (ahead == 1) "" else "s"}"

  /** Under the sources' title. */
  val reading: String
    get() = scan?.let { "Scanning ${it.done} of ${it.total}" } ?: from

  private val from
    get() = (chosen?.let { "Reading on ${it.baseName}" } ?: if (progress > 0) "Read" else "Not started") +
      if (progress > 0) " · c.$progress" else ""

  /** [total] is how many AniList says there are; empty when nobody knows. */
  fun counted(total: Int?): String =
    when (val count = total ?: chapters.size) {
      0 -> ""
      1 -> "1 chapter"
      else -> "$count chapters"
    }

  private val searching
    get() = sources.count { it.rail != null } + excluded.count { it.rail != null }

  /** The searches by title to offer, each with the sources it would add. */
  val presets: List<TitlePreset>
    get() {
      val idle = sources.filter { it.rail == null }
      val out = excluded.filter { it.rail == null }
      fun preset(name: String, available: List<SourceRow>, excluded: List<ExcludedRow>): TitlePreset {
        val ids = available.map { it.source.id } + excluded.map { it.source.id }
        return TitlePreset(if (title == null) "Search $name (${ids.size})" else "Add $name (+${ids.size})", ids)
      }
      // One that failed would fail again.
      return listOf(
        preset("unmatched", idle.filter { it.unmatched }, out.filter { it.reason == Reason.NoMatch }),
        preset("excluded", emptyList(), out),
        preset("all", idle, out),
      ).filter { it.sources.isNotEmpty() }
    }

  /** Null with nothing to stop. */
  val stopSearching: String?
    get() = "Stop searching ($searching)".takeIf { title != null }

  /** The sources called like [name], of both kinds; all of them while the field holds a title. */
  fun find(name: String): SourcesState {
    if (title != null) return this
    fun SourceItem.found() = this.name.contains(name.trim(), ignoreCase = true)
    return copy(sources = sources.filter { it.source.found() }, excluded = excluded.filter { it.source.found() })
  }
}

/** What to say of a change made off screen, with the button that calls `undo`, if any. */
data class Said(val text: String, val undo: String? = null)

/** The source and chapters of the manga whose page is open. Call it from the main thread. */
interface Sources {
  val state: StateFlow<SourcesState>

  /** What went wrong, to say once. */
  val problems: Flow<String>

  /** Kept at once, before the source is searched. */
  fun choose(source: String)

  /** [choose] without its list on screen: says it in [switched]. */
  fun switchTo(source: String)

  /** By [switchTo] or by a scan. */
  val switched: Flow<Said>

  /** Back to what was chosen before the last [switched]. */
  fun undo()

  /** Reads every source that isn't left out, then may choose the best. It goes on when the page closes. */
  fun scan(): Job

  fun rescan(source: String): Job

  /** Leaves [source] out of the scan that is reading it, with what was known. */
  fun stop(source: String)

  fun exclude(source: String, reason: Reason): Job

  /** Takes it back in and reads it. */
  fun include(source: String): Job

  /** Takes back in those a scan left out, and scans. */
  fun retryExcluded(): Job

  /** Forgets every exclusion and what the user decided by hand, and scans. */
  fun resetExcluded(): Job

  fun deselect()

  fun refresh(): Job

  /** Searches these by title too, for the user to choose a page. It ends with the sources' list. */
  fun searchTitles(sources: List<String>)

  /** Another title, in every source that searches. */
  fun searchTitle(title: String)

  /** The next page of what [source] finds. */
  fun moreTitles(source: String)

  /** Null ends every search. */
  fun stopTitles(source: String? = null)

  /** For when the sources are about to show: it can start the engine. */
  fun loadIcons()

  /** Makes the result at [url] the manga's page in [source]; the sources that found the same title follow. */
  fun match(source: String, url: String): Job

  /** Back to finding the manga by its titles. */
  fun unmatch(source: String): Job

  /** How many chapters [source] counts before this manga's, to edit. Null for one that isn't installed. */
  suspend fun offset(source: String): OffsetForm?

  /** Null goes back to the automatic one. What was read is counted again, without asking the source. */
  fun keepOffset(source: String, offset: Int?): Job

  /** That of the result at [page], or the manga's own in the source, else its home; else [problems] says so. */
  suspend fun website(source: String, page: String? = null): String?
}
