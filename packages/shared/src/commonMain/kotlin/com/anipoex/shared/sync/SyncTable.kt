package com.anipoex.shared.sync

import kotlinx.coroutines.flow.Flow
import kotlinx.serialization.json.JsonElement

/** A store that syncs, record by record. */
internal interface SyncTable<T : Any> {
  /** In its files' names: only a-z and `-`. */
  val name: String

  /** Something at the start and after each change. */
  val changes: Flow<*>

  suspend fun read(): Map<String, T>

  /** Null removes. A record no longer as [seen] stays; returns the keys that took theirs. */
  suspend fun write(seen: Map<String, T>, changes: Map<String, T?>): Set<String>

  fun encode(value: T): JsonElement

  /** Null for what this version can't read. */
  fun decode(json: JsonElement): T?

  /** On a device's first sync, [newer] with what only [older] has, so neither side's is lost. */
  fun join(newer: T, older: T): T = newer

  /** Only this device's, as a source that fails here: never published, and ignored in the others' files. */
  fun isLocal(value: T) = false

  /** Another device's record takes the place of a local one, however old. */
  val localYields
    get() = false
}
