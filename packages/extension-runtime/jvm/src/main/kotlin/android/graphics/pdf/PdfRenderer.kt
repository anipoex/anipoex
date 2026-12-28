package android.graphics.pdf

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Rect
import android.os.ParcelFileDescriptor
import anipoex.server.Host
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.float
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.io.IOException
import java.util.Base64

/** Android's PdfRenderer: the app reads the file and draws its pages. */
class PdfRenderer(descriptor: ParcelFileDescriptor) : AutoCloseable {
    private val path = descriptor.file.absolutePath

    // Opened here, so a broken file fails where it does on Android.
    val pageCount: Int = call("pdfPages").jsonPrimitive.int

    fun openPage(index: Int): Page {
        require(index in 0 until pageCount) { "Invalid page index" }
        return Page(index)
    }

    override fun close() {}

    private fun call(method: String, vararg args: Pair<String, Int>): JsonElement {
        val host = Host.call ?: throw IllegalStateException("This app has no PDF engine")
        return try {
            host(
                method,
                buildJsonObject {
                    put("path", path)
                    for ((name, value) in args) put(name, value)
                },
            )
        } catch (e: IllegalStateException) {
            throw IOException("Can't read this PDF: ${e.message}", e)
        }
    }

    inner class Page internal constructor(val index: Int) : AutoCloseable {
        val width: Int
        val height: Int

        init {
            // Points, cut to whole ones as Android does.
            val (width, height) = call("pdfSize", "index" to index).jsonArray.map { it.jsonPrimitive.float.toInt() }
            this.width = width
            this.height = height
        }

        /** Stretched over the whole [destination], on what's already there. */
        fun render(destination: Bitmap, destClip: Rect?, transform: Matrix?, renderMode: Int) {
            // shortcut: no source draws part of a page; send both to the hosts
            // when one does.
            if (destClip != null || transform != null) throw UnsupportedOperationException("PdfRenderer draws whole pages only")
            val png = call("pdfRender", "index" to index, "width" to destination.getWidth(), "height" to destination.getHeight())
            val bytes = Base64.getDecoder().decode(png.jsonPrimitive.content)
            Canvas(destination).drawBitmap(checkNotNull(BitmapFactory.decodeByteArray(bytes, 0, bytes.size)), 0f, 0f, null)
        }

        override fun close() {}
    }
}
