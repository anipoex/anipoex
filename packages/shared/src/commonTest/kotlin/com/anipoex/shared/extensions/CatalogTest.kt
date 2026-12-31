package com.anipoex.shared.extensions

import com.anipoex.shared.Settings
import com.anipoex.shared.section
import com.anipoex.shared.tracking.Notes
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.take
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import okio.ByteString.Companion.encodeUtf8

private const val A = "https://a.example.org"
private const val B = "https://b.example.org"

class CatalogTest {
  private val notes = Notes()
  private val web = FakeWeb()
  private val engine = InstallingEngine()

  /** Each extension as `pkg@version`. */
  private fun repo(home: String, key: String, vararg listed: String) {
    val entries =
      listed.map {
        val pkg = it.substringBefore('@')
        """{"name":"Source $pkg","packageName":"$pkg","resources":{"apkUrl":"$home/$it"},"extensionLib":"1.6",
        "versionName":"${it.substringAfter('@')}","sources":[{"id":"1","name":"Source $pkg","language":"en"}]}"""
      }
    val name = home.substringAfter("//").substringBefore('.').uppercase()
    web.files["$home/index.json"] =
      """{"name":"$name","signingKey":"$key","extensionList":{"extensions":$entries}}""".encodeUtf8()
  }

  private val settings = Settings(notes)

  private fun TestScope.open() =
    EngineCatalog(Extensions(engine), RepoReader(web), notes, backgroundScope, "en", settings)

  private suspend fun EngineCatalog.add(home: String) = trust(find("$home/index.json").repo!!).join()

  private suspend fun EngineCatalog.shows(vararg wanted: String) {
    val texts = wanted.toList()
    state.first { now ->
      !now.loading && texts == now.extensions.map { "${it.pkg} ${it.versions}${if (it.installed) " ✓" else ""}" }
    }
  }

  @Test
  fun aTrustedRepoOffersItsExtensionsAndIsKept() = runTest {
    repo(A, "key", "one@1.6.1", "two@1.6.1")
    val catalog = open()
    val found = catalog.find("$A/index.json")
    assertEquals("A", found.repo?.name)
    assertEquals(emptyList(), catalog.state.value.repos, "not before it is trusted")
    catalog.trust(found.repo!!).join()
    catalog.shows("one 1.6.1", "two 1.6.1")
    assertEquals(listOf("A"), open().state.value.repos.map { it.name })
  }

  @Test
  fun aRepoAlreadyAddedIsSaidAndNotRepeated() = runTest {
    repo(A, "key")
    val catalog = open()
    catalog.add(A)
    val again = catalog.find(" $A/index.json ")
    assertNull(again.repo)
    assertEquals("A is already added", again.problem)
    assertEquals("Couldn't read $B/repo.json (404)", catalog.find(B).problem)
  }

  @Test
  fun removingARepoKeepsWhatItInstalled() = runTest {
    repo(A, "key", "one@1.6.1", "two@1.6.1")
    val catalog = open()
    catalog.add(A)
    catalog.install("one").join()
    catalog.removeRepo(catalog.state.value.repos.single())
    catalog.shows("one 1.6.1 ✓")
    assertEquals(emptyList(), open().state.value.repos)
  }

  @Test
  fun aRepoAddedOnAnotherDeviceIsReadHere() = runTest {
    repo(A, "key", "one@1.6.1")
    repo(B, "key", "two@1.6.1")
    val catalog = open()
    catalog.add(A)
    val here = settings.table.read()
    val two = """{"baseUrl":"$B","name":"B","indexUrl":"$B/index.json","signingKey":"key","legacy":false,"color":"red"}"""
    val odd = """{"kind":"another"}"""
    val repos = here.getValue("extensions")["repos"].toString().removeSurrounding("[", "]")
    settings.table.write(here, mapOf("extensions" to section("""{"repos":[$repos,$two,$odd]}""")))
    catalog.shows("one 1.6.1", "two 1.6.1")
    catalog.removeRepo(catalog.state.value.repos.first())
    assertEquals(section("""{"repos":[$two,$odd]}"""), settings.section("extensions"))
  }

