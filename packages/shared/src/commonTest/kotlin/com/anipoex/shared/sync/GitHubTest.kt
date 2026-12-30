package com.anipoex.shared.sync

import com.anipoex.shared.sync.SyncProblem.Kind
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.currentTime
import kotlinx.coroutines.test.runTest

private const val MANIFEST = "anipoex-manifest.json"
private const val PINS = "anipoex-pins.k3x9.json"

class GitHubTest {
  private val web = FakeGitHub()
  private var gist: String? = null
  private var now = 1_000L

  private fun target(id: String? = gist) =
    GistTarget(GitHub(web) { now }, web.token, id, Dispatchers.Unconfined) { gist = it }

  private suspend fun problem(answer: HttpAnswer): SyncProblem {
    web.gist("g", MANIFEST to "{}")
    web.answer = { answer }
    return assertFailsWith<SyncProblem> { target("g").list() }
  }

  @Test
  fun theGistIsFoundByItsManifest() = runTest {
    repeat(100) { web.gist("other-$it", "notes.md" to "x") }
    web.gist("g", MANIFEST to "{}", PINS to "pins")
    val target = target()
    assertEquals(listOf(MANIFEST, PINS), target.list())
    assertEquals("g", gist)
    assertEquals("pins", target.read(PINS))
    assertNull(target.read("anipoex-pins.gone.json"))
    assertEquals(101, web.gists.size)
  }

  @Test
  fun withNoneAPrivateOneIsMade() = runTest {
    web.gist("other", "notes.md" to "x")
    assertEquals(listOf(MANIFEST), target().list())
    assertEquals("{\n  \"app\": \"anipoex\",\n  \"format\": 1\n}\n", web.sync.files[MANIFEST])
    assertEquals(gist, web.gists.keys.last())
  }

  @Test
  fun anUnchangedGistDownloadsNothing() = runTest {
    web.gist("g", MANIFEST to "{}", PINS to "long enough")
    web.cutsAt = 5
    val target = target("g")
    repeat(3) {
      assertTrue(PINS in target.list())
      assertEquals("long enough", target.read(PINS))
    }
    assertEquals(1, web.calls.count { "/raw/" in it })
    val reads = web.asked.filter { "/raw/" !in it.url }
    assertEquals(listOf(null, "\"1\"", "\"1\""), reads.map { it.headers["If-None-Match"] })
    web.sync.files[PINS] = "another text"
    web.sync.version++
    target.list()
    assertEquals("another text", target.read(PINS))
  }

  /** The file is on another host, and its address is enough to read it. */
  @Test
  fun theTokenOnlyGoesToGitHubsApi() = runTest {
    web.gist("g", MANIFEST to "{}", PINS to "long enough")
    web.cutsAt = 5
    target("g").run {
      list()
      read(PINS)
    }
    val (api, raw) = web.asked.partition { it.url.startsWith("https://api.github.com/") }
    assertTrue(api.all { it.headers["Authorization"] == "Bearer ${web.token}" })
    assertEquals(listOf(emptyMap()), raw.map { it.headers })
  }

  @Test
  fun filesAreWrittenAndRemovedInOneCall() = runTest {
    web.gist("g", MANIFEST to "{}", "a.json" to "1", "b.json" to "2")
    val target = target("g")
    target.write(mapOf("a.json" to "new\n\"text\"", "c.json" to "3"))
    target.remove(listOf("b.json", "c.json"))
    target.remove(emptyList())
    assertEquals(mapOf(MANIFEST to "{}", "a.json" to "new\n\"text\""), web.sync.files.toMap())
    assertEquals(listOf("PATCH /gists/g", "PATCH /gists/g"), web.calls)
  }

  @Test
  fun aDeletedGistIsFoundOrMadeAgain() = runTest {
    web.gist("g", MANIFEST to "{}")
    val target = target("g")
    target.list()
    web.gists.clear()
    assertEquals(listOf(MANIFEST), target.list())
    assertEquals("made-0", gist)
    target.write(mapOf(PINS to "x"))
    assertEquals("x", web.sync.files[PINS])
  }

