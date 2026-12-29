package com.anipoex.shared.extensions

import com.apollographql.apollo.api.http.HttpRequest
import com.apollographql.apollo.api.http.HttpResponse
import com.apollographql.apollo.network.http.HttpEngine
import com.anipoex.shared.anilist.offline
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlinx.coroutines.test.runTest
import okio.Buffer
import okio.ByteString
import okio.ByteString.Companion.encodeUtf8
import okio.GzipSink
import okio.buffer
import okio.use

private const val HOME = "https://example.org/repo"
private const val STORE = "https://example.org/v2"
private const val NOT_A_REPO = "This isn't an extension repository"
private val KEY = "ab".repeat(32)
private val LEGACY = Repo(HOME, "Example", KEY, "$HOME/repo.json", legacy = true, website = "https://example.org/")

private fun meta(more: String = "") =
  """{"meta":{"name":"Example","website":"https://example.org/","signingKeyFingerprint":"$KEY"}$more}""".encodeUtf8()

private fun v1(vararg more: String) =
  (listOf(
      """{"name":"Source A","pkg":"p.a","apk":"a-v1.4.26.apk","lang":"all","code":26,"version":"1.4.26","nsfw":1,
      "sources":[{"name":"Source A","lang":"es","id":"1234567890123456789","baseUrl":"https://a.example.org"}]}"""
    ) + more)
    .toString()
    .encodeUtf8()

private fun v2(pkg: String, warning: String? = "CONTENT_WARNING_NSFW", site: String = "https://b.example.org") =
  """{"name":"Source B","packageName":"$pkg","resources":{"apkUrl":"$STORE/b.apk","iconUrl":"$STORE/b.png","jarUrl":"x"},
  "extensionLib":"1.6","versionCode":"106004","versionName":"1.6.4",${warning?.let { "\"contentWarning\":\"$it\"," }.orEmpty()}
  "sources":[{"id":"${Long.MAX_VALUE}","name":"Source B","language":"all","homeUrl":"$site"}]}"""

private fun store(vararg entries: String, more: String = "") =
  """{"name":"Example","signingKey":"${KEY.uppercase()}","extensionList":{"extensions":[${entries.joinToString()}]}$more}""".encodeUtf8()

private val protoList =
  Proto.bytes(
    1,
    Proto.of(
      Proto.text(1, "Source B"),
      Proto.text(2, "p.b"),
      Proto.bytes(3, Proto.of(Proto.text(1, "$STORE/b.apk"), Proto.text(2, "$STORE/b.png"))),
      Proto.text(4, "1.6"),
      Proto.int(5, 106004),
      Proto.text(6, "1.6.4"),
      Proto.int(7, 3),
      Proto.bytes(
        8,
        Proto.of(
          Proto.int(1, Long.MAX_VALUE),
          Proto.text(2, "Source B"),
          Proto.text(3, "all"),
          Proto.text(4, "https://b.example.org"),
          Proto.text(5, "https://mirror.example.org"),
        ),
      ),
    ),
  )

private fun proto(vararg more: ByteString) =
  Proto.of(Proto.text(1, "Example"), Proto.text(2, "EX"), Proto.text(3, KEY), Proto.int(50, 7), *more)

private fun ByteString.gzipped(): ByteString {
  val out = Buffer()
  GzipSink(out).buffer().use { it.write(this) }
  return out.readByteString()
}

class RepoReaderTest {
  private suspend fun problem(address: String, web: HttpEngine) =
    assertFailsWith<RepoProblem> { RepoReader(web).repo(address) }.message

  @Test
  fun aFolderMeansItsRepoJson() = runTest {
    for (tail in listOf("", "/", "// ")) {
      val web = FakeWeb("$HOME/repo.json" to meta())
      assertEquals(LEGACY, RepoReader(web).repo(HOME + tail))
      assertEquals(listOf("$HOME/repo.json"), web.asked)
    }
  }

  @Test
  fun aFileAddressIsReadAsGiven() = runTest {
    val web = FakeWeb("$STORE/index.json" to store(v2("p.b")))
    assertEquals(Repo(STORE, "Example", KEY, "$STORE/index.json", legacy = false), RepoReader(web).repo("$STORE/index.json"))
  }

  @Test
  fun aGitHubPageIsReadFromItsRawFile() = runTest {
    val web = FakeWeb("https://raw.githubusercontent.com/example/repo/main/repo.json" to meta())
    RepoReader(web).repo("https://github.com/example/repo/raw/main/repo.json")
  }

