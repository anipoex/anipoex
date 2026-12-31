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
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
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

/** There is no news of a connection that returns: it is tried again. */
private val OFFLINE_RETRY = 1.minutes

@Serializable private class Last(val lastSync: Long? = null, val devices: List<SyncDevice> = emptyList())

private val json = Json { ignoreUnknownKeys = true }

internal class GistSync(
  http: Http,
  clientId: String,
  private val tokens: TokenStore,
  private val saved: Saved,
  private val settings: Settings,
  tables: List<SyncTable<*>>,
  private val stamps: Stamps,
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

  private val mutableState = MutableStateFlow(SyncState(minutes = chosenMinutes()))
  override val state: StateFlow<SyncState> = mutableState
  private val mutableSaid = MutableSharedFlow<String>(extraBufferCapacity = 4)
  override val said: Flow<String> = mutableSaid

  private var account: GitHubAccount? = read(ACCOUNT)
  private var target: GistTarget? = null

  /** Both write the same stores and files. */
  private val turn = Mutex()
  private var waiting: Job? = null
  private var connecting: Job? = null
  private val inFront = MutableStateFlow(true)
  private val offline = MutableStateFlow(false)
  private var lastRun = 0L
  private var pausedUntil = 0L

  /** How many of the changes here the gist has. */
  private var sent = 0

  init {
    account?.let { known ->
      val last = read<Last>(STATE) ?: Last()
      mutableState.update { it.copy(account = known.shown(), lastSync = last.lastSync, devices = last.devices.shown()) }
      val token = tokens.read()
      if (token == null) failed(SyncProblem(SyncProblem.Kind.Auth, "This device lost the GitHub sign-in"))
      else target = target(token, known.gistId)
      now()
    }
    scope.launch { stamps.changes.collect { changed() } }
    scope.launch { stamps.changes.collect { if (offline.value) count() } }
    scope.launch {
      state.map { it.lastSync }.distinctUntilChanged().filterNotNull().collect {
        landed().forEach(mutableSaid::tryEmit)
      }
    }
    scope.launch {
      combine(state, inFront, offline) { state, front, offline ->
        val every = if (offline) OFFLINE_RETRY else state.minutes.minutes
        every.takeIf { front && state.account != null && it.isPositive() }
      }.distinctUntilChanged().collectLatest { every ->
        while (every != null) {
          delay(every)
          now()
        }
      }
    }
  }

  /** What changes during the wait goes along; what changes in a sync is one more. */
  private suspend fun changed() {
    if (target == null || stamps.changes.value == sent) return
    delay(maxOf(PAUSE, (lastRun - clock()).milliseconds + GAP))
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

  /** Whether it landed. */
  private suspend fun sync(): Boolean {
    val target = target ?: return false
    if (clock() < pausedUntil) return false
    lastRun = clock()
    mutableState.update { it.copy(busy = true) }
    try {
      val changes = stamps.catchUp()
      val first = state.value.lastSync == null
      val outcome = tables.sync(target, first)
      sent = changes
      offline.value = false
      keep(Last(clock(), outcome.devices))
      mutableState.update { it.copy(problem = null, revoked = false, waiting = "") }
      if (first) {
        val others = outcome.devices.count { it.id != me.id }
        val merged = "Merged with ${plural(others, "device")} · ${plural(outcome.pulled, "change")}"
        mutableSaid.tryEmit(if (others > 0) merged else "Sync is on")
      }
      return true
    } catch (cancelled: CancellationException) {
      throw cancelled
    } catch (problem: Exception) {
      failed(problem)
      if (offline.value) count()
      return false
    } finally {
      mutableState.update { it.copy(busy = false) }
    }
  }

  private fun failed(problem: Exception) {
    val known = problem as? SyncProblem
    pausedUntil = known?.retryAt ?: 0
    offline.value = known?.kind == SyncProblem.Kind.Offline
    mutableState.update {
      it.copy(
        problem = if (offline.value) null else problem.message ?: "The sync failed",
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
    if (found.gistId != account?.gistId) keep(Last())
    keep(found)
    target = target(token, found.gistId)
    pausedUntil = 0
    mutableState.update { it.copy(connecting = null, problem = null, revoked = false) }
    now()
  }

  override fun cancelConnect() {
    connecting?.cancel()
    mutableState.update { it.copy(connecting = null) }
  }

  override fun disconnect(): Job =
    scope.launch {
      turn.withLock {
        val landed = sync()
        val files =
          when (if (landed) retired(me.id) else null) {
            true -> "are off it"
            false -> "stay until the other devices sync its last changes"
            null -> "couldn't be removed"
          }
        target = null
        account = null
        saved.write(ACCOUNT, "")
        val deleted = tokens.write(null)
        mutableState.update { SyncState(minutes = it.minutes) }
        mutableSaid.tryEmit("Disconnected from the gist · this device's files $files")
        if (!deleted) mutableSaid.tryEmit("This device couldn't delete the saved GitHub sign-in")
      }
    }

  /** Null when it couldn't be known. */
  private suspend fun retired(device: String): Boolean? =
    try {
      target?.let { tables.retire(device, it) }
    } catch (_: SyncProblem) {
      null
    }

  override fun forget(device: SyncedDevice): Job =
    scope.launch {
      turn.withLock {
        if (sync() && retired(device.id) == true) {
          val last = read<Last>(STATE) ?: Last()
          keep(Last(last.lastSync, last.devices.filter { it.id != device.id }))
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

  private fun keep(last: Last) {
    saved.write(STATE, json.encodeToString(last))
    mutableState.update { it.copy(lastSync = last.lastSync, devices = last.devices.shown()) }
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

private fun plural(count: Int, word: String) = "$count $word${if (count == 1) "" else "s"}"
