package anipoex.runtime

import eu.kanade.tachiyomi.source.model.Page
import eu.kanade.tachiyomi.source.online.HttpSource
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.security.MessageDigest

/**
 * Fetched through the source's own client, as Mihon's reader does, so its
 * interceptors run (descramblers, rate limits, cookies).
 */
class PageCache(private val dir: File, private val limit: Int = 500) {
    /**
     * The Content-Type is null when the site gave none or the page is cached.
     * [url] goes in too: some sources' image requests read it.
     */
    suspend fun fetch(source: HttpSource, url: String, imageUrl: String, index: Int): Map<String, Any?> = withContext(Dispatchers.IO) {
        // Both: an imageUrl can be a bare path that only the url makes unique.
        val name = MessageDigest.getInstance("SHA-256").digest("$url\n$imageUrl".toByteArray()).joinToString("") { "%02x".format(it) }
        val file = File(dir, name)
        // Touched so the pages being read stay among the newest.
        if (file.setLastModified(System.currentTimeMillis())) return@withContext mapOf("uri" to file.toPath().toUri().toString(), "type" to null)
        source.getImage(Page(index, url, imageUrl)).use { response ->
            // An error page sent as a 200: kept, every retry would read it again.
            val type = response.body.contentType()?.let { "${it.type}/${it.subtype}" }
            if (type == "text/html") throw IOException("The site sent a web page, not the image")
            dir.mkdirs()
            // Written aside and moved in, so a reader never shows half a page.
            val partial = File.createTempFile(name, ".part", dir)
            try {
                partial.outputStream().use { response.body.byteStream().copyTo(it) }
                Files.move(partial.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
            } finally {
                partial.delete()
            }
            prune()
            mapOf("uri" to file.toPath().toUri().toString(), "type" to type)
        }
    }

    private fun prune() {
        val pages = dir.listFiles { file -> !file.name.endsWith(".part") }.orEmpty()
        if (pages.size <= limit) return
        pages.sortedByDescending { it.lastModified() }.drop(limit).forEach { it.delete() }
    }
}
