package com.anipoex.shared.sources

import com.anipoex.shared.extensions.SourceManga
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable

private const val BY_TITLE = "title"

/** The page the user chose for a manga in a source, in the Expo app's shape: it is read without searching. */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
internal data class ManualMatch(
  val url: String,
  val title: String,
  @EncodeDefault val thumbnailUrl: String? = null,
  val memo: String? = null,
  val by: String? = null,
) {
  constructor(page: SourceManga, byTitle: Boolean = false) :
    this(page.url, page.title, page.thumbnailUrl, page.memo, if (byTitle) BY_TITLE else null)

  /** Not chosen: it has the title of one that was. */
  val byTitle
    get() = by == BY_TITLE

  val page
    get() = SourceManga(url, title, thumbnailUrl, memo)
}

/** What the chosen pages call the manga: one taken by its title teaches nothing new. */
internal fun Map<String, ManualMatch>.taught() = values.filter { !it.byTitle }.map { it.title }
