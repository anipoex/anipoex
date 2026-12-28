package anipoex.server

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.io.TempDir
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.util.Base64
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class PdfRendererTest {
    @TempDir
    lateinit var dir: File

    @AfterEach
    fun reset() {
        Host.call = null
    }

    private fun open(file: File) = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)

    // As a source turns a chapter's page into the image it serves.
    @Test
    fun aPageIsDrawnOverTheBitmap() {
        val file = File(dir, "chapter.pdf").apply { writeText("%PDF") }
        val sent = CopyOnWriteArrayList<Pair<String, JsonObject>>()
        val drawn = Png.encode(400, 600, IntArray(400 * 600))
        Host.call = { method, args ->
            sent += method to args
            when (method) {
                "pdfPages" -> JsonPrimitive(2)
                "pdfSize" -> JsonArray(listOf(JsonPrimitive(200.7), JsonPrimitive(300)))
                "pdfRender" -> JsonPrimitive(Base64.getEncoder().encodeToString(drawn))
                else -> JsonPrimitive(Base64.getEncoder().encodeToString(byteArrayOf(1, 2, 3)))
            }
        }
        val out = ByteArrayOutputStream()
        open(file).use { descriptor ->
            PdfRenderer(descriptor).use { renderer ->
                assertEquals(2, renderer.pageCount)
                assertFailsWith<IllegalArgumentException> { renderer.openPage(2) }
                renderer.openPage(1).use { page ->
                    assertEquals(200 to 300, page.width to page.height)
                    val bitmap = Bitmap.createBitmap(page.width * 2, page.height * 2, Bitmap.Config.ARGB_8888)
                    bitmap.eraseColor(Color.WHITE)
                    assertFailsWith<UnsupportedOperationException> { page.render(bitmap, null, Matrix(), 1) }
                    page.render(bitmap, null, null, 1)
                    bitmap.compress(Bitmap.CompressFormat.JPEG, 90, out)
                }
            }
        }
        assertContentEquals(byteArrayOf(1, 2, 3), out.toByteArray())
        val render = sent.single { it.first == "pdfRender" }.second
        assertEquals(file.absolutePath, render.getValue("path").jsonPrimitive.content)
        assertEquals(listOf(1, 400, 600), listOf("index", "width", "height").map { render.getValue(it).jsonPrimitive.int })
        // White first, then the page over it.
        val ops = sent.last().second.getValue("bitmaps").jsonArray.last().jsonObject.getValue("ops").jsonArray
        assertEquals(listOf(setOf("fill"), setOf("bitmap", "src", "dst", "matrix")), ops.map { it.jsonObject.keys })
    }

    @Test
    fun aBrokenFileFailsAsAnIoError() {
        assertFailsWith<FileNotFoundException> { open(File(dir, "missing.pdf")) }
        val file = File(dir, "page.html").apply { writeText("<html>") }
        Host.call = { _, _ -> error("File not in PDF format or corrupted") }
        assertFailsWith<IOException> { PdfRenderer(open(file)) }
    }
}
