package com.anipoex.shared.anilist

import com.apollographql.cache.normalized.sql.SqlNormalizedCacheFactory

internal actual fun cacheFile(folder: String) = SqlNormalizedCacheFactory("$folder/$CACHE_NAME")
