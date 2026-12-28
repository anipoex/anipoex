package expo.modules.extensionruntime

import android.app.Application
import anipoex.runtime.ChapterArchive
import anipoex.runtime.PageCache
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.AdaptiveIconDrawable
import android.graphics.drawable.Drawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.DocumentsContract
import android.util.Log
import com.bumptech.glide.Glide
import com.bumptech.glide.integration.okhttp3.OkHttpUrlLoader
import com.bumptech.glide.load.model.GlideUrl
import dalvik.system.DelegateLastClassLoader
import dalvik.system.PathClassLoader
import eu.kanade.tachiyomi.network.GET
import eu.kanade.tachiyomi.network.NetworkHelper
import eu.kanade.tachiyomi.network.interceptor.ChallengedHosts
import eu.kanade.tachiyomi.network.awaitSuccess
import eu.kanade.tachiyomi.source.CatalogueSource
import eu.kanade.tachiyomi.source.Source
import eu.kanade.tachiyomi.source.SourceFactory
import eu.kanade.tachiyomi.source.model.MangasPage
import eu.kanade.tachiyomi.source.model.Page
import eu.kanade.tachiyomi.source.model.SChapter
import eu.kanade.tachiyomi.source.model.SManga
import eu.kanade.tachiyomi.source.online.HttpSource
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.protobuf.ProtoBuf
import uy.kohesive.injekt.Injekt
import uy.kohesive.injekt.api.addSingleton
import uy.kohesive.injekt.api.get
import java.io.File
import java.io.InputStream
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap

private val SUPPORTED_LIBS = setOf(1.4f, 1.6f)
private const val ICON_SIZE = 96
// Bump when the extraction changes, so older icons are redrawn on next load.
private const val ICON_FILE = ".v2.png"

/**
 * Installs and loads extension APKs: metadata, libs, class loader, signatures.
 * @see https://github.com/mihonapp/mihon/blob/main/app/src/main/java/eu/kanade/tachiyomi/extension/util/ExtensionLoader.kt
 */
class ExtensionRuntimeModule : Module() {
  private val app get() = requireNotNull(appContext.reactContext).applicationContext as Application
  private val extensionsDir get() = File(app.filesDir, "exts")
  private val pageCache by lazy { PageCache(File(app.cacheDir, "pages")) }
  private val staging by lazy { File(app.cacheDir, "staging") }
  private val packed by lazy { File(app.cacheDir, "packed") }
  private val unpacked by lazy { File(app.cacheDir, "unpacked") }
  private val sources = ConcurrentHashMap<Long, CatalogueSource>()
  private val extensions = ConcurrentHashMap<String, Map<String, Any?>>()
  private val lock = Any()

