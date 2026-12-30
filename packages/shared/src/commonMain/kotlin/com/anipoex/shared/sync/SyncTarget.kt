package com.anipoex.shared.sync

/** Where every device leaves its files. */
internal interface SyncTarget {
  suspend fun list(): List<String>

  /** Null when it is gone. */
  suspend fun read(name: String): String?

  /** Each whole, and all in one go when it can. Nothing when there are none. */
  suspend fun write(files: Map<String, String>)

  suspend fun remove(names: List<String>)
}

/** Why a sync failed. With [retryAt], in ms, nothing is sent before. */
internal class SyncProblem(
  val kind: Kind,
  override val message: String,
  val retryAt: Long? = null,
  val status: Int? = null,
) : Exception(message) {
  enum class Kind { Offline, Auth, Other }
}
