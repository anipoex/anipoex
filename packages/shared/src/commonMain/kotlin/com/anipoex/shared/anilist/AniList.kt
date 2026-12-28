package com.anipoex.shared.anilist

import com.anipoex.shared.Env
import com.anipoex.shared.anilist.graphql.LibraryQuery
import com.anipoex.shared.anilist.graphql.ViewerQuery
import com.anipoex.shared.anilist.graphql.cache.Cache.cache
import com.anipoex.shared.library.Shelves
import com.anipoex.shared.library.shelves
import com.anipoex.shared.session.Viewer
import com.apollographql.apollo.ApolloClient
import com.apollographql.apollo.api.Query
import com.apollographql.apollo.exception.ApolloException
import com.apollographql.apollo.exception.ApolloHttpException
import com.apollographql.apollo.exception.DefaultApolloException
import com.apollographql.apollo.network.http.DefaultHttpEngine
import com.apollographql.apollo.network.http.HttpEngine
import com.apollographql.cache.normalized.FetchPolicy
import com.apollographql.cache.normalized.api.NormalizedCacheFactory
import com.apollographql.cache.normalized.apolloStore
import com.apollographql.cache.normalized.fetchPolicy
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okio.use

internal class TokenRefused : Exception()

/**
 * What AniList answers is kept in [cache]; `known…` reads only that. Its
 * questions throw [TokenRefused], or an [ApolloException] worth trying again.
 */
internal class AniList(cache: NormalizedCacheFactory, engine: HttpEngine = DefaultHttpEngine()) {
  internal val client =
    ApolloClient.Builder()
      .serverUrl(Env.ANILIST_GRAPHQL_URL)
      .httpEngine(engine)
      .httpExposeErrorBody(true)
      .cache(cache)
      .build()

  suspend fun viewer(token: String): Viewer =
    ask(ViewerQuery(), token).viewer() ?: throw DefaultApolloException("AniList did not return Viewer")

  suspend fun knownViewer(): Viewer? = known(ViewerQuery())?.viewer()

  suspend fun library(token: String, user: Int): Shelves =
    ask(LibraryQuery(user), token).sorted() ?: throw DefaultApolloException("AniList did not return the lists")

  suspend fun knownLibrary(user: Int): Shelves? = known(LibraryQuery(user))?.sorted()

  suspend fun forget() {
    client.apolloStore.clearAll()
  }

  private suspend fun <D : Query.Data> ask(query: Query<D>, token: String): D {
    val response =
      client.query(query)
        .fetchPolicy(FetchPolicy.NetworkOnly)
        .addHttpHeader("Authorization", "Bearer $token")
        .execute()
    (response.exception as? ApolloHttpException)?.let { if (it.refusesToken()) throw TokenRefused() }
    return response.dataOrThrow()
  }

  private suspend fun <D : Query.Data> known(query: Query<D>): D? =
    client.query(query).fetchPolicy(FetchPolicy.CacheOnly).execute().data
}

private fun ViewerQuery.Data.viewer() = Viewer?.let { Viewer(it.id, it.name, it.avatar?.large) }

private suspend fun LibraryQuery.Data.sorted() =
  MediaListCollection?.let { withContext(Dispatchers.Default) { shelves() } }

// A malformed query is a 400 too, and a block page can say anything.
private fun ApolloHttpException.refusesToken(): Boolean {
  val text = body?.use { it.readUtf8() }.orEmpty()
  return statusCode in 400..401 && "Invalid token" in text
}
