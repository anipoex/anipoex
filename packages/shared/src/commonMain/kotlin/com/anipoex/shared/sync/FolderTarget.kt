package com.anipoex.shared.sync

import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext

private const val READS = 3

internal class FolderTarget(private val folder: SharedFolder, private val worker: CoroutineDispatcher) : SyncTarget {
  private class Read(val version: String, val text: String)

  private var versions = emptyMap<String, String?>()

  /** Reading them all, from a phone's folder, is slow on every sync. */
  private val texts = mutableMapOf<String, Read>()

  override suspend fun list(): List<String> {
    versions = files()
    texts.keys.retainAll(versions.keys)
    return versions.keys.toList()
  }

  /** Whether another device's file changed since the last list. */
  suspend fun hasNews(device: String): Boolean {
    fun Map<String, String?>.others() = filterKeys { !it.endsWith(".$device.json") }
    return files().others() != versions.others()
  }

  private suspend fun files() =
    attempt("The folder can't be opened. Choose it again.") {
      folder.list().filter { isSyncFile(it.name) }.associate { it.name to it.version }
    }

  // shortcut: a rewrite with the same time and size is missed until the next one; compare the text if it shows up.
  override suspend fun read(name: String): String? {
    val version = versions[name]
    texts[name]?.let { if (it.version == version) return it.text }
    val text = attempt("A file in the folder is still downloading. It tries again later.", READS) { folder.read(name) }
    if (text != null && version != null) texts[name] = Read(version, text)
    return text
  }

  override suspend fun write(files: Map<String, String>) =
    attempt("The folder can't be written to") { for ((name, text) in files) folder.write(name, text) }

  override suspend fun remove(names: List<String>) =
    attempt("The folder can't be written to") { names.forEach(folder::remove) }

  /** Each system fails in its own way. */
  private suspend fun <T> attempt(problem: String, times: Int = 1, work: () -> T): T {
    repeat(times) { tried ->
      if (tried > 0) delay(1.seconds)
      try {
        return withContext(worker) { work() }
      } catch (cancelled: CancellationException) {
        throw cancelled
      } catch (_: Exception) {}
    }
    throw SyncProblem(SyncProblem.Kind.Other, problem)
  }
}
