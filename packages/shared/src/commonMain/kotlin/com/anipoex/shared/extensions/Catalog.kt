package com.anipoex.shared.extensions

import com.anipoex.shared.Saved
import com.anipoex.shared.Settings
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement

// The Expo app's name and shape for the first, which it syncs.
private const val REPOS = "extensions"
private const val INSTALLED = "device.extensions"

/** What an address turned out to be: a repository to trust, or why not. */
class FoundRepo(val repo: Repo?, val problem: String?)

/** The extensions the repositories offer and the ones installed here. */
interface Catalog {
  val state: StateFlow<CatalogState>

  /** What went wrong, to say once. */
  val problems: Flow<String>

  /** Asks the engine and every repository again. */
  fun refresh(): Job

  /** Looks for updates and says nothing if it can't. Never starts the engine. */
  fun check(): Job

  fun install(pkg: String): Job

  fun update(pkg: String): Job

  fun updateAll(): Job

  fun uninstall(pkg: String): Job

  /** Adds nothing: its extensions run inside the app, so the user has to [trust] it. */
  suspend fun find(address: String): FoundRepo

  fun trust(repo: Repo): Job

  /** What it installed stays. */
  fun removeRepo(repo: Repo)
}

private data class Known(
  val repos: List<Repo>,
  val installed: List<InstalledExtension>,
  /** What each repository listed last, by its index. */
  val listed: Map<String, List<RepoEntry>> = emptyMap(),
  val running: Map<String, Operation> = emptyMap(),
  val loading: Boolean = false,
)

