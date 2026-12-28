package com.anipoex.shared.anilist

import com.apollographql.cache.normalized.api.NormalizedCacheFactory
import com.apollographql.cache.normalized.sql.SqlNormalizedCacheFactory
import kotlinx.cinterop.ExperimentalForeignApi
import platform.Foundation.NSFileManager

@OptIn(ExperimentalForeignApi::class)
internal actual fun cacheFile(folder: String): NormalizedCacheFactory {
  NSFileManager.defaultManager.createDirectoryAtPath(folder, true, null, null)
  return SqlNormalizedCacheFactory(CACHE_NAME, folder)
}
