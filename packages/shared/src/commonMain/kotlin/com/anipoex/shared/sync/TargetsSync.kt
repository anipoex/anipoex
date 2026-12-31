package com.anipoex.shared.sync

import com.anipoex.shared.Saved
import com.anipoex.shared.Settings
import com.anipoex.shared.session.TokenStore
import kotlin.random.Random
import kotlin.time.Clock
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive

private const val ACCOUNT = "github-account"
private const val STATE = "sync-state"

/** The settings that don't sync. */
private const val DEVICE = "device"

/** After a change, so that a few in a row are one sync. */
private val PAUSE = 3.seconds

/** GitHub limits the writes of a user, and every device shares that limit. */
private val GAP = 1.minutes

/** There is no news of a connection or a folder that returns: it is tried again. */
private val RETRY = 1.minutes

private const val FAILED = "The sync failed"

/** How soon a computer notices another device's file. */
private val LOOK = 5.seconds

@Serializable
private class Last(
  val lastSync: Long? = null,
  val devices: List<SyncDevice> = emptyList(),
  val folderSync: Long? = null,
  val gistJoined: Boolean = false,
  val folderJoined: Boolean = false,
)

private val json = Json { ignoreUnknownKeys = true }

internal class TargetsSync(
  http: Http,
  clientId: String,
  private val tokens: TokenStore,
  private val saved: Saved,
  private val settings: Settings,
  tables: List<SyncTable<*>>,
  private val stamps: Stamps,
  private val folders: Folders,
  name: String,
  kind: DeviceKind,
  private val scope: CoroutineScope,
  /** What is left to do after each sync, and once at the start. Returns what to say. */
  private val landed: suspend () -> List<String> = { emptyList() },
  private val clock: () -> Long = { Clock.System.now().toEpochMilliseconds() },
) : Sync {
  private val gitHub = GitHub(http, clock)
  private val flow = DeviceFlow(http, clientId, clock)
  private val me = ThisDevice(deviceId(), name, kind)
  private val tables = SyncTables(tables, stamps, me, clock)

  private val mutableState =
    MutableStateFlow(SyncState(minutes = chosenMinutes(), watches = kind == DeviceKind.Computer))
  override val state: StateFlow<SyncState> = mutableState
  private val mutableSaid = MutableSharedFlow<String>(extraBufferCapacity = 4)
  override val said: Flow<String> = mutableSaid

  private var account: GitHubAccount? = read(ACCOUNT)
  private var gist: GistTarget? = null
  private val folder = MutableStateFlow<FolderTarget?>(null)

  /** Those whose first merge happened, even when its files couldn't be written. */
  private val joined = mutableSetOf<SyncTarget?>()

  /** As its files say; the state has how they are shown. */
  private var devices = emptyList<SyncDevice>()

  /** Both write the same stores and files. */
  private val turn = Mutex()
  private var waiting: Job? = null
  private var connecting: Job? = null
  private val inFront = MutableStateFlow(true)
  private val offline = MutableStateFlow(false)
  private var lastRun = 0L
  private var pausedUntil = 0L

  /** How many of the changes here every target has. */
  private var sent = 0

  init {
    val last = read<Last>(STATE) ?: Last()
    devices = last.devices
    account?.let { known ->
      mutableState.update { it.copy(account = known.shown(), lastSync = last.lastSync) }
      val token = tokens.read()
      if (token == null) failed(SyncProblem(SyncProblem.Kind.Auth, "This device lost the GitHub sign-in"))
      else gist = target(token, known.gistId)
    }
    chosenFolder()?.let { open(it, last.folderSync) }
    if (last.gistJoined) joined += gist
    if (last.folderJoined) joined += folder.value
    if (state.value.connected) {
      mutableState.update { it.copy(devices = devices.shown()) }
      now()
    }
    scope.launch { stamps.changes.collect { changed() } }
    scope.launch { stamps.changes.collect { if (offline.value) count() } }
    scope.launch {
      state.map { listOfNotNull(it.lastSync, it.folder?.lastSync).maxOrNull() }.distinctUntilChanged().filterNotNull()
        .collect { landed().forEach(mutableSaid::tryEmit) }
    }
    scope.launch {
      combine(state, inFront, offline) { state, front, offline ->
        val every = if (offline || state.folder?.problem != null) RETRY else state.minutes.minutes
        every.takeIf { front && state.connected && it.isPositive() }
      }.distinctUntilChanged().collectLatest { every ->
        while (every != null) {
          delay(every)
          now()
        }
      }
    }
    if (kind == DeviceKind.Computer) scope.launch {
      combine(folder, inFront) { folder, front -> folder.takeIf { front } }.collectLatest { folder ->
        while (folder != null) {
          delay(LOOK)
          if (turn.withLock { folder.hasNews() }) now().join()
        }
      }
    }
  }

  /** One that can't be opened says so in the next sync. */
  private suspend fun FolderTarget.hasNews() =
    try {
      hasNews(me.id)
    } catch (_: SyncProblem) {
      false
    }

  /** What changes during the wait goes along; what changes in a sync is one more. */
  private suspend fun changed() {
    if (!state.value.connected || stamps.changes.value == sent) return
    // Only GitHub has a limit.
    delay(if (gist == null) PAUSE else maxOf(PAUSE, (lastRun - clock()).milliseconds + GAP))
    if (stamps.changes.value != sent) now().join()
  }

  private suspend fun count() {
    val since = state.value.lastSync ?: return
    val waiting = counted(stamps.changedSince(since))
    mutableState.update { it.copy(waiting = waiting) }
  }

  override fun now(): Job =
    waiting
      ?: scope
        .launch {
          turn.withLock {
            waiting = null
            sync()
          }
        }
        .also { waiting = it }

  /** Those where it landed. One after the other: both write the same stores. */
  private suspend fun sync(): Set<SyncTarget> {
    lastRun = clock()
    val changes = stamps.catchUp()
    val outcomes = buildMap {
      gist?.let { gist -> syncGist(gist)?.let { put(gist, it) } }
      folder.value?.let { folder -> syncFolder(folder)?.let { put(folder, it) } }
    }
    val all = outcomes.keys.areAll()
    if (all) sent = changes
    if (outcomes.isNotEmpty()) {
      // One that failed keeps those last seen, or they would leave the list.
      val seen = outcomes.values.flatMap { it.devices } + if (all) emptyList() else devices
      keep(seen.groupBy { it.id }.values.map { same -> same.maxBy { it.lastChange } })
    }
    return outcomes.keys
  }

  /** An account whose sign-in was lost counts too. */
  private fun Set<SyncTarget>.areAll() = size == listOfNotNull(account, folder.value).size

  private suspend fun syncGist(gist: SyncTarget): Outcome? {
    if (clock() < pausedUntil) return null
    mutableState.update { it.copy(busy = true) }
    return try {
      val outcome = merge(gist, first = state.value.lastSync == null)
      offline.value = false
      mutableState.update { it.copy(lastSync = clock(), problem = null, revoked = false, waiting = "") }
      outcome
    } catch (cancelled: CancellationException) {
      throw cancelled
    } catch (problem: Exception) {
      failed(problem)
      if (offline.value) count()
      null
    } finally {
      mutableState.update { it.copy(busy = false) }
    }
  }

  private suspend fun syncFolder(target: SyncTarget): Outcome? {
    fun show(change: SyncFolder.() -> SyncFolder) = mutableState.update { it.copy(folder = it.folder?.change()) }
    show { copy(busy = true) }
    return try {
      val outcome = merge(target, first = state.value.folder?.lastSync == null)
      show { copy(lastSync = clock(), problem = null) }
      outcome
    } catch (cancelled: CancellationException) {
      throw cancelled
    } catch (problem: Exception) {
      show { copy(problem = problem.message ?: FAILED) }
      null
    } finally {
      show { copy(busy = false) }
    }
  }

  private suspend fun merge(target: SyncTarget, first: Boolean): Outcome {
    val outcome =
      tables.sync(target, first && target !in joined) {
        joined += target
        keep(devices)
      }
    if (first) {
      val others = outcome.devices.count { it.id != me.id }
      val merged = "Merged with ${plural(others, "device")} · ${plural(outcome.pulled, "change")}"
      mutableSaid.tryEmit(if (others > 0) merged else "Sync is on")
    }
    return outcome
  }

  private fun failed(problem: Exception) {
    val known = problem as? SyncProblem
    pausedUntil = known?.retryAt ?: 0
    offline.value = known?.kind == SyncProblem.Kind.Offline
    mutableState.update {
      it.copy(
        problem = if (offline.value) null else problem.message ?: FAILED,
        revoked = known?.kind == SyncProblem.Kind.Auth,
      )
    }
  }

  override fun connect(): Job {
    connecting?.cancel()
    mutableState.update { it.copy(connecting = Connecting()) }
    return scope
      .launch {
        try {
          val code = flow.code()
          mutableState.update { it.copy(connecting = Connecting(code.userCode, code.address)) }
          val token = flow.token(code)
          val found = gitHub.account(token)
          turn.withLock { connected(token, found) }
        } catch (problem: SyncProblem) {
          mutableState.update { it.copy(connecting = it.connecting?.copy(problem = problem.message)) }
        }
      }
      .also { connecting = it }
  }

  private fun connected(token: String, found: GitHubAccount) {
    if (!tokens.write(token)) {
      throw SyncProblem(SyncProblem.Kind.Other, "This device couldn't save the GitHub sign-in")
    }
    if (found.gistId != account?.gistId) mutableState.update { it.copy(lastSync = null) }
    keep(found)
    gist = target(token, found.gistId)
    pausedUntil = 0
    mutableState.update { it.copy(connecting = null, problem = null, revoked = false) }
    keep(devices)
    now()
  }

  override fun cancelConnect() {
    connecting?.cancel()
    mutableState.update { it.copy(connecting = null) }
  }

  override fun disconnect(): Job =
    scope.launch {
      turn.withLock {
        val files = leave(gist)
        gist = null
        account = null
        offline.value = false
        saved.write(ACCOUNT, "")
        val deleted = tokens.write(null)
        mutableState.update { SyncState(minutes = it.minutes, folder = it.folder, watches = it.watches) }
        keep(if (folder.value == null) emptyList() else devices)
        mutableSaid.tryEmit("Disconnected from the gist · this device's files $files")
        if (!deleted) mutableSaid.tryEmit("This device couldn't delete the saved GitHub sign-in")
      }
    }

  override fun useFolder(picked: String): Job =
    scope.launch {
      turn.withLock {
        val location =
          try {
            withContext(stamps.worker) { folders.keep(picked) }
          } catch (cancelled: CancellationException) {
            throw cancelled
          } catch (_: Exception) {
            mutableSaid.tryEmit(SYNC_FOLDER_FAILED)
            return@launch
          }
        val last = chosenFolder()
        choose(JsonPrimitive(location))
        open(location, null)
        keep(devices)
        if (last != null) folders.close(last, next = location)
      }
      now().join()
    }

  override fun stopFolder(): Job =
    scope.launch {
      turn.withLock {
        val location = chosenFolder() ?: return@launch
        val files = leave(folder.value)
        folder.value = null
        choose(JsonNull)
        folders.close(location)
        mutableState.update { it.copy(folder = null) }
        keep(if (account == null) emptyList() else devices)
        mutableSaid.tryEmit("Stopped syncing through the folder · this device's files $files")
      }
    }

  private fun open(location: String, lastSync: Long?) {
    folder.value = FolderTarget(folders.open(location), stamps.worker)
    mutableState.update { it.copy(folder = SyncFolder(folders.name(location), lastSync = lastSync)) }
  }

  private fun chosenFolder() = settings.section(DEVICE)["folder"]?.jsonPrimitive?.contentOrNull

  private fun choose(folder: JsonPrimitive) = settings.patch(DEVICE, JsonObject(mapOf("folder" to folder)))

  /** What becomes of this device's files there, to say. */
  private suspend fun leave(target: SyncTarget?): String =
    when (if (target in sync()) retired(me.id, target) else null) {
      true -> "are off it"
      false -> "stay until the other devices sync its last changes"
      null -> "couldn't be removed"
    }

  /** Null when it couldn't be known. */
  private suspend fun retired(device: String, target: SyncTarget?): Boolean? =
    try {
      target?.let { tables.retire(device, it) }
    } catch (_: SyncProblem) {
      null
    }

  override fun forget(device: SyncedDevice): Job =
    scope.launch {
      turn.withLock {
        val landed = sync()
        if (landed.areAll() && landed.all { retired(device.id, it) == true }) {
          keep(devices.filter { it.id != device.id })
          mutableSaid.tryEmit("Forgot ${device.title}")
        } else {
          mutableSaid.tryEmit("${device.title} stays until this device has synced its last changes. Try again later.")
        }
      }
    }

  override fun every(minutes: Int) {
    settings.patch(DEVICE, JsonObject(mapOf("syncInterval" to JsonPrimitive(minutes))))
    mutableState.update { it.copy(minutes = minutes) }
  }

  private fun chosenMinutes() =
    settings.section(DEVICE)["syncInterval"]?.jsonPrimitive?.intOrNull ?: SyncState().minutes

  override fun cameBack() {
    inFront.value = true
    now()
  }

  override fun left(): Job {
    inFront.value = false
    // A store rests between writes: its last change may have no date yet, and would lose to an older one.
    return scope.launch { if (stamps.catchUp() != sent) now().join() }
  }

  private fun target(token: String, gist: String?) =
    GistTarget(gitHub, token, gist, stamps.worker) { id -> account?.let { keep(it.copy(gistId = id)) } }

  private fun keep(account: GitHubAccount) {
    this.account = account
    saved.write(ACCOUNT, json.encodeToString(account))
    mutableState.update { it.copy(account = account.shown()) }
  }

  private fun keep(devices: List<SyncDevice>) {
    this.devices = devices
    mutableState.update { it.copy(devices = devices.shown()) }
    val last = state.value.let { 
        Last(it.lastSync, devices, it.folder?.lastSync, gist in joined, folder.value in joined)
      }
    saved.write(STATE, json.encodeToString(last))
  }

  private inline fun <reified T> read(key: String): T? =
    try {
      saved.read(key)?.let { json.decodeFromString<T>(it) }
    } catch (_: IllegalArgumentException) {
      null
    }

  private fun GitHubAccount.shown() =
    SyncAccount(login, avatarUrl, gistId?.let { "https://gist.github.com/$login/$it" })

  private fun List<SyncDevice>.shown() =
    sortedWith(compareBy<SyncDevice> { it.id != me.id }.thenByDescending { it.lastChange }).map {
      val current = it.id == me.id
      val title = it.name ?: if (current) "This device" else "Another device"
      SyncedDevice(it.id, title, it.kind, current, it.lastChange, older = it.format < SYNC_FORMAT)
    }

  /** Only of a-z and 0-9, for the names of its files. */
  private fun deviceId(): String =
    settings.section(DEVICE)["id"]?.jsonPrimitive?.contentOrNull
      ?: buildString { repeat(8) { append(LETTERS[Random.nextInt(LETTERS.length)]) } }.also {
        settings.patch(DEVICE, JsonObject(mapOf("id" to JsonPrimitive(it))))
      }
}

private const val LETTERS = "abcdefghijklmnopqrstuvwxyz0123456789"

internal fun plural(count: Int, word: String) = "$count $word${if (count == 1) "" else "s"}"
