package expo.modules.extensionruntime

import android.app.Application
import android.net.Uri
import android.provider.DocumentsContract
import anipoex.android.ExtensionEngine
import com.bumptech.glide.Glide
import com.bumptech.glide.integration.okhttp3.OkHttpUrlLoader
import com.bumptech.glide.load.model.GlideUrl
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.InputStream

/** [ExtensionEngine] for the Expo app, plus what only it needs: Glide and SAF folders. */
class ExtensionRuntimeModule : Module() {
  private val app get() = requireNotNull(appContext.reactContext).applicationContext as Application
  private val engine by lazy { ExtensionEngine(app) }

  override fun definition() = ModuleDefinition {
    Name("ExtensionRuntime")

    // Now, not on first use: covers (apps/expo/modules/image) load through the
    // runtime's client, as Mihon's do: DNS over HTTPS, cookies, Cloudflare.
    OnCreate {
      Glide.get(app).registry.replace(GlideUrl::class.java, InputStream::class.java, OkHttpUrlLoader.Factory(engine.network.client))
    }

    AsyncFunction("install") Coroutine { apkUrl: String, signingKey: String ->
      engine.install(apkUrl, signingKey)
    }

    AsyncFunction("installed") Coroutine { ->
      engine.installed()
    }

    AsyncFunction("uninstall") Coroutine { pkg: String ->
      engine.uninstall(pkg)
    }

    AsyncFunction("popular") Coroutine { sourceId: String, page: Int ->
      engine.popular(sourceId, page)
    }

    AsyncFunction("search") Coroutine { sourceId: String, query: String, page: Int ->
      engine.search(sourceId, query, page)
    }

    AsyncFunction("chapters") Coroutine { sourceId: String, mangaUrl: String, title: String, memo: String? ->
      engine.chapters(sourceId, mangaUrl, title, memo)
    }

    AsyncFunction("getDns") { engine.network.dns }

    AsyncFunction("setDns") { dns: String -> engine.network.dns = dns }

    AsyncFunction("challengedHosts") { engine.challengedHosts }

    AsyncFunction("mangaWebUrl") Coroutine { sourceId: String, mangaUrl: String ->
      engine.mangaWebUrl(sourceId, mangaUrl)
    }

    AsyncFunction("pages") Coroutine { sourceId: String, chapterUrl: String, memo: String? ->
      engine.pages(sourceId, chapterUrl, memo)
    }

    AsyncFunction("image") Coroutine { sourceId: String, url: String, imageUrl: String, index: Int ->
      engine.image(sourceId, url, imageUrl, index)
    }

    AsyncFunction("stagePage") Coroutine { sourceId: String, url: String, imageUrl: String, index: Int, stage: String, name: String ->
      engine.stagePage(sourceId, url, imageUrl, index, stage, name)
      null
    }

    AsyncFunction("pack") Coroutine { stage: String, comicInfo: String ->
      engine.pack(stage, comicInfo)
    }

    AsyncFunction("dropStage") Coroutine { stage: String ->
      engine.dropStage(stage)
      null
    }

    AsyncFunction("unpack") Coroutine { uri: String, key: String ->
      engine.unpack(uri, key)
    }

    // Off the JS thread: expo-file-system's Directory.list() runs on it and
    // looks up each child's type on its own (~10 ms each on SAF).
    AsyncFunction("listFolder") Coroutine { uri: String ->
      withContext(Dispatchers.IO) { listFolder(Uri.parse(uri)) }
    }

    // File.delete() on SAF blocks the JS thread too (~300 ms on an emulator).
    AsyncFunction("deleteDocument") Coroutine { uri: String ->
      withContext(Dispatchers.IO) {
        if (!DocumentsContract.deleteDocument(app.contentResolver, Uri.parse(uri)))
          throw IllegalStateException("Can't delete $uri")
      }
    }

    // expo-file-system's createFile() runs on the JS thread (~340 ms a sync).
    AsyncFunction("createDocument") Coroutine { folder: String, name: String, mime: String, text: String? ->
      withContext(Dispatchers.IO) {
        val parent = documentUri(Uri.parse(folder))
        val uri = DocumentsContract.createDocument(app.contentResolver, parent, mime, name)
          ?: throw IllegalStateException("Can't create $name in $folder")
        try {
          if (text != null) {
            checkNotNull(app.contentResolver.openOutputStream(uri, "w")) { "Can't open $uri" }
              .use { it.write(text.toByteArray()) }
          }
          mapOf("uri" to uri.toString(), "name" to (displayName(uri) ?: name))
        } catch (e: Throwable) {
          // A half-written file would stay behind as a broken sync file.
          runCatching { DocumentsContract.deleteDocument(app.contentResolver, uri) }
            .exceptionOrNull()?.let(e::addSuppressed)
          throw e
        }
      }
    }

    AsyncFunction("unpacked") Coroutine { key: String ->
      engine.unpacked(key)
    }
  }

  private fun documentUri(folder: Uri): Uri =
    if (DocumentsContract.isDocumentUri(app, folder)) folder
    else DocumentsContract.buildDocumentUriUsingTree(folder, DocumentsContract.getTreeDocumentId(folder))

  private fun displayName(document: Uri): String? =
    app.contentResolver
      .query(document, arrayOf(DocumentsContract.Document.COLUMN_DISPLAY_NAME), null, null, null)
      ?.use { if (it.moveToFirst()) it.getString(0) else null }

  private fun listFolder(folder: Uri): List<Map<String, Any>> {
    val id = DocumentsContract.getDocumentId(documentUri(folder))
    val columns = arrayOf(
      DocumentsContract.Document.COLUMN_DOCUMENT_ID,
      DocumentsContract.Document.COLUMN_DISPLAY_NAME,
      DocumentsContract.Document.COLUMN_MIME_TYPE,
      DocumentsContract.Document.COLUMN_LAST_MODIFIED,
      DocumentsContract.Document.COLUMN_SIZE,
    )
    val children = DocumentsContract.buildChildDocumentsUriUsingTree(folder, id)
    val cursor = app.contentResolver.query(children, columns, null, null, null)
      ?: throw IllegalStateException("Can't list $folder")
    return cursor.use { c ->
      // Optional columns: a provider may leave them out or null; 0 means unknown.
      fun long(column: String) =
        c.getColumnIndex(column).let { if (it < 0 || c.isNull(it)) 0L else c.getLong(it) }
      buildList {
        while (c.moveToNext()) {
          add(mapOf(
            "uri" to DocumentsContract.buildDocumentUriUsingTree(folder, c.getString(0)).toString(),
            "name" to c.getString(1),
            "dir" to (c.getString(2) == DocumentsContract.Document.MIME_TYPE_DIR),
            "modified" to long(DocumentsContract.Document.COLUMN_LAST_MODIFIED),
            "size" to long(DocumentsContract.Document.COLUMN_SIZE),
          ))
        }
      }
    }
  }
}
