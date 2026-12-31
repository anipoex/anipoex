package com.anipoex.shared.anilist

import com.anipoex.shared.Env
import com.anipoex.shared.anilist.graphql.DeleteThreadCommentMutation
import com.anipoex.shared.anilist.graphql.DeleteThreadMutation
import com.anipoex.shared.anilist.graphql.DeleteTrackingMutation
import com.anipoex.shared.anilist.graphql.ForumRepliesQuery
import com.anipoex.shared.anilist.graphql.GenresQuery
import com.anipoex.shared.anilist.graphql.HomeActivityQuery
import com.anipoex.shared.anilist.graphql.KnownMangaQuery
import com.anipoex.shared.anilist.graphql.KnownRecommendationsQuery
import com.anipoex.shared.anilist.graphql.LibraryQuery
import com.anipoex.shared.anilist.graphql.MangaDetailQuery
import com.anipoex.shared.anilist.graphql.MangaReadDatesQuery
import com.anipoex.shared.anilist.graphql.MangaReviewsQuery
import com.anipoex.shared.anilist.graphql.MangaSearchQuery
import com.anipoex.shared.anilist.graphql.MangaThreadsQuery
import com.anipoex.shared.anilist.graphql.OneThreadQuery
import com.anipoex.shared.anilist.graphql.PrequelsQuery
import com.anipoex.shared.anilist.graphql.ReadingActivityQuery
import com.anipoex.shared.anilist.graphql.ReadingGenresQuery
import com.anipoex.shared.anilist.graphql.SaveThreadCommentMutation
import com.anipoex.shared.anilist.graphql.SaveThreadMutation
import com.anipoex.shared.anilist.graphql.SaveTrackingMutation
import com.anipoex.shared.anilist.graphql.SetCustomListsMutation
import com.anipoex.shared.anilist.graphql.ToggleLikeMutation
import com.anipoex.shared.anilist.graphql.ToggleThreadSubscriptionMutation
import com.anipoex.shared.anilist.graphql.ViewerQuery
import com.anipoex.shared.anilist.graphql.cache.Cache.cache
import com.anipoex.shared.anilist.graphql.fragment.MangaPrequels
import com.anipoex.shared.anilist.graphql.type.FuzzyDateInput
import com.anipoex.shared.anilist.graphql.type.LikeableType
import com.anipoex.shared.community.Comment
import com.anipoex.shared.community.ForumThread
import com.anipoex.shared.community.Like
import com.anipoex.shared.community.Node
import com.anipoex.shared.community.Page
import com.anipoex.shared.community.Review
import com.anipoex.shared.community.ThreadSort
import com.anipoex.shared.community.comment
import com.anipoex.shared.community.node
import com.anipoex.shared.community.review
import com.anipoex.shared.community.stats
import com.anipoex.shared.community.thread
import com.anipoex.shared.detail.MangaDetail
import com.anipoex.shared.detail.detail
import com.anipoex.shared.detail.readDates
import com.anipoex.shared.home.Activity
import com.anipoex.shared.home.Logged
import com.anipoex.shared.home.Recommendation
import com.anipoex.shared.home.activity
import com.anipoex.shared.home.logged
import com.anipoex.shared.home.read
import com.anipoex.shared.library.Collection
import com.anipoex.shared.library.Entry
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.library.Work
import com.anipoex.shared.library.collection
import com.anipoex.shared.library.entry
import com.anipoex.shared.library.item
import com.anipoex.shared.library.work
import com.anipoex.shared.search.SearchParams
import com.anipoex.shared.search.query
import com.anipoex.shared.session.Viewer
import com.anipoex.shared.stats.GenreRead
import com.anipoex.shared.tracking.Edits
import com.anipoex.shared.tracking.FuzzyDay
import com.anipoex.shared.tracking.ReadDates
import com.apollographql.apollo.ApolloCall
import com.apollographql.apollo.ApolloClient
import com.apollographql.apollo.api.Operation
import com.apollographql.apollo.api.Optional
import com.apollographql.apollo.api.Query
import com.apollographql.apollo.exception.ApolloException
import com.apollographql.apollo.exception.ApolloGraphQLException
import com.apollographql.apollo.exception.ApolloHttpException
import com.apollographql.apollo.exception.DefaultApolloException
import com.apollographql.apollo.exception.NoDataException
import com.apollographql.apollo.network.http.DefaultHttpEngine
import com.apollographql.apollo.network.http.HttpEngine
import com.apollographql.cache.normalized.FetchPolicy
import com.apollographql.cache.normalized.api.NormalizedCacheFactory
import com.apollographql.cache.normalized.apolloStore
import com.apollographql.cache.normalized.doNotStore
import com.apollographql.cache.normalized.fetchPolicy
import com.apollographql.cache.normalized.options.cacheMissesAsException
import kotlin.math.abs
import kotlin.time.Duration
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okio.use

