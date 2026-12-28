package com.anipoex.shared.anilist

import com.apollographql.cache.normalized.api.NormalizedCacheFactory

internal const val CACHE_NAME = "anilist.db"

/** In a folder the system never empties, unlike Apollo's default on Android. */
internal expect fun cacheFile(folder: String): NormalizedCacheFactory
