package com.anipoex.shared.library

private val SPACES = Regex("\\s+")
private val MARKS = Regex("\\p{M}+")

/** Splits letters from their accents. */
internal expect fun String.decomposed(): String

/** Neither case nor accents count in the order. */
internal fun sortTitle(title: String) = title.decomposed().replace(MARKS, "").lowercase()

private fun Tri.passes(value: Boolean) = this == Tri.Any || (this == Tri.Include) == value

/** Every word in one title or synonym, in any order. */
private fun Entry.matches(words: List<String>) =
  words.isEmpty() || work.names.any { name -> words.all { it in name } }

internal fun List<Entry>.browse(search: String, genre: String?, options: ListOptions): List<MangaItem> {
  val words = search.lowercase().split(SPACES).filter { it.isNotEmpty() }
  return filter {
      (genre == null || genre in it.work.genres) &&
        it.matches(words) &&
        options.started.passes(it.form.progress > 0) &&
        options.completed.passes(it.work.publication == Publication.Finished)
    }
    .sortedWith(order(options))
    .map { it.item }
}

private fun Entry.value(sort: SortBy): Double? =
  when (sort) {
    SortBy.Title -> null
    SortBy.Chapters -> work.chapters?.toDouble()
    SortBy.Updated -> updatedAt?.toDouble()
    SortBy.Added -> createdAt?.toDouble()
    SortBy.Score -> form.score.takeIf { it > 0 }
  }

/** What is missing goes last both ways; ties go by title, then id. */
private fun order(options: ListOptions): Comparator<Entry> {
  val byTitle = missingLast<Entry, String>(options.ascending || options.sort != SortBy.Title) { it.work.sortTitle }
  val byValue = missingLast<Entry, Double>(options.ascending) { it.value(options.sort) }
  return (if (options.sort == SortBy.Title) byTitle else byValue.then(byTitle)).thenBy { it.id }
}

private fun <T, V : Comparable<V>> missingLast(ascending: Boolean, value: (T) -> V?): Comparator<T> {
  val order = if (ascending) naturalOrder<V>() else reverseOrder()
  return compareBy(nullsLast(order), value)
}
