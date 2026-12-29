package com.anipoex.ui.extensions

import com.anipoex.shared.extensions.Catalog
import com.anipoex.shared.extensions.CatalogState
import com.anipoex.shared.extensions.Extension
import com.anipoex.shared.extensions.FoundRepo
import com.anipoex.shared.extensions.Language
import com.anipoex.shared.extensions.Repo
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update

internal val REPO =
  Repo("https://example.org", "Example", "0123456789abcdef", "https://example.org/repo.json", legacy = true)

internal fun extension(id: Int, installed: Boolean = false, latest: String? = null) =
  Extension(
    "p$id",
    "Source $id",
    icon = null,
    Language("en", "English"),
    "1.6.1",
    latest,
    nsfw = false,
    installed,
    website = null,
    repo = "Example",
  )

/** Notes what it is asked in [asked] and answers what a test sets. */
internal class FakeCatalog(vararg extensions: Extension, repos: List<Repo> = listOf(REPO)) : Catalog {
  override val state = MutableStateFlow(CatalogState(extensions.toList(), repos, languages = setOf("en")))
  override val problems = MutableSharedFlow<String>(extraBufferCapacity = 1)
  val asked = mutableListOf<String>()
  var found = FoundRepo(REPO, null)

  private fun note(what: String): Job {
    asked += what
    return Job().apply { complete() }
  }

  override fun refresh() = note("refresh")

  override fun check() = note("check")

  override fun install(pkg: String) = note("install $pkg")

  override fun update(pkg: String) = note("update $pkg")

  override fun updateAll() = note("update all")

  override fun uninstall(pkg: String) = note("uninstall $pkg")

  override suspend fun find(address: String): FoundRepo {
    note("find $address")
    return found
  }

  override fun trust(repo: Repo): Job {
    state.update { it.copy(repos = it.repos + repo) }
    return note("trust ${repo.name}")
  }

  override fun removeRepo(repo: Repo) {
    state.update { it.copy(repos = it.repos - repo) }
  }
}
