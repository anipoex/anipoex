package com.anipoex.shared.downloads

import com.anipoex.shared.Settings
import com.anipoex.shared.community.Confirm
import com.anipoex.shared.sync.Folders
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import okio.FileSystem
import okio.SYSTEM

// The Expo app's names, in the section that isn't synced.
private const val DEVICE = "device"
private const val SAVE_TO = "downloadsIn"
private const val FOLDER = "downloadsFolder"
private const val SYNC_FOLDER = "folder"

enum class SaveTo(val label: String, internal val stored: String) {
  Sync("Sync folder", "sync"),
  Folder("Folder", "folder"),
  Device("This device", "device"),
}

const val DOWNLOADS_NOTE =
  "Cloud apps may keep only a placeholder: mark the folder to stay downloaded to read offline."

/** Where the chapters go. */
data class DownloadPlace(
  val saveTo: SaveTo = SaveTo.Sync,
  /** The name of the folder in use. */
  val folder: String? = null,
  val note: String? = null,
  /** To take what is downloaded to the new place: `move` or `stay`. */
  val offer: Confirm? = null,
  /** What to say while they move. */
  val moving: String? = null,
) {
  val detail
    get() = folder ?: note ?: "Only this app sees them"
}

internal fun chapters(count: Int) = "$count ${if (count == 1) "chapter" else "chapters"}"

/** The manga, source and chapter of a path, whatever its folders are called. */
private fun String.ids() = split("/").drop(1).map(::idOf)

