package com.anipoex.shared.search

import com.anipoex.shared.Saved
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.Json

private const val KEY = "search-history"
private const val MOST = 10

/** What the user searched for, newest first. It stays on this device. */
internal class History(private val saved: Saved) {
  private val mutableState = MutableStateFlow(read())
  val state: StateFlow<List<String>> = mutableState

  fun remember(text: String) {
    val words = text.trim()
    if (words.isEmpty()) return
    keep((listOf(words) + state.value.filter { !it.equals(words, ignoreCase = true) }).take(MOST))
  }

  /** None for an empty [draft]. */
  fun matching(draft: String): List<String> {
    val words = draft.trim()
    return if (words.isEmpty()) emptyList() else state.value.filter { it.contains(words, ignoreCase = true) }
  }

  fun clear() = keep(emptyList())

  private fun keep(texts: List<String>) {
    mutableState.value = texts
    saved.write(KEY, Json.encodeToString(texts))
  }

  private fun read(): List<String> =
    saved.read(KEY)?.let { runCatching { Json.decodeFromString<List<String>>(it) }.getOrNull() }.orEmpty()
}
