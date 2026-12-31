package com.anipoex.ui.search

import com.anipoex.shared.community.Paged
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.search.MangaSearch
import com.anipoex.shared.search.SearchParams
import com.anipoex.shared.search.SearchState
import kotlinx.coroutines.flow.MutableStateFlow

/** Answers at once with [found], and notes what it was asked for. */
internal class FakeSearch(var found: Paged<MangaItem>) : MangaSearch {
  override val state = MutableStateFlow(SearchState())
  override val recent = MutableStateFlow(listOf("Moon River", "Harbor"))

  val asked = mutableListOf<SearchParams>()
  val pages = mutableListOf<Boolean>()

  override fun open(params: SearchParams) {
    asked += params
    state.value = SearchState(params, found)
  }

  override fun submit(text: String) = open((state.value.params ?: SearchParams()).copy(text = text.trim()))

  /** Whether each page asked for comes, thirty more. */
  var grows = false

  override fun more(tapped: Boolean) {
    pages += tapped
    if (!grows) return
    val items = state.value.found.items
    val next = items.take(30).map { it.copy(id = it.id + items.size, spoken = "Spoken ${it.id + items.size}") }
    state.value = state.value.copy(found = Paged(items + next))
  }

  override fun close() {
    state.value = SearchState()
  }

  override fun matching(draft: String) =
    if (draft.isBlank()) emptyList() else recent.value.filter { it.contains(draft.trim(), ignoreCase = true) }

  override fun forget() {
    recent.value = emptyList()
  }
}