  @Test
  fun itInstallsUpdatesAndUninstalls() = runTest {
    repo(A, "key", "one@1.6.1")
    val catalog = open()
    catalog.add(A)
    catalog.install("one").join()
    catalog.shows("one 1.6.1 ✓")
    repo(A, "key", "one@1.6.2")
    catalog.refresh().join()
    catalog.shows("one 1.6.1 → 1.6.2 ✓")
    assertEquals(1, catalog.state.value.updates)
    catalog.update("one").join()
    catalog.shows("one 1.6.2 ✓")
    catalog.uninstall("one").join()
    catalog.shows("one 1.6.2")
  }

  @Test
  fun anUpdateComesFromTheRepoThatSignedIt() = runTest {
    repo(A, "other", "one@1.6.9")
    repo(B, "key", "one@1.6.2")
    engine.installed["one"] = installed("one")
    val catalog = open()
    catalog.add(A)
    catalog.shows("one 1.6.1 ✓")
    catalog.add(B)
    catalog.shows("one 1.6.1 → 1.6.2 ✓")
    assertEquals("B", catalog.state.value.extensions.single().repo)
    catalog.update("one").join()
    catalog.shows("one 1.6.2 ✓")
    assertEquals(emptyMap(), catalog.wanted.all, "an update chooses nothing")
  }

  @Test
  fun aRepoThatFailsLeavesTheOthers() = runTest {
    repo(A, "key", "one@1.6.1")
    repo(B, "key", "two@1.6.1")
    val catalog = open()
    catalog.add(A)
    catalog.add(B)
    web.files -= "$A/index.json"
    val problem = async { catalog.problems.first() }
    runCurrent()
    catalog.refresh().join()
    assertEquals("Couldn't load A", problem.await())
    // What it listed a moment ago is still worth showing.
    catalog.shows("one 1.6.1", "two 1.6.1")

    val fresh = open()
    fresh.refresh().join()
    fresh.shows("two 1.6.1")
  }

  @Test
  fun offlineTheSavedOnesShowAndItIsSaidOnce() = runTest {
    repo(A, "key", "one@1.6.1")
    repo(B, "key")
    val before = open()
    before.add(A)
    before.add(B)
    before.install("one").join()
    web.files.clear()
    val held = mutableListOf<() -> Unit>()
    engine.before = { _, _, answer -> null.also { held += answer } }
    val catalog = open()
    assertEquals(listOf("one"), catalog.state.value.extensions.map { it.pkg })
    val problem = async { catalog.problems.first() }
    runCurrent()
    val refresh = catalog.refresh()
    assertTrue(catalog.state.first { it.loading }.extensions.single().installed)
    runCurrent()
    held.single()()
    refresh.join()
    assertEquals("Couldn't load 2 repositories", problem.await())
  }

  @Test
  fun theUpdateCountDoesNotStartTheEngine() = runTest {
    repo(A, "key", "one@1.6.1")
    val before = open()
    before.add(A)
    before.install("one").join()
    repo(A, "key", "one@1.6.2")
    engine.asked.clear()
    val catalog = open()
    catalog.check().join()
    catalog.state.first { it.updates == 1 }
    assertEquals(emptyList(), engine.asked)
  }

  @Test
  fun aSlowOldLoadDoesNotReplaceANewOne() = runTest {
    val catalog = open()
    val held = mutableListOf<() -> Unit>()
    engine.before = { _, _, answer -> null.also { held += answer } }
    catalog.refresh()
    runCurrent()
    val second = catalog.refresh()
    runCurrent()
    held[1]()
    engine.installed["late"] = installed("late")
    held[0]()
    second.join()
    assertTrue("late" !in notes.written.toString())
  }

