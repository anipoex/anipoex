package com.anipoex.shared

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Whether the system finds an address for [host]. It waits: not on the main thread. */
internal expect fun resolves(host: String): Boolean

/** Tells a source's own failure from no connection, without a permission to ask the system. */
internal suspend fun online(): Boolean =
  withContext(Dispatchers.Default) {
    resolves(Env.ANILIST_GRAPHQL_URL.substringAfter("://").substringBefore('/').substringBefore(':'))
  }