/** The folder in use and the way from one to another. Call it from the main thread. */
internal class Places(
  private val settings: Settings,
  private val folders: Folders,
  private val device: ChapterFolder,
  private val scope: CoroutineScope,
  private val worker: CoroutineDispatcher,
  /** The address of a file to leave a chapter in while it moves. */
  private val copy: String,
  /** What [roots] have is another thing now. */
  private val onChange: suspend () -> Unit,
) {
  private val mutableState = MutableStateFlow(DownloadPlace())
  val state: StateFlow<DownloadPlace> = mutableState
  private val mutableSaid = MutableSharedFlow<String>(extraBufferCapacity = 4)
  val said: Flow<String> = mutableSaid

  private val opened = mutableMapOf<String, ChapterFolder>()

  /** Null for the device's own, as each one below. */
  private var root = chosen()

  /** Where the last ones were, until it is known what happens to them. */
  private var before: String? = null
  private var moving: Job? = null

  /** Folders to let go, each with the one that took its place. */
  private val closing = mutableMapOf<String, String?>()

  /** The sync leaves a folder when it likes, and the downloads may need it. */
  val forSync: Folders =
    object : Folders by folders {
      override fun close(location: String, next: String?) {
        closing[location] = next
        follow()
      }
    }

  init {
    show()
    scope.launch { settings.table.changes.collect { follow() } }
  }

  private fun text(key: String) = (settings.section(DEVICE)[key] as? JsonPrimitive)?.contentOrNull

  private fun saveTo() = SaveTo.entries.find { it.stored == text(SAVE_TO) } ?: SaveTo.Sync

  private fun chosen(): String? =
    when (saveTo()) {
      SaveTo.Sync -> text(SYNC_FOLDER)
      SaveTo.Folder -> text(FOLDER)
      SaveTo.Device -> null
    }

  private fun open(location: String?) = location?.let { opened.getOrPut(it) { folders.chapters(it) } } ?: device

  /** Where the new ones go, and then the device's own. */
  fun roots(): List<ChapterFolder> = listOf(open(root), device).distinct()

  private fun show() {
    val saveTo = saveTo()
    mutableState.update {
      it.copy(
        saveTo = saveTo,
        folder = root?.let(folders::name),
        note = "No sync folder: they stay on this device".takeIf { saveTo == SaveTo.Sync && root == null },
      )
    }
  }

  private fun follow() {
    val from = root
    root = chosen()
    show()
    if (root != from) {
      before = from
      mutableState.update { it.copy(offer = null) }
      scope.launch {
        onChange()
        if (moving == null) offer(from, root)
        letGo()
      }
    }
    letGo()
  }

  private fun letGo() {
    if (moving != null) return
    val used = setOf(text(SYNC_FOLDER), text(FOLDER), before, root)
    for ((location, next) in closing.filterKeys { it !in used }) {
      closing -= location
      opened -= location
      folders.close(location, next)
    }
  }

  /** What [from] has and [to] doesn't: both can be one folder, called in two ways. */
  private fun missing(from: ChapterFolder, to: ChapterFolder): List<String> {
    val there = to.list().mapTo(HashSet()) { it.path.ids() }
    return from.list().map { it.path }.filter { it.ids() !in there }
  }

  private suspend fun offer(from: String?, to: String?) {
    val count =
      try {
        withContext(worker) { missing(open(from), open(to)).size }
      } catch (cancelled: CancellationException) {
        throw cancelled
      } catch (failed: Exception) {
        mutableSaid.tryEmit("Couldn't look for downloads to move: ${failed.message}")
        0
      }
    // It changed again meanwhile.
    if (root != to || before != from || moving != null) return
    if (count == 0) return stay()
    val place = to?.let(folders::name) ?: "this device"
    val offer = Confirm("Move ${downloaded(count)} to $place?", null, confirm = "Move", cancel = "Leave them")
    mutableState.update { it.copy(offer = offer) }
  }

  private fun downloaded(count: Int) = "$count downloaded ${if (count == 1) "chapter" else "chapters"}"

  /** False when there is no folder to go back to: one has to be picked. */
  fun saveTo(place: SaveTo): Boolean {
    if (place == SaveTo.Folder && text(FOLDER) == null) return false
    keep(SAVE_TO to place.stored)
    return true
  }

  /** One the picker gave. */
  fun keep(picked: String): Job =
    scope.launch {
      try {
        val location = withContext(worker) { folders.keep(picked) }
        text(FOLDER)?.takeIf { it != location }?.let { closing[it] = location }
        keep(FOLDER to location, SAVE_TO to SaveTo.Folder.stored)
      } catch (cancelled: CancellationException) {
        throw cancelled
      } catch (failed: Exception) {
        mutableSaid.tryEmit("Couldn't use the folder: ${failed.message}")
      }
    }

  private fun keep(vararg fields: Pair<String, String>) {
    settings.patch(DEVICE, JsonObject(fields.associate { (name, value) -> name to JsonPrimitive(value) }))
    follow()
  }

  /** Leaves what is downloaded where it is. */
  fun stay() {
    before = root
    mutableState.update { it.copy(offer = null) }
    letGo()
  }

  /** What was offered. Each one leaves the old place once the new one has it. */
  fun move(): Job {
    if (state.value.offer == null) return scope.launch {}
    val from = open(before)
    val target = root
    val to = open(target)
    mutableState.update { it.copy(offer = null, moving = "Moving downloads…") }
    return scope.launch {
      try {
        val paths = withContext(worker) { missing(from, to) }
        var failed = 0
        for ((index, path) in paths.withIndex()) {
          mutableState.update { it.copy(moving = "Moving downloads… $index/${paths.size}") }
          try {
            withContext(worker) {
              to.put(path, from.take(path, copy))
              from.remove(path)
            }
          } catch (cancelled: CancellationException) {
            throw cancelled
          } catch (_: Exception) {
            failed++
          }
        }
        val some = ", $failed failed".takeIf { failed > 0 }.orEmpty()
        mutableSaid.tryEmit("Moved ${chapters(paths.size - failed)}$some")
      } catch (cancelled: CancellationException) {
        throw cancelled
      } catch (failed: Exception) {
        mutableSaid.tryEmit("Couldn't move the downloads: ${failed.message}")
      } finally {
        moving = null
        mutableState.update { it.copy(moving = null) }
      }
      withContext(worker) { runCatching { FileSystem.SYSTEM.delete(copy.file()) } }
      onChange()
      if (root == target) stay()
      else {
        // It changed meanwhile: what moved is where nobody looks now.
        before = target
        offer(target, root)
      }
    }.also { moving = it }
  }
}
