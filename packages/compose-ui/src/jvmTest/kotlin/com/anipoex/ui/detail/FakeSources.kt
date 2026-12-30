package com.anipoex.ui.detail

import com.anipoex.shared.Ago
import com.anipoex.shared.sources.ChapterRow
import com.anipoex.shared.sources.ExcludedRow
import com.anipoex.shared.sources.Mark
import com.anipoex.shared.sources.Notice
import com.anipoex.shared.sources.OffsetForm
import com.anipoex.shared.sources.Rail
import com.anipoex.shared.sources.RailCard
import com.anipoex.shared.sources.Reason
import com.anipoex.shared.sources.Remedy
import com.anipoex.shared.sources.Said
import com.anipoex.shared.sources.SourceItem
import com.anipoex.shared.sources.SourceRow
import com.anipoex.shared.sources.SourceStatus
import com.anipoex.shared.sources.SourceSwitch
import com.anipoex.shared.sources.Sources
import com.anipoex.shared.sources.SourcesState
import com.anipoex.shared.sources.TitleQuery
import com.anipoex.shared.sources.Tone
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow

private fun item(id: String) = SourceItem(id, "Source $id", "Source $id", "en", null, null)

private val pick = Notice("Pick a source", "Choose where to read this manga.", Remedy.Choose)

private val HOURS = Ago("2h", "2h ago", "2 hours ago")
private val NOW = Ago("now", "just now", "just now")

/** Two sources: A reads to 3, and B failed. */
internal class FakeSources : Sources {
  val asked = mutableListOf<String>()
  override val state = MutableStateFlow(shown(null))
  override val problems = MutableSharedFlow<String>()
  override val switched = MutableSharedFlow<Said>(extraBufferCapacity = 1)

  private fun shown(chosen: String?) =
    SourcesState(
      sources =
        listOf(
          SourceRow(item("A"), SourceStatus("+3", Tone.Good, "c.3", HOURS), chosen == "A", null, true),
          SourceRow(item("B"), SourceStatus("error", Tone.Bad, age = NOW), chosen == "B", "HTTP 403", false),
        ),
      chosen = chosen?.let(::item),
      chapters =
        if (chosen == null) emptyList()
        else listOf(3, 2, 1).map { ChapterRow("/$it", it.toDouble(), "Chapter $it", "Sep $it, 2025", null, null) },
      progress = if (chosen == null) 0 else 1,
      notice = pick.takeIf { chosen == null },
      switches = if (chosen == "B") listOf(SourceSwitch(item("A"), "c.3", 2, 2)) else emptyList(),
    )

  /** C, left out by a scan. */
  fun exclude() {
    state.value = state.value.copy(excluded = listOf(ExcludedRow(item("C"), Reason.NoMatch, false, null, false)))
  }

  /** A searches "One" and found two pages, the first its match. */
  fun search(scanning: Boolean = false, removable: Boolean = true) {
    val cards =
      listOf(RailCard("/one", "One", null, Mark.Current, removable), RailCard("/uno", "Uno", null, Mark.Similar))
    val (a, b) = state.value.sources
    state.value =
      state.value.copy(
        sources = listOf(a.copy(rail = Rail(cards), scanning = scanning), b),
        title = TitleQuery("One", listOf("One", "Hitotsu")),
      )
  }

  override fun choose(source: String) {
    asked += "choose $source"
    state.value = shown(source)
  }

  override fun switchTo(source: String) {
    choose(source)
    switched.tryEmit(Said("Switched to Source $source", "Undo"))
  }

  override fun undo() {
    asked += "undo"
  }

  override fun deselect() {
    asked += "deselect"
    state.value = shown(null)
  }

  private fun ask(what: String): Job {
    asked += what
    return Job().apply { complete() }
  }

  override fun refresh() = ask("refresh")

  override fun scan() = ask("scan")

  override fun rescan(source: String) = ask("rescan $source")

  override fun stop(source: String) {
    asked += "stop $source"
  }

  override fun exclude(source: String, reason: Reason) = ask("exclude $source $reason")

  override fun include(source: String) = ask("include $source")

  override fun retryExcluded() = ask("retry")

  override fun resetExcluded() = ask("reset")

  override fun searchTitles(sources: List<String>) {
    asked += "search ${sources.joinToString()}"
  }

  override fun searchTitle(title: String) {
    asked += "title $title"
  }

  override fun moreTitles(source: String) {
    asked += "more $source"
  }

  override fun stopTitles(source: String?) {
    asked += "stop titles ${source ?: "all"}"
  }

  override fun loadIcons() = Unit

  override fun match(source: String, url: String) = ask("match $source $url")

  override fun unmatch(source: String) = ask("unmatch $source")

  override suspend fun offset(source: String): OffsetForm? = null

  override fun keepOffset(source: String, offset: Int?) = ask("offset $source $offset")

  override suspend fun website(source: String, page: String?) = "https://example.org/$source${page.orEmpty()}"
}
