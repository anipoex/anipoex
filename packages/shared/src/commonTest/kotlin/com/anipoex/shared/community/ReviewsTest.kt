package com.anipoex.shared.community

import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.Device
import com.anipoex.shared.anilist.FakeAniList
import com.anipoex.shared.anilist.json
import com.anipoex.shared.anilist.offline
import com.anipoex.shared.anilist.viewer
import com.anipoex.shared.detail.DetailState
import com.anipoex.shared.detail.Details
import com.anipoex.shared.detail.detail
import com.anipoex.shared.detail.page
import com.anipoex.shared.library.MemoryStore
import com.anipoex.shared.session.Session
import com.anipoex.shared.tracking.ReadDates
import com.apollographql.apollo.api.http.HttpResponse
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlin.time.Instant
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest

private fun review(id: Int) =
  """{"__typename":"Review","id":$id,"summary":"Review $id","score":80,"rating":12,"siteUrl":"https://example.com/$id",
  "user":{"__typename":"User","id":$id,"name":"Reader $id","avatar":{"__typename":"UserAvatar","medium":"a.png"}}}"""

private fun reviews(ids: Iterable<Int>, next: Boolean = true) =
  """"reviews":{"__typename":"ReviewConnection","pageInfo":{"__typename":"PageInfo","hasNextPage":$next},
  "nodes":[${ids.joinToString(transform = ::review)}]}"""

private fun answered(ids: Iterable<Int>, next: Boolean = true) =
  json(200, """{"data":{"Media":{"__typename":"Media","id":1,${reviews(ids, next)}}}}""")

class ReviewsTest {
  private var answer: suspend () -> HttpResponse = { answered(1..10) }
  private var now = Instant.fromEpochSeconds(0)
  private val aniList = FakeAniList {
    when (it) {
      "Viewer" -> viewer()
      "MangaReviews" -> answer()
      else -> error(it)
    }
  }
  private val asked
    get() = aniList.asked.count { it == "MangaReviews" }

  private val details =
    object : Details {
      override val state = MutableStateFlow(DetailState())
      var retried = 0

      override fun open(manga: Int) = Unit

      override fun retry() = null.also { retried++ }

      override suspend fun readDates(manga: Int) = ReadDates()
    }

  private suspend fun show(manga: Int, ids: Iterable<Int>) {
    val answer = AniList(Device(), FakeAniList { page(manga, more = "," + reviews(ids)) }).manga("abc", manga).detail()
    details.state.value = DetailState(answer)
  }

  private fun test(body: suspend TestScope.(Reviews) -> Unit) =
    runTest(timeout = 10.seconds) {
      val client = AniList(Device(), aniList)
      val session = Session(MemoryStore("abc"), "5", client, backgroundScope)
      body(AniListReviews(client, session, details, backgroundScope, Pace { now }))
    }

  private suspend fun Reviews.settled() = state.first { !it.loading }

  private val Paged<Review>.ids
    get() = items.map { it.id }

  @Test
  fun theFirstOnesComeWithTheManga() = test { reviews ->
    show(1, 1..2)
    runCurrent()
    assertEquals(listOf(1, 2), reviews.state.value.ids)
    assertTrue(reviews.state.value.ended, "fewer than three")
    reviews.more()
    assertEquals(0, asked)
  }

  @Test
  fun aRepeatedReviewShowsOnce() = test { reviews ->
    show(1, 1..3)
    runCurrent()
    reviews.more()
    reviews.more()
    assertEquals((1..10).toList(), reviews.settled().ids)
    assertEquals(1, asked, "one page at a time")
    answer = { answered(10..12, next = false) }
    reviews.more()
    assertEquals((1..12).toList(), reviews.settled().ids)
    assertTrue(reviews.state.value.ended)
  }

  @Test
  fun aFailedPageKeepsWhatIsShownAndWaitsForATap() = test { reviews ->
    show(1, 1..3)
    runCurrent()
    answer = { offline() }
    reviews.more()
    assertTrue(reviews.settled().failed)
    assertEquals(listOf(1, 2, 3), reviews.state.value.ids)
    answer = { answered(1..10) }
    reviews.more()
    assertEquals(1, asked)
    reviews.more(tapped = true)
    assertEquals(10, reviews.settled().items.size)
    assertFalse(reviews.state.value.failed)
  }

  @Test
  fun pastFivePagesAMinuteItWaitsForATap() = test { reviews ->
    show(1, 1..3)
    runCurrent()
    repeat(6) {
      reviews.more()
      reviews.settled()
    }
    assertEquals(5 to true, asked to reviews.state.value.paused)
    reviews.more(tapped = true)
    assertFalse(reviews.settled().paused)
    now += 2.minutes
    reviews.more()
    reviews.settled()
    assertEquals(7, asked)
  }

  @Test
  fun aRateLimitWaitsForATap() = test { reviews ->
    show(1, 1..3)
    runCurrent()
    answer = { json(429, "{}") }
    reviews.more()
    val state = reviews.settled()
    assertEquals(true to false, state.paused to state.failed)
  }

  @Test
  fun aPageOfTheLastMangaNeverLandsOnThisOne() = test { reviews ->
    show(1, 1..3)
    runCurrent()
    val late = CompletableDeferred<HttpResponse>()
    answer = { late.await() }
    reviews.more()
    runCurrent()
    show(2, 21..23)
    runCurrent()
    late.complete(answered(1..10))
    runCurrent()
    assertEquals(listOf(21, 22, 23), reviews.state.value.ids)
    assertFalse(reviews.state.value.loading)
  }

  @Test
  fun aMangaThatDidNotLoadIsAskedAgain() = test { reviews ->
    details.state.value = DetailState(failed = true)
    runCurrent()
    assertTrue(reviews.state.value.failed)
    reviews.more(tapped = true)
    assertEquals(1, details.retried)
  }

  @Test
  fun aReviewIsReadAsOneSentence() {
    val review = Review(1, "Mika", null, 80, 12, "Slow but great", "")
    assertEquals("Slow but great. By Mika, scored 80 out of 100, 12 found it helpful", review.spoken)
    assertEquals("Why? By Mika, 12 found it helpful", review.copy(summary = "Why?", score = null).spoken)
  }
}
