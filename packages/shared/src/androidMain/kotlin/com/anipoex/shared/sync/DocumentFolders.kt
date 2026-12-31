package com.anipoex.shared.sync

import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import com.anipoex.shared.downloads.ChapterFolder
import com.anipoex.shared.downloads.DOWNLOADS
import com.anipoex.shared.downloads.StoredFile
import com.anipoex.shared.downloads.idOf
import com.anipoex.shared.downloads.isDownload
import java.io.File
import java.io.FileNotFoundException
import java.io.OutputStream
import java.net.URI

private const val ACCESS = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION

/** Each saved as its name and, in the next line, the address the system's picker gave. */
class DocumentFolders(context: Context) : Folders {
  private val files = context.contentResolver

  override fun keep(picked: String): String {
    val tree = Uri.parse(picked)
    // Before its access is kept: one that fails here is never let go.
    val name = files.nameOf(documentOf(tree)) ?: "Folder"
    files.takePersistableUriPermission(tree, ACCESS)
    return "$name\n$tree"
  }

  override fun open(location: String): SharedFolder = DocumentFolder(Documents(files, treeOf(location)))

  override fun chapters(location: String): ChapterFolder = DocumentChapters(Documents(files, treeOf(location)))

  override fun close(location: String, next: String?) {
    val tree = treeOf(location)
    if (next != null && treeOf(next) == tree) return
    try {
      files.releasePersistableUriPermission(tree, ACCESS)
    } catch (_: SecurityException) {
      // The user took it back in the system's settings.
    }
  }

  override fun name(location: String) = location.substringBeforeLast('\n')

  private fun treeOf(location: String) = Uri.parse(location.substringAfterLast('\n'))
}

private fun documentOf(tree: Uri) =
  DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))

private fun ContentResolver.nameOf(document: Uri): String? =
  query(document, arrayOf(Document.COLUMN_DISPLAY_NAME), null, null, null)
    ?.use { if (it.moveToFirst()) it.getString(0) else null }

private class Entry(val uri: Uri, val name: String, val folder: Boolean, val version: String?)

/** Each question goes to the app that has the folder and back. */
private class Documents(private val resolver: ContentResolver, private val tree: Uri) {
  val root: Uri = documentOf(tree)

  fun read(file: Uri): String =
    checkNotNull(resolver.openInputStream(file)) { "Can't open it" }.use { it.reader().readText() }

  fun copy(file: Uri, to: File) {
    checkNotNull(resolver.openInputStream(file)) { "Can't open it" }.use { from ->
      to.outputStream().use { from.copyTo(it) }
    }
  }

  fun delete(document: Uri) = check(DocumentsContract.deleteDocument(resolver, document)) { "Can't delete it" }

  fun folder(parent: Uri, name: String): Uri = create(parent, name, Document.MIME_TYPE_DIR)

  /** Null when the app that has the folder can't. */
  fun rename(document: Uri, name: String): Uri? =
    try {
      DocumentsContract.renameDocument(resolver, document, name)
    } catch (_: FileNotFoundException) {
      null
    }

  fun name(document: Uri) = resolver.nameOf(document)

  fun file(parent: Uri, name: String, type: String, write: (OutputStream) -> Unit): Uri = create(parent, name, type, write)

  private fun create(folder: Uri, name: String, type: String, write: ((OutputStream) -> Unit)? = null): Uri {
    val made = checkNotNull(DocumentsContract.createDocument(resolver, folder, type, name)) { "Can't create it" }
    try {
      // One that still lists the file just deleted calls this one "… (1)".
      check(resolver.nameOf(made).let { it == null || it == name }) { "It got another name" }
      if (write != null) checkNotNull(resolver.openOutputStream(made, "w")) { "Can't open it" }.use(write)
      return made
    } catch (failed: Exception) {
      runCatching { DocumentsContract.deleteDocument(resolver, made) }
      throw failed
    }
  }

  fun entries(folder: Uri): List<Entry> {
    val inside = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getDocumentId(folder))
    val columns =
      arrayOf(
        Document.COLUMN_DOCUMENT_ID,
        Document.COLUMN_DISPLAY_NAME,
        Document.COLUMN_MIME_TYPE,
        Document.COLUMN_LAST_MODIFIED,
        Document.COLUMN_SIZE,
      )
    return checkNotNull(resolver.query(inside, columns, null, null, null)) { "Can't list it" }.use { rows ->
      // Not every app says when, nor in the order asked.
      fun text(column: String) = rows.getColumnIndex(column).let { if (it < 0) null else rows.getString(it) }
      buildList {
        while (rows.moveToNext()) {
          val uri = DocumentsContract.buildDocumentUriUsingTree(tree, text(Document.COLUMN_DOCUMENT_ID))
          val modified = text(Document.COLUMN_LAST_MODIFIED)?.takeIf { it != "0" }
          val version = modified?.let { "$it:${text(Document.COLUMN_SIZE)}" }
          val folder = text(Document.COLUMN_MIME_TYPE) == Document.MIME_TYPE_DIR
          add(Entry(uri, text(Document.COLUMN_DISPLAY_NAME).orEmpty(), folder, version))
        }
      }
    }
  }
}

