package com.anipoex.shared.anilist

import com.anipoex.shared.Env
import com.anipoex.shared.anilist.graphql.ViewerQuery
import com.anipoex.shared.session.Viewer
import com.apollographql.apollo.ApolloClient
import com.apollographql.apollo.exception.ApolloException
import com.apollographql.apollo.exception.ApolloHttpException
import com.apollographql.apollo.exception.DefaultApolloException
import com.apollographql.apollo.network.http.DefaultHttpEngine
import com.apollographql.apollo.network.http.HttpEngine
import okio.use

internal class TokenRefused : Exception()

internal class AniList(engine: HttpEngine = DefaultHttpEngine()) {
  private val client =
    ApolloClient.Builder()
      .serverUrl(Env.ANILIST_GRAPHQL_URL)
      .httpEngine(engine)
      .httpExposeErrorBody(true)
      .build()

  /** Throws [TokenRefused], or an [ApolloException] for anything trying again may get past. */
  suspend fun viewer(token: String): Viewer {
    val response =
      client.query(ViewerQuery()).addHttpHeader("Authorization", "Bearer $token").execute()
    (response.exception as? ApolloHttpException)?.let { if (it.refusesToken()) throw TokenRefused() }
    val viewer = response.dataOrThrow().Viewer ?: throw DefaultApolloException("AniList did not return Viewer")
    return Viewer(viewer.id, viewer.name, viewer.avatar?.large)
  }
}

// A malformed query is a 400 too, and a block page can say anything.
private fun ApolloHttpException.refusesToken(): Boolean {
  val text = body?.use { it.readUtf8() }.orEmpty()
  return statusCode in 400..401 && "Invalid token" in text
}
