package com.anipoex.shared.extensions

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.measureTime

private val REPO = Repo("https://example.org", "Example", "key", "https://example.org/repo.json", legacy = true)

private fun entry(pkg: String, vararg langs: String, lib: String = "1.6", version: String = "$lib.1") =
  RepoEntry(
    pkg,
    "Source $pkg",
    version,
    lib,
    "https://example.org/$pkg.apk",
    null,
    false,
    langs.map { RepoSource(1, "Source $pkg", it, null) },
  )

private fun local(pkg: String, vararg langs: String, key: String = "key", version: String = "1.6.1") =
  InstalledExtension(pkg, "Source $pkg", version, key, null, langs.map { Source("1", "Source $pkg", it) })

class ExtensionTest {
  private fun state(installed: List<InstalledExtension>, vararg entries: RepoEntry) =
    CatalogState(extensions(listOf(REPO to entries.toList()), installed), languages = yours(installed, "en"))

  private fun CatalogState.shown(
    filter: ExtensionFilter = ExtensionFilter.All,
    language: String? = null,
    search: String = "",
  ) = sections(filter, language, search).associate { it.title to it.extensions.map { one -> one.pkg } }

  @Test
  fun onlySupportedLibrariesAreOffered() {
    val offered = listOf("a" to "1.4", "b" to "1.6", "c" to "1.7", "old" to "1.3")
      .map { (pkg, lib) -> entry(pkg, "en", lib = lib) }
    val state = state(listOf(local("old", "en")), *offered.toTypedArray())
    assertEquals(mapOf("Installed" to listOf("old"), "Available" to listOf("a", "b")), state.shown())
    assertEquals(0, state.updates)
  }

  @Test
  fun updatesComeFirst() {
    val installed = listOf(local("a", "en"), local("b", "en"))
    val state = state(installed, entry("a", "en"), entry("b", "en", version = "1.6.2"), entry("c", "en"))
    assertEquals(mapOf("Installed" to listOf("b", "a"), "Available" to listOf("c")), state.shown())
    assertEquals(mapOf("Updates" to listOf("b")), state.shown(ExtensionFilter.Updates))
    assertEquals(mapOf("Installed" to listOf("b", "a")), state.shown(ExtensionFilter.Installed))
    assertEquals(mapOf("Available" to listOf("c")), state.shown(ExtensionFilter.Available))
  }

  @Test
  fun yourLanguagesHideOnlyWhatIsNotInstalled() {
    val installed = listOf(local("ja", "ja"), local("both", "ko", "fr"))
    val single = arrayOf(entry("en", "en"), entry("ja2", "ja"), entry("br", "pt-BR"))
    val state = state(installed, *single, entry("many", "de", "it"), entry("all", "all"))
    val available = listOf("en", "ja2", "many", "all")
    assertEquals(mapOf("Installed" to listOf("ja", "both"), "Available" to available), state.shown())
    assertEquals(listOf("br"), state.shown(language = "pt-BR").getValue("Available"))
    assertTrue("br" in state.shown(language = ALL_LANGUAGES).getValue("Available"))
    assertEquals(mapOf("Available" to listOf("many", "all")), state.shown(ExtensionFilter.Available, language = MULTI))
  }

  @Test
  fun aRegionOfYourLanguageIsYours() {
    val state = state(emptyList(), entry("uk", "en-GB"))
    assertEquals(listOf("uk"), state.shown().getValue("Available"))
  }

  @Test
  fun searchIgnoresCaseAndAccents() {
    val state = state(emptyList(), entry("Página", "en"), entry("other", "en"))
    assertEquals(listOf("Página"), state.shown(search = " pagi ").getValue("Available"))
    assertEquals(emptyMap(), state.shown(search = "nothing"))
  }

  @Test
  fun languagesAreNamedOnceInOrder() {
    val single = arrayOf(entry("a", "es"), entry("b", "en"), entry("c", "en"), entry("e", "x1"))
    val state = state(listOf(local("ja", "ja")), *single, entry("d", "es", "en"))
    assertEquals(listOf("English", "Japanese", "Multi", "Spanish", "X1"), state.choices.map { it.name })
  }

  @Test
  fun aNameGivesTwoInitials() {
    val names = listOf("Source Alpha", "SourceAlpha", "source", "a", "")
    assertEquals(listOf("SA", "SA", "SO", "A", ""), names.map(::initials))
  }

  @Test
  fun aNameHasTheShadeExpoGivesIt() {
    val names = listOf("Source Alpha", "Example", "Página", "名前", "")
    assertEquals(listOf("#eedbc4", "#d6c4ee", "#d9c4ee", "#c4eecf", "#eec4c4"), names.map { tint(it, dark = false) })
    assertEquals(listOf("#8d6535", "#5b358d", "#61358d", "#358d4d", "#8d3535"), names.map { tint(it, dark = true) })
  }

  @Test
  fun aWebsiteComesFromTheInstalledBuildFirst() {
    val listed = entry("a", "en").copy(sources = listOf(RepoSource(1, "A", "en", "https://repo.example.org")))
    val installed = local("a", "en").copy(sources = listOf(Source("1", "A", "en", "https://own.example.org")))
    assertEquals("https://own.example.org", state(listOf(installed), listed).extensions.single().website)
    assertEquals("https://repo.example.org", state(emptyList(), listed).extensions.single().website)
    val odd = installed.copy(sources = listOf(Source("1", "A", "en", "file:///etc")))
    assertNull(state(listOf(odd)).extensions.single().website)
  }

  @Test
  fun twoThousandAreQuick() {
    val entries = Array(2_000) { entry("p$it", if (it % 3 == 0) "en" else "ja") }
    val installed = List(100) { local("p$it", "en") }
    repeat(5) { state(installed, *entries).shown(search = "1") }
    val took = measureTime { state(installed, *entries).shown(search = "1") }
    println("2,000 extensions in $took")
    assertTrue(took < 250.milliseconds, "$took")
  }
}
