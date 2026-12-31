package com.anipoex.shared.sync

import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document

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

  override fun open(location: String): SharedFolder = DocumentFolder(files, treeOf(location))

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

/** Each question goes to the app that has the folder and back, so [list] is what the rest works with. */
private class DocumentFolder(private val resolver: ContentResolver, private val tree: Uri) : SharedFolder {
  private class Entry(val uri: Uri, val name: String, val folder: Boolean, val version: String?)

  private var files = emptyMap<String, Uri>()
  private var sync: Uri? = null

  override fun list(): List<FolderFile> {
    sync = entries(documentOf(tree)).find { it.folder && it.name == SYNC_FOLDER }?.uri
    val found = sync?.let(::entries).orEmpty().filter { !it.folder }
    files = found.associate { it.name to it.uri }
    return found.map { FolderFile(it.name, it.version) }
  }

  override fun read(name: String): String? =
    files[name]?.let { file ->
      checkNotNull(resolver.openInputStream(file)) { "Can't open it" }.use { it.reader().readText() }
    }

  /** A new one each time: some apps leave the end of a longer one that is written over. */
  override fun write(name: String, text: String) {
    val folder = sync ?: create(documentOf(tree), SYNC_FOLDER, Document.MIME_TYPE_DIR).also { sync = it }
    remove(name)
    files = files + (name to create(folder, name, "application/json", text))
  }

  override fun remove(name: String) {
    val file = files[name] ?: return
    check(DocumentsContract.deleteDocument(resolver, file)) { "Can't delete it" }
    files = files - name
  }

  private fun create(folder: Uri, name: String, type: String, text: String? = null): Uri {
    val made = checkNotNull(DocumentsContract.createDocument(resolver, folder, type, name)) { "Can't create it" }
    try {
      // One that still lists the file just deleted calls this one "… (1)".
      check(resolver.nameOf(made).let { it == null || it == name }) { "It got another name" }
      if (text != null) {
        checkNotNull(resolver.openOutputStream(made, "w")) { "Can't open it" }.use { it.write(text.toByteArray()) }
      }
      return made
    } catch (failed: Exception) {
      runCatching { DocumentsContract.deleteDocument(resolver, made) }
      throw failed
    }
  }

  private fun entries(folder: Uri): List<Entry> {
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