internal class TokenRefused : Exception()

/** It isn't on AniList any more. */
internal class Gone : Exception()

/** AniList won't take the change, now or later. */
internal class ChangeRefused(val status: Int?) : Exception()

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

  suspend fun library(token: String, user: Int): Collection =
    ask(LibraryQuery(user), token).read() ?: throw DefaultApolloException("AniList did not return the lists")

  /** Even one kept before the app asked for some field: without its lists, no change could be saved offline. */
  suspend fun knownLibrary(user: Int): Collection? = known(LibraryQuery(user), whole = false)?.read()

  suspend fun knownWork(manga: Int): Work? = known(KnownMangaQuery(manga))?.Media?.mangaWork?.work()

  suspend fun manga(token: String, id: Int): MangaDetailQuery.Media =
    ask(MangaDetailQuery(id), token).Media ?: throw DefaultApolloException("AniList did not return the manga")

  suspend fun knownManga(id: Int): MangaDetail? = known(MangaDetailQuery(id))?.Media?.detail()

  /** Those its page brought when it was last opened. */
  suspend fun knownRecommendations(manga: Int): List<Recommendation>? =
    known(KnownRecommendationsQuery(manga))?.Media?.mangaRecommendations?.read()

  suspend fun knownPrequels(manga: Int): MangaPrequels? = known(PrequelsQuery(manga))?.Media?.mangaPrequels

  /** Asked once: from then on, what the cache has. */
  suspend fun prequels(token: String, manga: Int): MangaPrequels? =
    answer(client.query(PrequelsQuery(manga)).fetchPolicy(FetchPolicy.CacheFirst), token).Media?.mangaPrequels

  suspend fun search(token: String, params: SearchParams, page: Int): Page<MangaItem> =
    ask(params.query(page), token).found()

  suspend fun knownSearch(params: SearchParams): Page<MangaItem>? = known(params.query(1))?.found()

  /** The last lists changed by those the user [following], or by anyone. */
  suspend fun activity(token: String, following: Boolean): List<Activity> = ask(activityOf(following), token).read()

  suspend fun knownActivity(following: Boolean): List<Activity>? = known(activityOf(following))?.read()

  private fun activityOf(following: Boolean) =
    HomeActivityQuery(following = if (following) Optional.present(true) else Optional.absent())

  suspend fun genres(token: String): List<String> = ask(GenresQuery(), token).read()

  suspend fun knownGenres(): List<String>? = known(GenresQuery())?.read()

  /** What [user] did between two times in seconds, both left out, the newest first; and whether there is more. */
  suspend fun logged(token: String, user: Int, since: Long, until: Long): Pair<List<Logged>, Boolean> {
    val page = pass(ReadingActivityQuery(user = user, since = since.toInt(), until = until.toInt()), token).Page
    val activities =
      page?.activities.orEmpty().mapNotNull { it?.onListActivity }.map {
        logged(it.id, it.createdAt.toLong(), it.status, it.progress)
      }
    return activities to (page?.pageInfo?.hasNextPage == true)
  }

  /** The chapters [user] ever read, null when AniList has no statistics, and in the genres most read. */
  suspend fun genresRead(token: String, user: Int): Pair<Int?, List<GenreRead>> {
    val manga = pass(ReadingGenresQuery(user), token).User?.statistics?.manga
    val genres =
      manga?.genres.orEmpty().mapNotNull { genre -> genre?.genre?.let { GenreRead(it, genre.chaptersRead) } }
    return manga?.chaptersRead to genres
  }

  /** Past the ones that come with the manga. Never kept, like the pages below. */
  suspend fun reviews(token: String, manga: Int, page: Int): Page<Review> {
    val reviews = pass(MangaReviewsQuery(manga, page), token).Media?.reviews
    return Page(reviews?.nodes.orEmpty().mapNotNull { it?.mangaReview?.review() }, reviews?.pageInfo?.hasNextPage == true)
  }

  suspend fun threads(token: String, manga: Int, sort: ThreadSort, page: Int): Page<ForumThread> {
    val threads = pass(MangaThreadsQuery(manga, page, Optional.present(sort.raw)), token).Page
    return Page(threads?.threads.orEmpty().mapNotNull { it?.mangaThread?.thread() }, threads?.pageInfo?.hasNextPage == true)
  }

  /** Throws [Gone] once it was deleted. */
  suspend fun thread(token: String, id: Int): ForumThread =
    try {
      pass(OneThreadQuery(id), token).Thread?.mangaThread?.thread() ?: throw Gone()
    } catch (error: ApolloHttpException) {
      throw if (error.statusCode == 404) Gone() else error
    }

  /** A page of comments, each with all its replies, and which page is the last. */
  suspend fun comments(token: String, thread: Int, page: Int): Pair<Page<Node>, Int> {
    val comments = pass(ForumRepliesQuery(thread, page), token).Page
    val info = comments?.pageInfo
    return Page(comments?.threadComments.orEmpty().mapNotNull { it?.node() }, info?.hasNextPage == true) to (info?.lastPage ?: page)
  }

  /** Read anew each time. */
  suspend fun readDates(token: String, user: Int, manga: Int, rereading: Boolean): ReadDates {
    val pages = pass(MangaReadDatesQuery(user, manga), token)
    return readDates(
      pages.latest?.activities.orEmpty().mapNotNull { it?.readActivity },
      pages.earliest?.activities.orEmpty().mapNotNull { it?.readActivity },
      rereading,
    )
  }

  /** Only [edits] go out, so the rest stays as AniList has it. [names] are the custom lists. */
  suspend fun save(token: String, manga: Int, key: Int?, edits: Edits, names: List<String>): Entry {
    val change =
      SaveTrackingMutation(
        id = Optional.presentIfNotNull(key),
        mediaId = Optional.present(manga),
        status = Optional.presentIfNotNull(edits.status?.raw),
        progress = Optional.presentIfNotNull(edits.progress),
        score = Optional.presentIfNotNull(edits.score),
        startedAt = Optional.presentIfNotNull(edits.startedAt?.input()),
        completedAt = Optional.presentIfNotNull(edits.completedAt?.input()),
        customLists = Optional.presentIfNotNull(edits.lists),
      )
    val saved = send(client.mutation(change), token).SaveMediaListEntry
    val work = saved?.media?.mangaWork?.work() ?: throw ChangeRefused(null)
    return saved.mangaTracking.entry(work, names)
  }

  suspend fun delete(token: String, key: Int) = deleting { send(client.mutation(DeleteTrackingMutation(key)), token) }

  private suspend fun deleting(delete: suspend () -> Unit) {
    try {
      delete()
    } catch (refused: ChangeRefused) {
      // Already gone, which is what was asked.
      if (refused.status != 404) throw refused
    }
  }

  /** [names] is every custom list, in order: the ones left out are deleted. */
  suspend fun setLists(token: String, names: List<String>) {
    send(client.mutation(SetCustomListsMutation(Optional.present(names))), token).UpdateUser ?: throw ChangeRefused(null)
  }

  /** Never sent twice by itself, like the rest of what is written: it could post it again. */
  suspend fun comment(token: String, thread: Int, parent: Int?, text: String): Comment =
    send(
        client.mutation(
          SaveThreadCommentMutation(
            threadId = Optional.present(thread),
            parentCommentId = Optional.presentIfNotNull(parent),
            comment = Optional.present(text),
          )
        ),
        token,
      )
      .SaveThreadComment
      ?.comment() ?: throw ChangeRefused(null)

  suspend fun editComment(token: String, comment: Int, text: String) {
    val change = SaveThreadCommentMutation(id = Optional.present(comment), comment = Optional.present(text))
    send(client.mutation(change), token).SaveThreadComment ?: throw ChangeRefused(null)
  }

  suspend fun deleteComment(token: String, comment: Int) = deleting {
    val answer = send(client.mutation(DeleteThreadCommentMutation(comment)), token)
    if (answer.DeleteThreadComment?.deleted != true) throw ChangeRefused(null)
  }

  suspend fun startThread(token: String, manga: Int, title: String, post: String): ForumThread {
    val change =
      SaveThreadMutation(
        title = title,
        body = post,
        categories = Optional.present(listOf(MANGA_FORUM)),
        mediaCategories = Optional.present(listOf(manga)),
      )
    return send(client.mutation(change), token).SaveThread?.mangaThread?.thread() ?: throw ChangeRefused(null)
  }

  suspend fun deleteThread(token: String, thread: Int) = deleting {
    if (send(client.mutation(DeleteThreadMutation(thread)), token).DeleteThread?.deleted != true) throw ChangeRefused(null)
  }

  /** [comment] is negative for the opening post of a thread. */
  suspend fun flipLike(token: String, comment: Int): Like {
    val type = if (comment < 0) LikeableType.THREAD else LikeableType.THREAD_COMMENT
    val answer = send(client.mutation(ToggleLikeMutation(abs(comment), type)), token).ToggleLikeV2
    return answer?.onThreadComment?.let { Like(it.isLiked == true, it.likeCount) }
      ?: answer?.onThread?.let { Like(it.isLiked == true, it.likeCount) }
      ?: throw ChangeRefused(null)
  }

  suspend fun subscribe(token: String, thread: Int, yes: Boolean) {
    send(client.mutation(ToggleThreadSubscriptionMutation(thread, yes)), token).ToggleThreadSubscription ?: throw ChangeRefused(null)
  }

  suspend fun forget() {
    client.apolloStore.clearAll()
  }

  private suspend fun <D : Query.Data> ask(query: Query<D>, token: String): D =
    answer(client.query(query).fetchPolicy(FetchPolicy.NetworkOnly), token)

  /** Like [ask], leaving nothing in the cache. */
  private suspend fun <D : Query.Data> pass(query: Query<D>, token: String): D =
    answer(client.query(query).fetchPolicy(FetchPolicy.NetworkOnly).doNotStore(true), token)

  /** Throws [ChangeRefused] too: what the user changed is not worth sending again. */
  private suspend fun <D : Operation.Data> send(change: ApolloCall<D>, token: String): D =
    try {
      answer(change, token)
    } catch (error: ApolloHttpException) {
      throw if (error.passes()) error else ChangeRefused(error.statusCode)
    } catch (_: ApolloGraphQLException) {
      throw ChangeRefused(null)
    } catch (_: NoDataException) {
      throw ChangeRefused(null)
    }

  private suspend fun <D : Operation.Data> answer(call: ApolloCall<D>, token: String): D {
    val response = call.addHttpHeader("Authorization", "Bearer $token").execute()
    (response.exception as? ApolloHttpException)?.let { if (it.refusesToken()) throw TokenRefused() }
    // Not `dataOrThrow`, which hides the error inside another.
    response.exception?.let { throw it }
    return response.data ?: throw NoDataException(null)
  }

  /** Not [whole], a field the cache lacks is null. */
  private suspend fun <D : Query.Data> known(query: Query<D>, whole: Boolean = true): D? =
    client.query(query).fetchPolicy(FetchPolicy.CacheOnly).cacheMissesAsException(whole).execute().data
}