  @OptIn(ExperimentalSerializationApi::class)
  override fun definition() = ModuleDefinition {
    Name("ExtensionRuntime")

    // What extensions pull from Injekt: extensions read these four.
    OnCreate {
      Injekt.addSingleton<Application>(app)
      val network = NetworkHelper(app)
      Injekt.addSingleton(network)
      // Covers (apps/expo/modules/image) load through the runtime's client, as Mihon's do:
      // DNS over HTTPS, cookies, Cloudflare.
      Glide.get(app).registry.replace(GlideUrl::class.java, InputStream::class.java, OkHttpUrlLoader.Factory(network.client))
      Injekt.addSingleton<Json>(Json { ignoreUnknownKeys = true; explicitNulls = false })
      Injekt.addSingleton<ProtoBuf>(ProtoBuf)
    }

    AsyncFunction("install") Coroutine { apkUrl: String, signingKey: String ->
      withContext(Dispatchers.IO) { install(apkUrl, signingKey) }
    }

    AsyncFunction("installed") Coroutine { ->
      withContext(Dispatchers.IO) { loadStored().values.toList() }
    }

    AsyncFunction("uninstall") Coroutine { pkg: String ->
      withContext(Dispatchers.IO) { uninstall(pkg) }
    }

    // On IO: 1.4 sources answer through Rx, which runs the HTTP call
    // blocking on the subscribing thread.
    AsyncFunction("popular") Coroutine { sourceId: String, page: Int ->
      withContext(Dispatchers.IO) { source(sourceId).getPopularManga(page).toMap() }
    }

    AsyncFunction("search") Coroutine { sourceId: String, query: String, page: Int ->
      withContext(Dispatchers.IO) {
        val source = source(sourceId)
        source.getSearchManga(page, query, source.getFilterList()).toMap()
      }
    }

    AsyncFunction("chapters") Coroutine { sourceId: String, mangaUrl: String, title: String, memo: String? ->
      withContext(Dispatchers.IO) {
        val manga = SManga.create().apply {
          url = mangaUrl
          this.title = title
          if (memo != null) this.memo = Json.parseToJsonElement(memo).jsonObject
        }
        // No details: the app doesn't use them, and a parsed details SManga has
        // no url (Mihon keeps the stored one).
        val update = source(sourceId).getMangaUpdate(manga, emptyList(), fetchDetails = false, fetchChapters = true)
        mapOf("chapters" to update.chapters.map { it.toMap() })
      }
    }

    AsyncFunction("getDns") { Injekt.get<NetworkHelper>().dns }

    AsyncFunction("setDns") { dns: String -> Injekt.get<NetworkHelper>().dns = dns }

    AsyncFunction("challengedHosts") { ChallengedHosts.hosts.toList() }

    AsyncFunction("mangaWebUrl") Coroutine { sourceId: String, mangaUrl: String ->
      withContext(Dispatchers.IO) {
        try {
          val manga = SManga.create().apply {
            url = mangaUrl
            title = ""
          }
          (source(sourceId) as? HttpSource)?.getMangaUrl(manga)
        } catch (e: CancellationException) {
          throw e
        } catch (e: Throwable) {
          null
        }
      }
    }

    AsyncFunction("pages") Coroutine { sourceId: String, chapterUrl: String, memo: String? ->
      withContext(Dispatchers.IO) {
        val source = source(sourceId) as HttpSource
        val chapter = SChapter.create().apply {
          url = chapterUrl
          name = ""
          if (memo != null) this.memo = Json.parseToJsonElement(memo).jsonObject
        }
        source.getPageList(chapter).map { page ->
          if (page.imageUrl == null) page.imageUrl = source.getImageUrl(page)
          val request = source.hostImageRequest(page)
          // The page's own url: `image` builds its request (Mihon's getImage).
          mapOf("index" to page.index, "url" to page.url, "imageUrl" to page.imageUrl, "headers" to request.headers.toMap())
        }
      }
    }

    // The reader shows each page from here, never its url: the source's
    // interceptors may rewrite it (descramblers).
    AsyncFunction("image") Coroutine { sourceId: String, url: String, imageUrl: String, index: Int ->
      pageCache.fetch(source(sourceId) as HttpSource, url, imageUrl, index)
    }

    AsyncFunction("stagePage") Coroutine { sourceId: String, url: String, imageUrl: String, index: Int, stage: String, name: String ->
      val dir = File(staging, ChapterArchive.checkId(stage))
      ChapterArchive.checkId(name)
      val page = pageCache.fetch(source(sourceId) as HttpSource, url, imageUrl, index)
      withContext(Dispatchers.IO) {
        ChapterArchive.stage(File(java.net.URI(page["uri"] as String)), page["type"] as String?, dir, name)
      }
      null
    }

    AsyncFunction("pack") Coroutine { stage: String, comicInfo: String ->
      withContext(Dispatchers.IO) {
        val dest = File(packed, "${ChapterArchive.checkId(stage)}.cbz")
        ChapterArchive.pack(File(staging, stage), comicInfo, dest)
        mapOf("uri" to dest.toPath().toUri().toString())
      }
    }

    AsyncFunction("dropStage") Coroutine { stage: String ->
      withContext(Dispatchers.IO) {
        File(staging, ChapterArchive.checkId(stage)).deleteRecursively()
        File(packed, "$stage.cbz").delete()
        null
      }
    }

    AsyncFunction("unpack") Coroutine { uri: String, key: String ->
      withContext(Dispatchers.IO) {
        val dir = File(unpacked, ChapterArchive.checkId(key))
        val parsed = Uri.parse(uri)
        require(parsed.path.orEmpty().endsWith(".cbz")) { "Not a CBZ" }
        val files = ChapterArchive.unpackCached({
          if (parsed.scheme == "content") {
            checkNotNull(app.contentResolver.openInputStream(parsed)) { "Can't open $uri" }
          } else File(java.net.URI(uri)).inputStream()
        }, dir)
        ChapterArchive.prune(unpacked, 3)
        files.mapIndexed { i, f -> mapOf("index" to i, "uri" to f.toPath().toUri().toString()) }
      }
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
      withContext(Dispatchers.IO) {
        ChapterArchive.cached(File(unpacked, ChapterArchive.checkId(key)))
          ?.mapIndexed { i, f -> mapOf("index" to i, "uri" to f.toPath().toUri().toString()) }
      }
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

  private suspend fun install(apkUrl: String, signingKey: String): Map<String, Any?> {
    extensionsDir.mkdirs()
    val download = File.createTempFile("download", ".apk", extensionsDir)
    try {
      Injekt.get<NetworkHelper>().client.newCall(GET(apkUrl)).awaitSuccess().use { response ->
        download.outputStream().use { response.body.byteStream().copyTo(it) }
      }
      val info = packageInfo(download) ?: error("$apkUrl isn't an APK")
      // Loading runs extension code in the app: only the repo's key gets here.
      check(signingKey.lowercase() in signatures(info)) { "${info.packageName} isn't signed by the repo key" }
      metadata(info, download)
      val target = File(extensionsDir, "${info.packageName}.ext")
      val backup = File(extensionsDir, "${info.packageName}.bak")
      // Installs of one package take turns replacing and loading its file.
      return synchronized(lock) {
        backup.delete()
        val hadPrevious = target.renameTo(backup)
        try {
          check(download.renameTo(target)) { "Couldn't store ${info.packageName}" }
          // Android 14+ refuses to load code from a writable file.
          target.setReadOnly()
          load(target, overwriteIcon = true).also { backup.delete() }
        } catch (e: Throwable) {
          // The old version stays when the new one can't be stored or loaded.
          target.setWritable(true)
          target.delete()
          if (hadPrevious) backup.renameTo(target)
          throw e
        }
      }
    } finally {
      download.delete()
    }
  }

  private fun applicationInfo(info: PackageInfo, apk: File) = requireNotNull(info.applicationInfo).apply {
    sourceDir = apk.path
    publicSourceDir = apk.path
  }

  private fun metadata(info: PackageInfo, apk: File): Bundle {
    val appInfo = applicationInfo(info, apk)
    val meta = requireNotNull(appInfo.metaData) { "${info.packageName} has no extension metadata" }
    val lib = libVersion(info, meta)
    check(lib in SUPPORTED_LIBS) { "${info.packageName} targets extensions-lib $lib, only ${SUPPORTED_LIBS.joinToString()} are supported" }
    return meta
  }

  // As Mihon: no lib in the metadata means it's in versionName (1.4.3 -> 1.4).
  private fun libVersion(info: PackageInfo, meta: Bundle): Float =
    meta.getFloat("tachiyomix.extensionLib").takeUnless { it == 0f }
      ?: info.versionName.orEmpty().substringBeforeLast('.').toFloatOrNull()
      ?: 0f

  // The launcher icon as a PNG next to the APK; null when it can't be read,
  // so a bad icon never fails a load.
  private fun icon(info: PackageInfo, apk: File, overwrite: Boolean): String? {
    val png = File(extensionsDir, info.packageName + ICON_FILE)
    return try {
      if (overwrite || !png.exists()) {
        File(extensionsDir, "${info.packageName}.png").delete()
        val drawable = app.packageManager.getApplicationIcon(applicationInfo(info, apk))
        png.outputStream().use { toBitmap(drawable).compress(Bitmap.CompressFormat.PNG, 100, it) }
      }
      Uri.fromFile(png).toString()
    } catch (e: Throwable) {
      Log.w("ExtensionRuntime", "No icon for ${info.packageName}", e)
      png.delete()
      null
    }
  }

  // Edge to edge: tiles clip their own shape, so the launcher's mask and
  // padding would show as a frame.
  private fun toBitmap(drawable: Drawable): Bitmap {
    val width = if (drawable.intrinsicWidth > 0) drawable.intrinsicWidth else ICON_SIZE
    val height = if (drawable.intrinsicHeight > 0) drawable.intrinsicHeight else ICON_SIZE
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && drawable is AdaptiveIconDrawable) {
      // Unmasked layers, scaled so the 72dp safe zone of the 108dp canvas
      // fills the bitmap like a maskless launcher.
      val side = width * 2 / 3
      return Bitmap.createBitmap(side, side, Bitmap.Config.ARGB_8888).also { bitmap ->
        listOfNotNull(drawable.background, drawable.foreground).forEach {
          it.setBounds(-side / 4, -side / 4, side + side / 4, side + side / 4)
          it.draw(Canvas(bitmap))
        }
      }
    }
    val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888).also {
      drawable.setBounds(0, 0, width, height)
      drawable.draw(Canvas(it))
    }
    return opaqueCrop(bitmap)
  }

