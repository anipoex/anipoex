package com.anipoex.shared.sources

/** The chapters of a manga that are news, and when the newest came out; 0 when its source doesn't say. */
internal data class NewRange(val from: Int, val to: Int, val uploadedAt: Long) {
  val label
    get() = if (from == to) "Chapter $to" else "Chapters $from–$to"
}

/** Who tells the user what the scans find. */
internal interface ScanNews {
  /** So that a question to the user has its answer by the end. */
  fun begins()

  /**
   * [grown] has the chapter after which each manga's news starts; [text] says
   * how a scan of Reading ended, and is null for one of a single manga.
   */
  suspend fun tell(grown: Map<Int, Int>, scanned: List<Int>, text: String?)
}
