package com.anipoex.shared.library

import com.anipoex.shared.sources.News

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

private class Row(val entry: Entry, val news: News)

internal fun List<Entry>.browse(
  search: String,
  genre: String?,
  options: ListOptions,
  news: (manga: Int, read: Int) -> News = { _, _ -> News() },
): List<MangaItem> {
  val words = search.lowercase().split(SPACES).filter { it.isNotEmpty() }
  return filter {
      (genre == null || genre in it.work.genres) &&
        it.matches(words) &&
        options.started.passes(it.form.progress > 0) &&
        options.completed.passes(it.work.publication == Publication.Finished)
    }
    .map { Row(it, news(it.id, it.form.progress)) }
    .filter {
      options.unread.passes((it.news.unread ?: 0) > 0) && options.downloaded.passes(it.news.downloaded > 0)
    }
    .sortedWith(order(options))
    .map { it.entry.item.with(it.news) }
}

private fun Row.value(sort: SortBy): Double? =
  when (sort) {
    SortBy.Title -> null
    SortBy.Unread -> news.unread?.toDouble()
    SortBy.Chapters -> entry.work.chapters?.toDouble() ?: news.latest
    SortBy.Updated -> entry.updatedAt?.toDouble()
    SortBy.Added -> entry.createdAt?.toDouble()
    SortBy.Score -> entry.form.score.takeIf { it > 0 }
  }

/** What is missing goes last both ways; ties go by title, then id. */
private fun order(options: ListOptions): Comparator<Row> {
  val byTitle = missingLast<Row, String>(options.ascending || options.sort != SortBy.Title) { it.entry.work.sortTitle }
  val byValue = missingLast<Row, Double>(options.ascending) { it.value(options.sort) }
  return (if (options.sort == SortBy.Title) byTitle else byValue.then(byTitle)).thenBy { it.entry.id }
}

private fun <T, V : Comparable<V>> missingLast(ascending: Boolean, value: (T) -> V?): Comparator<T> {
  val order = if (ascending) naturalOrder<V>() else reverseOrder()
  return compareBy(nullsLast(order), value)
}