  // Legacy icons draw their shape in a transparent margin with a soft
  // shadow: keep only the fully opaque body.
  private fun opaqueCrop(bitmap: Bitmap): Bitmap {
    val pixels = IntArray(bitmap.width * bitmap.height)
    bitmap.getPixels(pixels, 0, bitmap.width, 0, 0, bitmap.width, bitmap.height)
    var left = bitmap.width; var top = bitmap.height; var right = -1; var bottom = -1
    pixels.forEachIndexed { i, pixel ->
      if (pixel ushr 24 == 0xFF) {
        left = minOf(left, i % bitmap.width)
        right = maxOf(right, i % bitmap.width)
        top = minOf(top, i / bitmap.width)
        bottom = maxOf(bottom, i / bitmap.width)
      }
    }
    // Nothing fully opaque (a translucent or empty icon): kept as drawn.
    if (right < 0) return bitmap
    return Bitmap.createBitmap(bitmap, left, top, right - left + 1, bottom - top + 1)
  }

  private fun load(apk: File, overwriteIcon: Boolean = false): Map<String, Any?> {
    val info = packageInfo(apk) ?: error("${apk.name} isn't an APK")
    val meta = metadata(info, apk)

    val parent = app.classLoader
    val loader = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      DelegateLastClassLoader(apk.path, null, parent)
    } else {
      PathClassLoader(apk.path, parent)
    }
    val loaded = requireNotNull(meta.getString("tachiyomi.extension.class")).split(";").flatMap {
      val name = it.trim().let { cls -> if (cls.startsWith(".")) info.packageName + cls else cls }
      when (val instance = Class.forName(name, false, loader).getDeclaredConstructor().newInstance()) {
        is Source -> listOf(instance)
        is SourceFactory -> instance.createSources()
        else -> error("Unknown source class ${instance.javaClass}")
      }
    }.filterIsInstance<CatalogueSource>()
    // Drop the old version's ids, so ones this version lacks stop resolving.
    unregister(info.packageName)
    loaded.forEach { sources[it.id] = it }