internal class EngineCatalog(
  private val engine: Extensions,
  private val reader: RepoReader,
  private val saved: Saved,
  private val scope: CoroutineScope,
  private val language: String = deviceLanguage(),
  private val settings: Settings = Settings(saved),
) : Catalog {
  private val known =
    MutableStateFlow(
      Known(repos(), read<List<InstalledExtension>>(INSTALLED).orEmpty())
    )
  override val state: StateFlow<CatalogState> =
    known.map(::shown).flowOn(Dispatchers.Default).stateIn(scope, SharingStarted.Eagerly, shown(known.value))

  val installed: StateFlow<List<InstalledExtension>> =
    known.map { it.installed }.stateIn(scope, SharingStarted.Eagerly, known.value.installed)

  private val mutableProblems = MutableSharedFlow<String>(extraBufferCapacity = 4)
  override val problems: Flow<String> = mutableProblems

  /** Those of all the user's devices. */
  val wanted = WantedExtensions(saved)

  /** Another try waits until the app starts again. */
  private val failed = mutableSetOf<String>()

  /** The engine changes one package at a time, and isn't read halfway. */
  private val turn = Mutex()
  private var loading: Job? = null

  init {
    settings.onPull {
      val repos = repos()
      if (repos != known.value.repos) {
        known.update { it.copy(repos = repos) }
        if (loading?.isActive == true) refresh() else check()
      }
    }
  }

  private fun shown(now: Known): CatalogState {
    val extensions =
      extensions(now.repos.map { it to now.listed[it.indexUrl].orEmpty() }, now.installed).map { one ->
        now.running[one.pkg]?.let { one.copy(operation = it) } ?: one
      }
    return CatalogState(extensions, now.repos, now.loading, yours(now.installed, language))
  }

  override fun refresh(): Job =
    load {
      known.update { it.copy(loading = true) }
      launch {
        readInstalled()?.let { mutableProblems.tryEmit("Couldn't read your extensions: $it") }
      }
      val failed = readRepos()
      if (failed.isNotEmpty()) {
        mutableProblems.tryEmit("Couldn't load ${failed.singleOrNull()?.name ?: "${failed.size} repositories"}")
      }
    }

  private suspend fun readInstalled() = attempt { turn.withLock { keep(engine.installed()) } }

  /** They aren't kept, so each start of the app lacks them until the engine is asked. */
  fun readIcons() {
    if (known.value.installed.any { it.icon == null }) scope.launch { readInstalled() }
  }

  override fun check(): Job = if (loading?.isActive == true) loading!! else load { readRepos() }

  /** A newer load takes the place of the last one, which could end after it. */
  private fun load(work: suspend CoroutineScope.() -> Unit): Job {
    loading?.cancel()
    return scope
      .launch {
        coroutineScope { work() }
        known.update { it.copy(loading = false) }
      }
      .also { loading = it }
  }

  /** The ones that couldn't be read, which keep what they listed before. */
  private suspend fun readRepos(): List<Repo> {
    val failed = mutableListOf<Repo>()
    coroutineScope {
      for (repo in known.value.repos) launch {
        val problem = attempt {
          val entries = reader.entries(repo)
          known.update { it.copy(listed = it.listed + (repo.indexUrl to entries)) }
        }
        if (problem != null) failed += repo
      }
    }
    return failed
  }

  /**
   * Installs and removes what the user's other devices did, and returns what to
   * say about it. [removed]: the packages known to be taken off on one of them.
   */
  suspend fun follow(removed: Set<String>): List<String> {
    known.value.installed.filter { it.pkg !in removed }.forEach { if (it.pkg !in wanted.all) wanted.add(it) }
    fun installed() = known.value.installed.map { it.pkg }.toSet()
    val here = installed()
    val gone = here.filter { it in removed && it !in failed }
    if (gone.isNotEmpty()) change(gone, Operation.Uninstalling).join()
    var new = wanted.all.keys.filter { it !in here && it !in failed }
    if (new.isNotEmpty()) {
      check().join()
      // One that no repository lists any more isn't a failure to say each time.
      new = new.filter { offer(it, wanted.all[it]?.signingKey) != null }
    }
    if (new.isNotEmpty()) change(new, Operation.Installing) { wanted.all[it]?.signingKey }.join()
    val now = installed()
    val (added, notAdded) = new.partition { it in now }
    val (left, notLeft) = gone.partition { it !in now }
    failed += notAdded + notLeft
    return listOfNotNull(
      added.size.takeIf { it > 0 }?.let { "Installed ${extensions(it)} from your other devices" },
      left.size.takeIf { it > 0 }?.let { "Removed ${extensions(it)} as on your other devices" },
    )
  }

  override fun install(pkg: String) = change(listOf(pkg), Operation.Installing)

  override fun update(pkg: String) = change(listOf(pkg), Operation.Updating)

  override fun updateAll() = change(state.value.extensions.filter { it.hasUpdate }.map { it.pkg }, Operation.Updating)

  override fun uninstall(pkg: String) = change(listOf(pkg), Operation.Uninstalling)

  /** [key]: the one its repository has to have, or null for the first that lists it. */
  private fun change(all: List<String>, operation: Operation, key: (pkg: String) -> String? = ::installedKey): Job {
    val mine = all.filter { it !in known.value.running }
    known.update { it.copy(running = it.running + mine.associateWith { operation }) }
    return scope.launch {
      val problems = mutableListOf<String>()
      for (pkg in mine) {
        val name = state.value.extensions.find { it.pkg == pkg }?.name ?: pkg
        turn.withLock {
          val problem = attempt {
            val others = { gone: String -> known.value.installed.filter { it.pkg != pkg && it.pkg != gone } }
            if (operation == Operation.Uninstalling) {
              engine.uninstall(pkg)
              keep(others(pkg), done = pkg)
              wanted.remove(pkg)
            } else {
              val (repo, entry) = offer(pkg, key(pkg)) ?: error("no repository lists it")
              val build = engine.install(entry.apkUrl, repo.signingKey)
              // The file can hold another package than the one listed.
              keep(others(build.pkg) + build, done = pkg)
              if (operation == Operation.Installing) wanted.add(build)
            }
          }
          if (problem != null) {
            problems += "$name: $problem"
            known.update { it.copy(running = it.running - pkg) }
          }
        }
      }
      if (problems.isEmpty()) return@launch
      mutableProblems.tryEmit("Couldn't ${operation.verb} ${problems.singleOrNull() ?: "${problems.size} extensions"}")
    }
  }

  private fun installedKey(pkg: String) = known.value.installed.find { it.pkg == pkg }?.signingKey

  private fun offer(pkg: String, key: String?): Pair<Repo, RepoEntry>? {
    val now = known.value
    return now.repos.firstNotNullOfOrNull { repo ->
      if (key != null && repo.signingKey != key) return@firstNotNullOfOrNull null
      now.listed[repo.indexUrl]?.find { it.pkg == pkg && it.supported() }?.let { repo to it }
    }
  }

  private fun keep(installed: List<InstalledExtension>, done: String? = null) {
    known.update { it.copy(installed = installed, running = if (done == null) it.running else it.running - done) }
    // Its icons can be whole images: too much for small choices.
    saved.write(INSTALLED, json.encodeToString(installed.map { it.copy(icon = null) }))
  }

  override suspend fun find(address: String): FoundRepo {
    val repo =
      try {
        reader.repo(address)
      } catch (problem: RepoProblem) {
        return FoundRepo(null, problem.message)
      }
    val added = known.value.repos.any { it.indexUrl == repo.indexUrl }
    return if (added) FoundRepo(null, "${repo.name} is already added") else FoundRepo(repo, null)
  }

  override fun trust(repo: Repo): Job {
    keepRepos(known.value.repos.filter { it.indexUrl != repo.indexUrl } + repo)
    return refresh()
  }

  override fun removeRepo(repo: Repo) = keepRepos(known.value.repos.filter { it.indexUrl != repo.indexUrl })

  private fun keepRepos(repos: List<Repo>) {
    known.update { it.copy(repos = repos) }
    // As stored when it can be: another version can say more of one, or have one this can't read.
    val stored = storedRepos()
    val kept = stored.filter { readRepo(it)?.let(repos::contains) != false }
    val new = repos.filter { repo -> stored.none { readRepo(it) == repo } }.map { json.encodeToJsonElement(it) }
    settings.patch(REPOS, JsonObject(mapOf("repos" to JsonArray(kept + new))))
  }

  /** One that doesn't read leaves the rest. */
  private fun repos(): List<Repo> = storedRepos().mapNotNull(::readRepo)

  private fun storedRepos(): List<JsonElement> = (settings.section(REPOS)["repos"] as? JsonArray).orEmpty()

  private fun readRepo(stored: JsonElement): Repo? =
    try {
      json.decodeFromJsonElement<Repo>(stored)
    } catch (_: IllegalArgumentException) {
      null
    }

  private inline fun <reified T> read(key: String): T? =
    try {
      saved.read(key)?.let { json.decodeFromString<T>(it) }
    } catch (_: IllegalArgumentException) {
      null
    }
}

private fun extensions(count: Int) = "$count extension${if (count == 1) "" else "s"}"

private val json = Json { ignoreUnknownKeys = true }

/** Why it failed, or null. */
private suspend fun attempt(work: suspend () -> Unit): String? =
  try {
    work()
    null
  } catch (cancelled: CancellationException) {
    throw cancelled
  } catch (error: Exception) {
    error.message ?: error.toString()
  }