  @Test
  fun aRevokedTokenAndNoConnectionAreToldApart() = runTest {
    assertEquals(Kind.Auth, problem(HttpAnswer(401, emptyMap(), "")).kind)
    web.answer = offline
    assertEquals(Kind.Offline, assertFailsWith<SyncProblem> { target("g").list() }.kind)
    val broken = problem(HttpAnswer(502, emptyMap(), ""))
    assertEquals(Triple(Kind.Other, "GitHub answered 502", null), Triple(broken.kind, broken.message, broken.retryAt))
    // A hotel's page to sign in to its Wi-Fi.
    assertEquals(Kind.Offline, problem(HttpAnswer(200, emptyMap(), "<html>")).kind)
  }

  @Test
  fun aLimitSaysWhenToTryAgain() = runTest {
    val limited = problem(HttpAnswer(429, mapOf("retry-after" to "60"), ""))
    assertEquals("GitHub asked to wait; it tries again later", limited.message)
    assertEquals(61_000, limited.retryAt)
    val spent = mapOf("x-ratelimit-remaining" to "0", "x-ratelimit-reset" to "500")
    assertEquals(500_000, problem(HttpAnswer(403, spent, "")).retryAt)
    // The limit of writes says it only in words.
    val said = HttpAnswer(403, emptyMap(), """{"message":"You have exceeded a secondary rate limit"}""")
    assertEquals(301_000, problem(said).retryAt)
    assertNull(problem(HttpAnswer(403, emptyMap(), "{}")).retryAt)
  }

  @Test
  fun anAccountKnowsItsGist() = runTest {
    web.gist("g", MANIFEST to "{}")
    assertEquals(GitHubAccount("reader", "https://example.org/a.png", "g"), GitHub(web) { now }.account(web.token))
    web.answer = { if ("/gists" in it.url) HttpAnswer(404, emptyMap(), "") else null }
    val refused = assertFailsWith<SyncProblem> { GitHub(web) { now }.account(web.token) }
    assertEquals(Kind.Auth to "This token can't use your gists", refused.kind to refused.message)
    web.answer = { if ("/gists" in it.url) offline(it) else null }
    assertEquals(Kind.Offline, assertFailsWith<SyncProblem> { GitHub(web) { now }.account(web.token) }.kind)
  }

  private fun TestScope.flow() = DeviceFlow(web, "client") { currentTime }

  @Test
  fun theCodeIsPolledUntilItIsAccepted() = runTest {
    web.polls += listOf("authorization_pending", "slow_down")
    val flow = flow()
    val code = flow.code()
    assertEquals("ABCD-1234" to "https://github.com/login/device", code.userCode to code.address)
    assertEquals(web.token, flow.token(code))
    assertEquals(5_000L + 5_000 + 10_000, currentTime)
    assertEquals("""{"client_id":"client","scope":"gist"}""", web.asked.first().body)
  }

  @Test
  fun aDroppedRequestIsAMissedPoll() = runTest {
    val flow = flow()
    val code = flow.code()
    web.answer = { if (currentTime < 12_000) offline(it) else null }
    assertEquals(web.token, flow.token(code))
    assertEquals(15_000, currentTime)
  }

  @Test
  fun aDeniedOrExpiredCodeSaysSo() = runTest {
    val flow = flow()
    val code = flow.code()
    web.polls += "access_denied"
    assertEquals("Access was denied on GitHub", assertFailsWith<SyncProblem> { flow.token(code) }.message)
    repeat(200) { web.polls += "authorization_pending" }
    assertEquals("The code expired", assertFailsWith<SyncProblem> { flow.token(code) }.message)
    web.answer = { HttpAnswer(200, emptyMap(), """{"error":"x","error_description":"Unknown app"}""") }
    assertEquals("Unknown app", assertFailsWith<SyncProblem> { flow.code() }.message)
  }
}
