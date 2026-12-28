package com.anipoex.shared.session

import com.anipoex.shared.anilist.AniList
import com.apollographql.apollo.api.http.HttpRequest
import com.apollographql.apollo.api.http.HttpResponse
import com.apollographql.apollo.exception.ApolloNetworkException
import com.apollographql.apollo.network.http.HttpEngine
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.test.runTest
import okio.Buffer

private class MemoryStore(var token: String? = null, val works: Boolean = true) : TokenStore {
  override fun read() = token

  override fun write(token: String?): Boolean {
    if (works) this.token = token
    return works
  }
}

private class FakeAniList(var answer: suspend () -> HttpResponse) : HttpEngine {
  val tokens = mutableListOf<String?>()

  override suspend fun execute(request: HttpRequest): HttpResponse {
    tokens += request.headers.find { it.name == "Authorization" }?.value
    return answer()
  }
}

private fun json(status: Int, body: String) =
  HttpResponse.Builder(status)
    .addHeader("Content-Type", "application/json")
    .body(Buffer().writeUtf8(body))
    .build()

private fun viewer() =
  json(200, """{"data":{"Viewer":{"__typename":"User","id":7,"name":"Reader","avatar":{"__typename":"UserAvatar","large":"a.png"}}}}""")

private fun refused() = json(400, """{"data":null,"errors":[{"message":"Invalid token","status":400}]}""")

private fun offline(): HttpResponse = throw ApolloNetworkException("offline")

private const val REDIRECT = "anipoex://auth#access_token=abc&token_type=Bearer"
private val reader = SessionState.SignedIn(Viewer(7, "Reader", "a.png"))

class SessionTest {
  private val aniList = FakeAniList { viewer() }

  private fun CoroutineScope.session(store: TokenStore) = Session(store, "5", AniList(aniList), this)

  @Test
  fun signingInSavesTheTokenAndLoadsTheViewer() = runTest {
    val store = MemoryStore()
    val session = session(store)
    assertEquals(SessionState.SignedOut(), session.state.value)

    session.settle(REDIRECT).join()

    assertEquals("abc", store.token)
    assertEquals(reader, session.state.value)
    assertEquals(listOf<String?>("Bearer abc"), aniList.tokens)
  }

  @Test
  fun theSignInPageCarriesTheClient() = runTest {
    val url = session(MemoryStore()).signInUrl
    assertEquals("client_id=5&response_type=token", url.substringAfter("?"))
  }

  @Test
  fun closingTheWindowLeavesYouSignedOut() = runTest {
    val store = MemoryStore()
    val session = session(store)
    session.settle(null).join()
    session.settle("anipoex://auth?error=access_denied").join()

    assertEquals(SessionState.SignedOut(), session.state.value)
    assertNull(store.token)
  }

  @Test
  fun aSecondWindowClosedKeepsTheSession() = runTest {
    val session = session(MemoryStore())
    session.settle(REDIRECT).join()
    aniList.answer = { offline() }
    session.settle(null).join()
    session.settle("anipoex://auth").join()
    assertEquals(reader, session.state.value)
  }

  @Test
  fun anAnswerWithoutTokenSaysSo() = runTest {
    val session = session(MemoryStore())
    session.settle("anipoex://auth").join()
    assertNotNull(assertIs<SessionState.SignedOut>(session.state.value).problem)
  }

  @Test
  fun aTokenThatCannotBeSavedSaysSo() = runTest {
    val session = session(MemoryStore(works = false))
    session.settle(REDIRECT).join()
    assertNotNull(assertIs<SessionState.SignedOut>(session.state.value).problem)
  }

  @Test
  fun startsSignedInWithoutNetwork() = runTest {
    aniList.answer = { offline() }
    val store = MemoryStore("abc")
    val session = session(store)
    assertEquals(SessionState.SignedIn(), session.state.value)

    session.refresh().join()

    assertEquals(SessionState.SignedIn(), session.state.value)
    assertEquals("abc", store.token)
  }

  @Test
  fun aRevokedTokenSignsOut() = runTest {
    aniList.answer = { refused() }
    val store = MemoryStore("abc")
    val session = session(store)
    session.refresh().join()

    assertNotNull(assertIs<SessionState.SignedOut>(session.state.value).problem)
    assertNull(store.token)
  }

  @Test
  fun anyOtherRefusalKeepsTheSession() = runTest {
    val store = MemoryStore("abc")
    val session = session(store)
    for (answer in
      listOf(
        json(400, """{"errors":[{"message":"validation","status":400}]}"""),
        json(403, "<html>Invalid token</html>"),
        json(200, "<html>"),
        json(200, """{"data":null,"errors":[{"message":"Too Many Requests.","status":429}]}"""),
      )) {
      aniList.answer = { answer }
      session.refresh().join()
      assertEquals(SessionState.SignedIn(), session.state.value)
      assertEquals("abc", store.token)
    }
  }

  @Test
  fun anAnswerAfterSigningOutIsDropped() = runTest {
    val reply = CompletableDeferred<HttpResponse>()
    aniList.answer = { reply.await() }
    val store = MemoryStore("abc")
    val session = session(store)
    val load = session.refresh()
    session.signOut()
    reply.complete(viewer())
    load.join()

    assertEquals(SessionState.SignedOut(), session.state.value)
    assertNull(store.token)
  }
}