  @Test
  fun plainHttpIsRefused() = runTest {
    val web = FakeWeb("$HOME/repo.json" to meta(""","index_v2":"http://example.org/index.pb""""))
    assertEquals("Repository URLs must use https", problem("http://example.org/repo", web))
    assertEquals(emptyList(), web.asked)
    assertEquals("Repository URLs must use https", problem(HOME, web))
  }

  @Test
  fun aV1ListTakesNameAndKeyFromRepoJson() = runTest {
    val web = FakeWeb("$HOME/index.min.json" to v1(), "$HOME/repo.json" to meta())
    val repo = RepoReader(web).repo("$HOME/index.min.json")
    assertEquals(LEGACY, repo)
    val source = RepoSource(1234567890123456789, "Source A", "es", "https://a.example.org")
    assertEquals(
      listOf(RepoEntry("p.a", "Source A", "1.4.26", "1.4", "$HOME/apk/a-v1.4.26.apk", "$HOME/icon/p.a.png", true, listOf(source))),
      RepoReader(web).entries(repo),
    )
    val elsewhere = FakeWeb("$HOME/index.json" to v1())
    assertEquals("Add this repository by its index.min.json URL", problem("$HOME/index.json", elsewhere))
  }

  @Test
  fun aLegacyRepoFollowsItsV2Index() = runTest {
    val web =
      FakeWeb("$HOME/repo.json" to meta(""","index_v2":"$STORE/index.json""""), "$STORE/index.json" to store(v2("p.b")))
    assertEquals("$STORE/index.json", RepoReader(web).repo(HOME).indexUrl)
  }

  @Test
  fun aLoopOfIndexesEnds() = runTest {
    val web = FakeWeb("$HOME/repo.json" to meta(""","index_v2":"$HOME/repo.json""""))
    assertEquals(NOT_A_REPO, problem(HOME, web))
  }

  @Test
  fun aV2StoreReadsTheSameFromJsonAndProtobuf() = runTest {
    val contact = Proto.bytes(4, Proto.text(1, "https://example.org/"))
    val web =
      FakeWeb(
        "$STORE/a.json" to store(v2("p.b"), more = ""","contact":{"website":"https://example.org/"}"""),
        "$STORE/a.pb" to proto(contact, Proto.bytes(101, protoList)),
        "$STORE/b.json" to """{"name":"Example","signingKey":"$KEY","extensionListUrl":"$STORE/list.json"}""".encodeUtf8(),
        "$STORE/list.json" to """{"extensions":[${v2("p.b")}]}""".encodeUtf8(),
        "$STORE/b.pb" to proto(Proto.text(102, "$STORE/list.pb")),
        "$STORE/list.pb" to protoList,
      )
    val reader = RepoReader(web)
    val source = RepoSource(Long.MAX_VALUE, "Source B", "all", "https://b.example.org")
    val entry = RepoEntry("p.b", "Source B", "1.6.4", "1.6", "$STORE/b.apk", "$STORE/b.png", true, listOf(source))
    for (file in listOf("a.json", "a.pb", "b.json", "b.pb")) {
      val repo = reader.repo("$STORE/$file")
      assertEquals(if (file[0] == 'a') "https://example.org/" else null, repo.website, file)
      assertEquals(listOf(entry), reader.entries(repo), file)
    }
  }

  @Test
  fun aGzippedIndexIsUnzipped() = runTest {
    val whole = proto(Proto.bytes(101, protoList)).gzipped()
    val web = FakeWeb("$STORE/index.pb" to whole, "$STORE/half.pb" to whole.substring(0, whole.size / 2))
    val repo = RepoReader(web).repo("$STORE/index.pb")
    assertEquals(1, RepoReader(web).entries(repo).size)
    assertEquals("This repository index is corrupt", problem("$STORE/half.pb", web))
  }

  @Test
  fun aSourceIdKeepsEveryDigit() = runTest {
    val list =
      Proto.bytes(
        1,
        Proto.of(
          Proto.text(1, "Source B"),
          Proto.text(2, "p.b"),
          Proto.bytes(3, Proto.text(1, "$STORE/b.apk")),
          Proto.text(4, "1.6"),
          Proto.text(6, "1.6.4"),
          Proto.bytes(8, Proto.of(Proto.int(1, -5), Proto.text(2, "Source B"), Proto.text(3, "en"))),
        ),
      )
    val web = FakeWeb("$STORE/index.pb" to proto(Proto.bytes(101, list)))
    val reader = RepoReader(web)
    val entry = reader.entries(reader.repo("$STORE/index.pb")).single()
    assertEquals(-5, entry.sources.single().id)
    assertFalse(entry.nsfw, "no warning counts as safe")
  }

  @Test
  fun aBrokenEntryIsSkippedAndTheRestStay() = runTest {
    val web =
      FakeWeb(
        "$STORE/index.json" to
          store("""{"name":"Broken","packageName":"p.x"}""", "7", v2("p.b"), v2("p.c", "CONTENT_WARNING_NEW"), v2("p.d", null)),
        "$HOME/index.min.json" to v1("""{"name":"Broken"}""", "null"),
      )
    val reader = RepoReader(web)
    val found = reader.entries(reader.repo("$STORE/index.json"))
    assertEquals(mapOf("p.b" to true, "p.c" to false, "p.d" to false), found.associate { it.pkg to it.nsfw })
    assertEquals(listOf("p.a"), reader.entries(LEGACY).map { it.pkg })
  }

  @Test
  fun somethingElseIsNotARepository() = runTest {
    val web =
      FakeWeb(
        "$STORE/a.json" to """{"meta":{"name":"x"}}""".encodeUtf8(),
        "$STORE/b.json" to """{"name":"x"}""".encodeUtf8(),
        "$STORE/c.pb" to Proto.text(1, "x"),
        "$STORE/d.html" to "<html></html>".encodeUtf8(),
        "$STORE/e.json" to ByteString.EMPTY,
        "$STORE/f.json" to "{".encodeUtf8(),
      )
    for (file in web.files.keys) assertEquals(NOT_A_REPO, problem(file, web), file)
    assertEquals("Couldn't read $HOME/repo.json (404)", problem(HOME, web))
  }

  @Test
  fun withoutConnectionItSaysSo() = runTest {
    val nothing =
      object : HttpEngine {
        override suspend fun execute(request: HttpRequest): HttpResponse = offline()
      }
    assertEquals("Couldn't reach example.org", problem(HOME, nothing))
  }

  @Test
  fun aWebsiteThatIsNotHttpIsDropped() = runTest {
    val site = "javascript:alert(1)"
    val web = FakeWeb("$STORE/index.json" to store(v2("p.b", site = site), more = ""","contact":{"website":"$site"}"""))
    val repo = RepoReader(web).repo("$STORE/index.json")
    assertNull(repo.website)
    assertNull(RepoReader(web).entries(repo).single().sources.single().homeUrl)
  }

  @Test
  fun anAddressTheSystemRefusesIsSaid() = runTest {
    val picky =
      object : HttpEngine {
        override suspend fun execute(request: HttpRequest): HttpResponse =
          throw IllegalArgumentException("Invalid URL host")
      }
    assertEquals("Couldn't reach foo bar", problem("https://foo bar", picky))
  }

  @Test
  fun aHugeIndexIsRefusedZippedOrNot() = runTest {
    val huge = Buffer().apply { repeat(9) { write(ByteArray(1 shl 20)) } }.readByteString()
    val web = FakeWeb("$STORE/a.pb" to huge, "$STORE/b.pb" to huge.gzipped())
    for (file in web.files.keys) assertEquals("This repository index is too big", problem(file, web), file)
  }

  @Test
  fun anAnswerWithoutAListIsNotAnEmptyRepo() = runTest {
    val error = """{"error":"busy"}""".encodeUtf8()
    val web =
      FakeWeb("$STORE/a.json" to error, "$STORE/b.json" to ByteString.EMPTY, "$STORE/c.pb" to proto())
    for (file in web.files.keys) {
      val inside = Repo(STORE, "Example", KEY, file, legacy = false)
      assertFailsWith<RepoProblem>(file) { RepoReader(web).entries(inside) }
      if (file.endsWith("c.pb")) continue
      assertFailsWith<RepoProblem>(file) { RepoReader(web).entries(inside.copy(extensionListUrl = file)) }
    }
  }

  @Test
  fun anEmptyAddressIsNone() = runTest {
    val web =
      FakeWeb(
        "$STORE/index.json" to store(v2("p.b"), more = ""","extensionListUrl":"""""),
        "$HOME/repo.json" to meta(""","index_v2":"""""),
      )
    assertNull(RepoReader(web).repo("$STORE/index.json").extensionListUrl)
    assertEquals(LEGACY, RepoReader(web).repo(HOME))
  }

  @Test
  fun anIconThatIsNotFromTheWebIsDropped() = runTest {
    val local = store(v2("p.b")).utf8().replace(Regex(""""iconUrl":"[^"]*"""), """"iconUrl":"file:////server/x.png""")
    val web = FakeWeb("$STORE/index.json" to local.encodeUtf8())
    val repo = RepoReader(web).repo("$STORE/index.json")
    assertNull(RepoReader(web).entries(repo).single().iconUrl)
  }
}
