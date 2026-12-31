package com.anipoex.shared.anilist

import com.apollographql.cache.normalized.api.CacheHeaders
import com.apollographql.cache.normalized.api.NormalizedCache
import com.apollographql.cache.normalized.api.NormalizedCacheFactory
import com.apollographql.cache.normalized.api.Record
import com.apollographql.cache.normalized.api.RecordMerger
import com.apollographql.cache.normalized.sql.SqlNormalizedCacheFactory
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

internal actual fun cacheFile(folder: String): NormalizedCacheFactory =
  object : NormalizedCacheFactory() {
    private val file = SqlNormalizedCacheFactory(CACHE_NAME, folder)

    override fun create() = InTurn(file.create())
  }

/** JDBC gives each thread its connection, and SQLite refuses a second write at once: that answer was lost. */
private class InTurn(private val cache: NormalizedCache) : NormalizedCache by cache {
  private val writing = Mutex()

  override suspend fun merge(record: Record, cacheHeaders: CacheHeaders, recordMerger: RecordMerger) =
    writing.withLock { cache.merge(record, cacheHeaders, recordMerger) }

  override suspend fun merge(records: Collection<Record>, cacheHeaders: CacheHeaders, recordMerger: RecordMerger) =
    writing.withLock { cache.merge(records, cacheHeaders, recordMerger) }

  override suspend fun clearAll() = writing.withLock { cache.clearAll() }
}
