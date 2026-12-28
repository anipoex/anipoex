package anipoex.server

import android.app.Presentation
import android.content.Context
import android.content.pm.PackageManager
import android.content.SharedPreferences
import android.hardware.display.DisplayManager
import android.media.ImageReader
import android.net.Uri
import android.os.Handler
import android.os.HandlerThread
import android.os.LocaleList
import android.os.Looper
import android.text.Html
import android.util.Base64
import android.util.Log
import android.util.LruCache
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import java.io.ByteArrayOutputStream
import java.io.PrintStream
import java.io.File
import java.util.Locale
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class ShimsTest {
    @Test
    fun base64() {
        assertEquals("aGVsbG8=\n", Base64.encodeToString("hello".toByteArray(), Base64.DEFAULT))
        assertEquals("aGVsbG8=", Base64.encodeToString("hello".toByteArray(), Base64.NO_WRAP))
        val bytes = byteArrayOf(0xfb.toByte(), 0xff.toByte())
        assertEquals("-_8", Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP))
        assertContentEquals("hello".toByteArray(), Base64.decode("aGVsbG8", Base64.DEFAULT))
        assertContentEquals("hello".toByteArray(), Base64.decode("aGVs\nbG8=", Base64.DEFAULT))
        assertContentEquals("hello".toByteArray(), Base64.decode("aGVsbG8=".toByteArray(), Base64.DEFAULT))
        assertContentEquals(bytes, Base64.decode("-_8", Base64.URL_SAFE))
        assertFailsWith<IllegalArgumentException> { Base64.decode("@@@", Base64.DEFAULT) }
    }

    @Test
    fun uri() {
        assertEquals("a%20b%2Fc", Uri.encode("a b/c"))
        assertEquals("a%20b/c", Uri.encode("a b/c", "/"))
        assertEquals("a b/c", Uri.decode("a%20b%2Fc"))
        val uri = Uri.parse("https://example.com/a/b?x=1&x=2")
        assertEquals(listOf("1", "2"), uri.getQueryParameters("x"))
        assertEquals("1", uri.getQueryParameter("x"))
        assertEquals(listOf("a", "b"), uri.pathSegments)
        assertEquals("https", uri.scheme)
        assertEquals("example.com", uri.host)
        assertEquals("/a/b", uri.path)
        assertEquals("x=1&x=2", uri.query)
        assertEquals("b", uri.lastPathSegment)
        assertEquals(
            "https://example.com/p%20q?k=v%20w",
            Uri.parse("https://example.com").buildUpon().appendPath("p q").appendQueryParameter("k", "v w").build().toString(),
        )
        assertEquals(
            "https://example.com/a/b",
            Uri.parse("https://example.com/a").buildUpon().appendEncodedPath("b").build().toString(),
        )
        assertEquals(
            "https://example.com/a",
            uri.buildUpon().path("/a").clearQuery().build().toString(),
        )
        assertEquals("https://example.com/z", Uri.Builder().scheme("https").authority("example.com").path("/z").build().toString())
    }

    @Test
    fun lruCache() {
        val cache = LruCache<String, Int>(2)
        cache.put("a", 1)
        cache.put("b", 2)
        cache.get("a")
        cache.put("c", 3)
        assertNull(cache.get("b"))
        assertNotNull(cache.get("a"))
        assertEquals(2, cache.size())
        cache.evictAll()
        assertEquals(0, cache.size())
    }

    @Test
    fun cookieManager() {
        val cookies = CookieManager.getInstance()
        cookies.removeAllCookies(null)
        cookies.setCookie("https://example.com/x", "a=1")
        cookies.setCookie("https://example.com/x", "b=2")
        assertEquals("a=1; b=2", cookies.getCookie("https://example.com/y"))
        assertNull(cookies.getCookie("https://other.example.org/"))
        var cleared: Boolean? = null
        cookies.removeAllCookies { cleared = it }
        assertEquals(true, cleared)
        assertNull(cookies.getCookie("https://example.com/y"))
    }

    @Test
    fun cookieManagerFollowsDomainPathAndExpiry() {
        val cookies = CookieManager.getInstance()
        cookies.removeAllCookies(null)
        cookies.setCookie("https://www.example.com/", "wide=1; Domain=example.com")
        cookies.setCookie("https://example.com/", "deep=1; Path=/api")
        cookies.setCookie("https://example.com/", "gone=1; Max-Age=0")
        assertEquals("wide=1", cookies.getCookie("https://cdn.example.com/"))
        assertEquals("wide=1; deep=1", cookies.getCookie("https://example.com/api/list"))
        // Max-Age=0 deletes, as AndroidCookieJar.remove relies on.
        cookies.setCookie("https://example.com/", "deep=; Path=/api; Max-Age=0")
        assertEquals("wide=1", cookies.getCookie("https://example.com/api/list"))
        cookies.removeAllCookies(null)
    }

    @Test
    fun handlerRunsOnTheMainLooper() {
        assertNull(Looper.myLooper())
        val ran = CountDownLatch(2)
        var looper: Looper? = null
        val handler = Handler(Looper.getMainLooper())
        handler.post {
            looper = Looper.myLooper()
            ran.countDown()
        }
        val cancelled = Runnable { error("removed callbacks ran") }
        handler.postDelayed(cancelled, 200)
        handler.removeCallbacks(cancelled)
        handler.postDelayed({ ran.countDown() }, 10)
        assertTrue(ran.await(5, TimeUnit.SECONDS))
        assertEquals(Looper.getMainLooper(), looper)
    }

    @Test
    fun handlerThreadRunsPostsUntilItQuits() {
        val thread = HandlerThread("drain").apply { start() }
        var looper: Looper? = null
        val ran = CountDownLatch(1)
        val handler = Handler(thread.looper)
        assertTrue(
            handler.post {
                looper = Looper.myLooper()
                ran.countDown()
            },
        )
        assertTrue(ran.await(5, TimeUnit.SECONDS))
        assertEquals(thread.looper, looper)
        assertTrue(thread.quitSafely())
        thread.join()
        assertFalse(handler.post { error("posted after quit") })
    }

    @Test
    fun localeListHoldsTheDefaultLocale() {
        val locales = LocaleList.getDefault()
        assertEquals(1, locales.size())
        assertEquals(Locale.getDefault(), locales[0])
    }

    @Test
    fun virtualDisplayTakesAView() {
        val context = object : Context() {
            override fun getCacheDir(): File = error("unused")
            override fun getFilesDir(): File = error("unused")
            override fun getPackageName(): String = error("unused")
            override fun getPackageManager(): PackageManager = error("unused")
            override fun getSharedPreferences(name: String, mode: Int): SharedPreferences = error("unused")
        }
        val reader = ImageReader.newInstance(1080, 1920, 1, 2)
        reader.setOnImageAvailableListener({ error("no frames here") }, null)
        val manager = context.getSystemService("display") as DisplayManager
        val display = manager.createVirtualDisplay("display", 1080, 1920, 320, reader.surface, 0)
        val view = View(context)
        Presentation(context, display.display).run {
            setContentView(view, ViewGroup.LayoutParams(1080, 1920))
            show()
        }
        (view.parent as ViewGroup).setOnHierarchyChangeListener(null)
        assertNull(reader.acquireLatestImage())
        display.release()
        reader.setOnImageAvailableListener(null, null)
        reader.close()
    }

    @Test
    fun dialogHelpersNeverShowOrFire() {
        val app = android.app.Application(File("unused"), "1", 1)
        app.registerActivityLifecycleCallbacks(null)
        val dialog = android.app.AlertDialog.Builder(app).setPositiveButton("OK") { _, _ -> error("never pressed") }.create()
        dialog.setOnDismissListener { error("never dismissed") }
        dialog.show()
        assertFalse(dialog.isShowing())
        assertEquals("", android.widget.EditText(app).getText().toString())
        assertEquals(android.content.res.Configuration.UI_MODE_NIGHT_NO, app.getResources().getConfiguration().uiMode)
    }

    @Test
    fun textWrapsToTheLayoutWidth() {
        // At 20px, Helvetica's "one two" is 70px wide, "one two three" 121px.
        val paint = android.text.TextPaint().apply { setTextSize(20f) }
        assertEquals(70.04f, paint.measureText("one two"), 0.01f)
        val layout = android.text.StaticLayout.Builder.obtain("one two three\n\nfour", 0, 19, paint, 80).build()
        assertEquals(4, layout.getLineCount())
        assertEquals(listOf("one two", "three", "", "four"), android.text.Layout.wrap("one two three\n\nfour", paint, 80f))
        assertEquals(Math.ceil(4 * 20 * 1.17).toInt(), layout.getHeight())
        // A word wider than the line breaks between letters; "m" is 16.66px.
        assertEquals(listOf("mm", "mm", "m"), android.text.Layout.wrap("mmmmm", paint, 40f))
        // Wide characters break between any two, a hyphen after itself; each
        // CJK character is 20px here.
        assertEquals(listOf("日本", "語"), android.text.Layout.wrap("日本語", paint, 40f))
        assertEquals(listOf("one-", "two"), android.text.Layout.wrap("one-two", paint, 50f))
    }

    // As a source gives a fallback font to the characters a paint can't draw.
    @Test
    fun spannedTextLaysOutAsItsCharacters() {
        val paint = android.text.TextPaint().apply { setTextSize(20f) }
        val copy = android.text.TextPaint(paint)
        assertEquals(20f, copy.getTextSize())
        assertTrue(copy.hasGlyph("a"))
        val span = object : android.text.style.MetricAffectingSpan() {
            override fun updateMeasureState(paint: android.text.TextPaint) = error("no layout applies spans")
            override fun updateDrawState(paint: android.text.TextPaint) = error("no layout applies spans")
        }
        val text = android.text.SpannableString("one two three").apply { setSpan(span, 0, 3, 0) }
        assertEquals(2, android.text.StaticLayout(text, copy, 80).getLineCount())
    }

    @Test
    fun base64Stream() {
        val encoded = "aGVs\nbG8=".byteInputStream()
        assertEquals("hello", android.util.Base64InputStream(encoded, android.util.Base64.DEFAULT).reader().readText())
    }

    @Test
    fun collatorSortsAsNames() {
        val order = (android.icu.text.Collator.getInstance(java.util.Locale.ROOT) as android.icu.text.RuleBasedCollator).apply {
            setStrength(android.icu.text.Collator.PRIMARY)
            setNumericCollation(true)
        }.freeze()
        assertEquals(listOf("(b)", "2 x", "10 x", "Árbol", "arco", "Zeta"), listOf("Zeta", "10 x", "arco", "2 x", "Árbol", "(b)").sortedWith(order))
        assertEquals(0, order.compare("ÁRBOL", "arbol"))
    }

    @Test
    fun wordsAndSearchIgnoreAccents() {
        fun text(value: String) = java.text.StringCharacterIterator(value)
        val words = android.icu.text.BreakIterator.getWordInstance().apply { setText(text("Don't go!")) }
        assertEquals(0, words.first())
        val found = generateSequence { words.next().takeIf { it != android.icu.text.BreakIterator.DONE } }.map { it to (words.getRuleStatus() != 0) }
        assertEquals(listOf(5 to true, 6 to false, 8 to true, 9 to false), found.toList())

        val collator = android.icu.text.Collator.getInstance() as android.icu.text.RuleBasedCollator
        val search = android.icu.text.StringSearch("ana", text("Baña\u0301ná"), collator)
        assertEquals(1, search.first())
        assertEquals("aña\u0301", search.getMatchedText())
        assertEquals(android.icu.text.SearchIterator.DONE, search.next())
        search.setOverlapping(true)
        search.first()
        assertEquals(3, search.next())
        assertEquals("a\u0301ná", search.getMatchedText())
        search.setPattern("zz")
        assertEquals(android.icu.text.SearchIterator.DONE, search.first())
    }

    @Test
    fun matrixPlacesABitmap() {
        val matrix = android.graphics.Matrix().apply {
            postScale(2f, 3f, 10f, 10f)
            postTranslate(5f, -1f)
        }
        // The pivot stays, then moves by the translation.
        assertContentEquals(floatArrayOf(2f, 0f, 0f, 3f, -5f, -21f), matrix.values)
    }

    @Test
    fun bundle() {
        val inner = android.os.Bundle().apply { putInt("version", 1) }
        val bundle = android.os.Bundle().apply { putBundle("patch", inner) }
        assertEquals(inner, bundle.getBundle("patch"))
        assertNull(bundle.getBundle("other"))
        assertNull(inner.getString("version"))
    }

    @Test
    fun color() {
        assertEquals(0xFF112233.toInt(), android.graphics.Color.parseColor("#112233"))
        assertEquals(0x80112233.toInt(), android.graphics.Color.parseColor("#80112233"))
        assertEquals(0x22, android.graphics.Color.green(android.graphics.Color.rgb(0x11, 0x22, 0x33)))
        val paint = android.graphics.Paint().apply { setColor(android.graphics.Color.RED); setAlpha(0x80) }
        assertEquals(0x80FF0000.toInt(), paint.getColor())
    }

    @Test
    fun html() {
        assertEquals("a\nb & c", Html.fromHtml("a<br>b &amp; c", 0).toString())
        assertEquals("x\n\ny", Html.fromHtml("<p>x</p><p>y</p>", 0).toString())
        assertEquals("plain", Html.fromHtml("<b>plain</b>").toString())
    }

    @Test
    fun log() {
        val error = IllegalStateException("boom")
        assertEquals("", Log.getStackTraceString(null))
        assertContains(Log.getStackTraceString(error), "IllegalStateException: boom")
        assertContains(Log.getStackTraceString(error), "at anipoex.server.ShimsTest.log")
        assertTrue(Log.isLoggable("t", Log.WARN))
        assertTrue(Log.isLoggable("t", Log.ASSERT))
        assertFalse(Log.isLoggable("t", Log.INFO))
        val captured = ByteArrayOutputStream()
        val stderr = System.err
        System.setErr(PrintStream(captured, true))
        try {
            val results = listOf(
                Log.v("t", "v", error), Log.d("t", "d", error), Log.i("t", "i", error), Log.w("t", "w", error), Log.w("t", error),
                Log.wtf("t", "wtf"), Log.wtf("t", "wtf", error), Log.wtf("t", error),
            )
            assertEquals(List(8) { 0 }, results)
        } finally {
            System.setErr(stderr)
        }
        val log = captured.toString()
        assertContains(log, "V/t: v\njava.lang.IllegalStateException: boom")
        assertContains(log, "W/t: java.lang.IllegalStateException: boom")
        assertContains(log, "A/t: wtf\n")
    }
}