/** Every thread about a manga is in it, beside its manga. */
private const val MANGA_FORUM = 2

private fun MangaSearchQuery.Data.found(): Page<MangaItem> {
  val manga =
    Page?.media.orEmpty().mapNotNull {
      it?.run {
        mangaWork.work().item(mangaFigures.stats(), listed = mediaListEntry != null, mangaWork.coverImage?.extraLarge)
      }
    }
  return Page(manga, Page?.pageInfo?.hasNextPage == true)
}

private fun HomeActivityQuery.Data.read() = Page?.activities.orEmpty().mapNotNull { it?.onListActivity?.activity() }

/** Without the adult one: nothing adult is ever asked for. */
private fun GenresQuery.Data.read() = GenreCollection.orEmpty().filterNotNull().filter { it != "Hentai" }

private fun ViewerQuery.Data.viewer() = Viewer?.let { Viewer(it.id, it.name, it.avatar?.large) }

private suspend fun LibraryQuery.Data.read() =
  MediaListCollection?.let { withContext(Dispatchers.Default) { it.collection() } }

private fun FuzzyDay.input() =
  FuzzyDateInput(year = Optional.present(year), month = Optional.present(month), day = Optional.present(day))

// AniList closes its whole API with a 403.
private fun ApolloHttpException.passes() = statusCode == 429 || statusCode == 403 || statusCode >= 500

/** How long to wait before trying again. */
internal fun ApolloException.wait(): Duration =
  (this as? ApolloHttpException)
    ?.takeIf { it.statusCode == 429 }
    ?.headers
    ?.find { it.name.equals("Retry-After", ignoreCase = true) }
    ?.value
    ?.toIntOrNull()
    ?.seconds ?: 1.minutes

// A malformed query is a 400 too, and a block page can say anything.
private fun ApolloHttpException.refusesToken(): Boolean {
  val text = body?.use { it.readUtf8() }.orEmpty()
  return statusCode in 400..401 && "Invalid token" in text
}