/** [list] is what the rest works with. */
private class DocumentFolder(private val documents: Documents) : SharedFolder {
  private var files = emptyMap<String, Uri>()
  private var sync: Uri? = null

  override fun list(): List<FolderFile> {
    sync = documents.entries(documents.root).find { it.folder && it.name == SYNC_FOLDER }?.uri
    val found = sync?.let(documents::entries).orEmpty().filter { !it.folder }
    files = found.associate { it.name to it.uri }
    return found.map { FolderFile(it.name, it.version) }
  }

  override fun read(name: String): String? = files[name]?.let(documents::read)

  /** A new one each time: some apps leave the end of a longer one that is written over. */
  override fun write(name: String, text: String) {
    val folder = sync ?: documents.folder(documents.root, SYNC_FOLDER).also { sync = it }
    remove(name)
    files = files + (name to documents.file(folder, name, "application/json") { it.write(text.toByteArray()) })
  }

  override fun remove(name: String) {
    documents.delete(files[name] ?: return)
    files = files - name
  }
}

/**
 * [list] finds every folder and file by its path, and the rest keeps them up to
 * date. One at a time: a move works beside the queue.
 */
private class DocumentChapters(private val documents: Documents) : ChapterFolder {
  private var known = emptyMap<String, Uri>()

  @Synchronized
  override fun list(): List<StoredFile> {
    val found = mutableMapOf<String, Uri>()
    fun walk(folder: Uri, path: String, depth: Int) {
      for (entry in documents.entries(folder)) {
        val at = "$path/${entry.name}"
        when {
          entry.folder && depth < 2 && !idOf(entry.name).isNullOrEmpty() -> {
            found[at] = entry.uri
            walk(entry.uri, at, depth + 1)
          }
          !entry.folder && isDownload(at) -> found[at] = entry.uri
        }
      }
    }
    documents.entries(documents.root).find { it.folder && it.name == DOWNLOADS }?.let {
      found[DOWNLOADS] = it.uri
      walk(it.uri, DOWNLOADS, 0)
    }
    known = found
    // Not every app says which ones are only in the cloud: opening one brings it.
    return found.keys.filter(::isDownload).map { StoredFile(it, local = true) }
  }

  /** Copied with another name first: one cut short would look downloaded. */
  @Synchronized
  override fun put(path: String, from: String): String {
    if (known.isEmpty()) list()
    var parent = documents.root
    var at = ""
    for (part in path.split("/").dropLast(1)) {
      val inside = if (at.isEmpty()) "" else "$at/"
      val siblings = known.keys.filter { it.startsWith(inside) && '/' !in it.drop(inside.length) }
      val same = siblings.find { it == inside + part } ?: siblings.find { sameId(it, part) }
      at = same ?: (inside + part)
      parent = known[at] ?: documents.folder(parent, part).also { known = known + (at to it) }
    }
    val name = path.substringAfterLast('/')
    val half = "$name.tmp"
    documents.entries(parent).find { it.name == half }?.let { documents.delete(it.uri) }
    val copied = copy(parent, half, from)
    val old = "$at/$name"
    known[old]?.let {
      documents.delete(it)
      known = known - old
    }
    val made = documents.rename(copied, name) ?: copy(parent, name, from).also { documents.delete(copied) }
    // An app that still lists the old one calls this one "… (1)".
    val file = "$at/${documents.name(made) ?: name}"
    known = known + (file to made)
    return file
  }

  private fun copy(parent: Uri, name: String, from: String) =
    documents.file(parent, name, "application/octet-stream") { to ->
      File(URI(from)).inputStream().use { it.copyTo(to) }
    }

  private fun sameId(path: String, part: String) = idOf(part)?.let { it == idOf(path.substringAfterLast('/')) } == true

  @Synchronized
  override fun open(path: String): String = (known[path] ?: throw FileNotFoundException(path)).toString()

  @Synchronized
  override fun take(path: String, copy: String): String {
    documents.copy(known[path] ?: throw FileNotFoundException(path), File(URI(copy)))
    return copy
  }

  @Synchronized
  override fun remove(path: String) {
    var at = path
    documents.delete(known[at] ?: return)
    known = known - at
    while (at.substringBeforeLast('/') != DOWNLOADS) {
      at = at.substringBeforeLast('/')
      val folder = known[at] ?: return
      if (documents.entries(folder).isNotEmpty()) return
      documents.delete(folder)
      known = known - at
    }
  }
}