  @Test
  fun aSecondTapOnTheSameOneIsIgnored() = runTest {
    repo(A, "key", "one@1.6.1", "two@1.6.1")
    val catalog = open()
    catalog.add(A)
    catalog.shows("one 1.6.1", "two 1.6.1")
    engine.asked.clear()
    val held = mutableListOf<() -> Unit>()
    engine.before = { _, _, answer -> null.also { held += answer } }
    val first = catalog.install("one")
    val other = catalog.install("two")
    catalog.install("one").join()
    val running = catalog.state.first { now -> now.extensions.all { it.operation == Operation.Installing } }
    assertEquals(2, running.extensions.size)
    runCurrent()
    assertEquals(listOf("install one"), engine.asked, "one at a time")
    held[0]()
    first.join()
    runCurrent()
    held[1]()
    other.join()
    catalog.shows("one 1.6.1 ✓", "two 1.6.1 ✓")
    assertTrue(catalog.state.value.extensions.all { it.operation == null })
  }

  @Test
  fun aFailedInstallSaysWhyAndFreesTheRow() = runTest {
    repo(A, "key", "one@1.6.1")
    val catalog = open()
    catalog.add(A)
    catalog.shows("one 1.6.1")
    engine.before = { method, _, answer ->
      if (method == "install") "It isn't signed by the repo key" else null.also { answer() }
    }
    val problem = async { catalog.problems.first() }
    runCurrent()
    catalog.install("one").join()
    assertEquals("Couldn't install Source one: It isn't signed by the repo key", problem.await())
    assertNull(catalog.state.first { now -> now.extensions.all { it.operation == null } }.extensions.single().operation)
  }

  @Test
  fun updateAllGoesOnAfterSomeFail() = runTest {
    repo(A, "key", "one@1.6.2", "two@1.6.2", "three@1.6.2")
    for (pkg in listOf("one", "two", "three")) engine.installed[pkg] = installed(pkg)
    val catalog = open()
    catalog.add(A)
    catalog.shows("one 1.6.1 → 1.6.2 ✓", "two 1.6.1 → 1.6.2 ✓", "three 1.6.1 → 1.6.2 ✓")
    engine.before = { method, pkg, answer ->
      if (method == "install" && pkg != "three") "No" else null.also { answer() }
    }
    val problem = async { catalog.problems.take(1).toList() }
    runCurrent()
    catalog.updateAll().join()
    assertEquals(listOf("Couldn't update 2 extensions"), problem.await())
    catalog.shows("one 1.6.1 → 1.6.2 ✓", "two 1.6.1 → 1.6.2 ✓", "three 1.6.2 ✓")
  }

  @Test
  fun aBuildOfAnotherPackageIsNotListedTwice() = runTest {
    repo(A, "key", "one@1.6.1")
    engine.installed["two"] = installed("two", "1.6.0")
    engine.holds = "two"
    val catalog = open()
    catalog.add(A)
    catalog.install("one").join()
    catalog.shows("one 1.6.1", "two 1.6.1 ✓")
  }

  @Test
  fun aSavedRepoThatDoesNotReadLeavesTheRest() = runTest {
    notes.write(
      "extensions",
      """{"repos":[{"name":"Broken"},{"baseUrl":"$A","name":"A","signingKey":"key"}]}""",
    )
    assertEquals(listOf(Repo(A, "A", "key", "$A/repo.json", legacy = true)), open().state.value.repos)
  }

  @Test
  fun aSavedRepoKeepsEveryField() = runTest {
    val catalog = open()
    catalog.trust(Repo(A, "A", "key", "$A/repo.json", legacy = true)).join()
    val saved = notes.written.getValue("extensions")
    for (field in listOf("\"legacy\":true", "\"indexUrl\":\"$A/repo.json\"")) assertTrue(field in saved, saved)
  }

  /** As another device left them. */
  private suspend fun EngineCatalog.pull(vararg changes: Pair<String, Wanted?>) =
    wanted.write(wanted.read(), mapOf(*changes))

  @Test
  fun whatTheUserInstallsIsWantedEverywhere() = runTest {
    repo(A, "key", "one@1.6.1", "two@1.6.1")
    val catalog = open()
    catalog.add(A)
    catalog.install("one").join()
    catalog.install("two").join()
    catalog.uninstall("two").join()
    assertEquals(mapOf("one" to Wanted("Source one", "key")), catalog.wanted.all)
    assertEquals(catalog.wanted.all, open().wanted.all)
    engine.before = { _, _, _ -> "No" }
    catalog.uninstall("one").join()
    assertEquals(setOf("one"), catalog.wanted.all.keys, "it is still here")
  }