    val extension = mapOf(
      "pkg" to info.packageName,
      "name" to name(info, apk, meta),
      "version" to info.versionName.orEmpty(),
      // Via string so 1.6f reaches JS as 1.6, not 1.600000023841858.
      "lib" to libVersion(info, meta).toString().toDouble(),
      "signingKey" to signatures(info).firstOrNull().orEmpty(),
      "icon" to icon(info, apk, overwriteIcon),
      "sources" to loaded.map {
        // Some extensions throw here (an unset baseUrl); no website then.
        val homeUrl = runCatching { (it as? HttpSource)?.getHomeUrl() }.getOrNull()
        // Covers load with them, as in Mihon: some image hosts refuse a request
        // without the site's Referer.
        val headers = runCatching { (it as? HttpSource)?.headers?.toMap() }.getOrNull().orEmpty()
        mapOf("id" to it.id.toString(), "name" to it.name, "lang" to it.lang, "homeUrl" to homeUrl, "headers" to headers)
      },
    )
    extensions[info.packageName] = extension
    return extension
  }

  // As Mihon: no tachiyomix.name means the app label, else the package.
  private fun name(info: PackageInfo, apk: File, meta: Bundle): String =
    meta.getString("tachiyomix.name")
      ?: app.packageManager.getApplicationLabel(applicationInfo(info, apk)).toString()
        .substringAfter("Tachiyomi: ").ifBlank { null }
      ?: info.packageName

  // Extensions live in memory: after a restart the first call reloads them.
  private fun loadStored(): Map<String, Map<String, Any?>> = synchronized(lock) {
    extensionsDir.listFiles { file -> file.extension == "ext" }?.forEach {
      if (!extensions.containsKey(it.nameWithoutExtension)) {
        // A file that fails to load is skipped so it can't hide the others.
        try { load(it) } catch (e: Throwable) { Log.w("ExtensionRuntime", "Skipping ${it.name}", e) }
      }
    }
    extensions
  }

  private fun source(id: String): CatalogueSource {
    val key = id.toLong()
    return sources[key] ?: run { loadStored(); sources[key] } ?: error("Source $id isn't installed")
  }

  private fun unregister(pkg: String) {
    extensions.remove(pkg)?.let { extension ->
      (extension["sources"] as List<*>).forEach { sources.remove((it as Map<*, *>)["id"].toString().toLong()) }
    }
  }

  private fun uninstall(pkg: String) = synchronized(lock) {
    // The package names a file in extensionsDir: it must not reach outside.
    require(pkg.isNotEmpty() && '/' !in pkg && pkg != "." && pkg != "..") { "Invalid package name" }
    unregister(pkg)
    val file = File(extensionsDir, "$pkg.ext")
    file.setWritable(true)
    file.delete()
    File(extensionsDir, pkg + ICON_FILE).delete()
    Unit
  }

  @Suppress("DEPRECATION")
  private fun packageInfo(apk: File): PackageInfo? = app.packageManager.getPackageArchiveInfo(
    apk.path,
    PackageManager.GET_META_DATA or
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES,
  )

  // As Mihon and the repo index: SHA-256 of each signing certificate, in hex.
  @Suppress("DEPRECATION")
  private fun signatures(info: PackageInfo): List<String> {
    val signers = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      info.signingInfo?.apkContentsSigners
    } else {
      info.signatures
    }
    return signers.orEmpty().map { signer ->
      MessageDigest.getInstance("SHA-256").digest(signer.toByteArray()).joinToString("") { "%02x".format(it) }
    }
  }
}

private fun MangasPage.toMap() = mapOf("mangas" to mangas.map { it.toMap() }, "hasNextPage" to hasNextPage)

private fun SManga.toMap() = mapOf(
  "url" to url,
  "title" to title,
  "thumbnailUrl" to thumbnail_url,
  "author" to author,
  "artist" to artist,
  "description" to description,
  "genre" to genre,
  "status" to status,
  // Opaque to the app, like a chapter's: lib 1.6 sources read it back in
  // chapters; null when the source keeps none.
  "memo" to memo.takeIf { it.isNotEmpty() }?.toString(),
)

private fun SChapter.toMap() = mapOf(
  "url" to url,
  "name" to name,
  "number" to chapter_number,
  "scanlator" to scanlator,
  "dateUpload" to date_upload,
  // Opaque to the app: lib 1.6 sources read it back in getPageList; null
  // when the source keeps none.
  "memo" to memo.takeIf { it.isNotEmpty() }?.toString(),
)