  @Test
  fun itInstallsWhatAnotherDeviceDidFromTheRepoWithItsKey() = runTest {
    repo(A, "other", "one@1.6.9")
    repo(B, "key", "one@1.6.2", "two@1.6.1")
    val catalog = open()
    catalog.add(A)
    catalog.add(B)
    catalog.pull("one" to Wanted("Their name", "key"), "two" to Wanted("Two", "key"))
    assertEquals(listOf("Installed 2 extensions from your other devices"), catalog.follow(emptySet()))
    assertEquals("\"key\"", section(engine.installed.getValue("one"))["signingKey"].toString())
    assertEquals(Wanted("Their name", "key"), catalog.wanted.all["one"], "no news for the others")
    assertEquals(emptyList(), catalog.follow(emptySet()))
  }

  @Test
  fun withoutTheirRepoItWaitsButTheUserCanTakeAnother() = runTest {
    repo(A, "other", "one@1.6.9")
    val catalog = open()
    catalog.add(A)
    catalog.pull("one" to Wanted("One", "key"))
    assertEquals(emptyList(), catalog.follow(emptySet()))
    assertEquals(emptySet(), engine.installed.keys)
    catalog.install("one").join()
    assertEquals(mapOf("one" to Wanted("Source one", "other")), catalog.wanted.all)
  }

  @Test
  fun itRemovesOnlyWhatWasTakenOffElsewhere() = runTest {
    repo(A, "key", "one@1.6.1", "two@1.6.1")
    val catalog = open()
    catalog.add(A)
    catalog.install("one").join()
    catalog.install("two").join()
    catalog.pull("one" to null, "two" to null)
    assertEquals(listOf("Removed 1 extension as on your other devices"), catalog.follow(setOf("one")))
    assertEquals(setOf("two"), engine.installed.keys)
    assertEquals(setOf("two"), catalog.wanted.all.keys, "one from before the list joins it")
  }

  @Test
  fun aFailedOneIsNotTriedAfterEachSync() = runTest {
    repo(A, "key", "one@1.6.1")
    val catalog = open()
    catalog.add(A)
    catalog.pull("one" to Wanted("One", "key"), "gone" to Wanted("Gone", "key"))
    engine.before = { _, _, _ -> "No" }
    val problem = async { catalog.problems.first() }
    runCurrent()
    assertEquals(emptyList(), catalog.follow(emptySet()))
    assertEquals("Couldn't install Source one: No", problem.await(), "nothing about the one no repository lists")
    engine.asked.clear()
    catalog.follow(emptySet())
    assertEquals(emptyList(), engine.asked)
    engine.before = { _, _, answer -> null.also { answer() } }
    assertEquals(1, open().follow(emptySet()).size, "the next start tries again")
  }

  @Test
  fun anotherVersionsFieldsAreNoReasonToMissOne() = runTest {
    val table = open().wanted
    assertEquals(Wanted("One", "key"), table.decode(section("""{"name":"One","signingKey":"key","since":3}""")))
    assertEquals(Wanted("One"), table.decode(section("""{"name":"One"}""")))
    assertNull(table.decode(section("""{"title":"One"}""")))
    val seen = table.read()
    table.write(seen, mapOf("one" to Wanted("One", "key")))
    assertEquals(emptySet(), table.write(seen, mapOf("one" to null)), "it changed meanwhile")
  }

  @Test
  fun nothingToFollowAsksNothing() = runTest {
    repo(A, "key", "one@1.6.1")
    val catalog = open()
    catalog.add(A)
    catalog.install("one").join()
    engine.asked.clear()
    web.asked.clear()
    assertEquals(emptyList(), catalog.follow(emptySet()))
    assertEquals(emptyList(), engine.asked + web.asked)
  }
}
