package anipoex.server

import android.app.Activity
import android.app.ActivityThread
import android.app.AlertDialog
import android.app.Application
import android.app.Dialog
import android.app.Presentation
import android.graphics.Bitmap
import android.os.Looper
import android.webkit.ConsoleMessage
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import org.junit.jupiter.api.AfterEach
import java.io.File
import java.lang.reflect.InvocationHandler
import java.lang.reflect.Proxy
import java.util.Base64
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class WebViewTest {
    private val sent = CopyOnWriteArrayList<Pair<String, JsonObject>>()
    private val events = LinkedBlockingQueue<JsonObject>()
    private val responses = LinkedBlockingQueue<JsonObject>()

    @AfterEach
    fun reset() {
        Host.browserUserAgents.clear()
        Host.call = null
        CookieManager.getInstance().removeAllCookies(null)
    }

    // The app's browser, faked: wvEvents hands out the events a test queues,
    // one per call; wvDestroy closes the page.
    private fun browser(loadReply: (JsonObject) -> JsonElement = { JsonNull }, evaluate: (String) -> String = { "null" }) {
        Host.call = { method, args ->
            sent += method to args
            when (method) {
                "wvCreate" -> buildJsonObject {
                    put("id", ids.incrementAndGet())
                    put("userAgent", "Browser/1.0")
                }
                "wvEvents" -> {
                    val event = events.poll(5, TimeUnit.SECONDS)
                    buildJsonObject {
                        putJsonArray("events") { if (event != null && event !== CLOSED) add(event) }
                        put("closed", event === CLOSED)
                    }
                }
                "wvEvaluate" -> JsonPrimitive(evaluate(args.getValue("script").jsonPrimitive.content))
                "wvRespond" -> JsonNull.also { responses += args }
                "wvDestroy" -> JsonNull.also { events += CLOSED }
                "wvLoad", "wvLoadData" -> loadReply(args)
                else -> JsonNull
            }
        }
    }

    private fun event(type: String, vararg fields: Pair<String, JsonElement>) = JsonObject(mapOf("type" to JsonPrimitive(type)) + fields)

    private fun sentArgs(method: String) = sent.filter { it.first == method }.map { it.second }

    private fun <T> onMain(block: suspend () -> T): T = runBlocking { withTimeout(5_000) { withContext(Dispatchers.Main) { block() } } }

    // The screen as the extensions' helper finds it: by reflection.
    private fun screen(): Activity {
        ActivityThread.attach(Application(File("unused"), "1", 1))
        val thread = ActivityThread.currentActivityThread()
        val records = thread.javaClass.getDeclaredField("mActivities").apply { isAccessible = true }.get(thread) as Map<*, *>
        val record = records.values.single()!!
        assertEquals(false, record.javaClass.getDeclaredField("paused").apply { isAccessible = true }.get(record))
        return record.javaClass.getDeclaredField("activity").apply { isAccessible = true }.get(record) as Activity
    }

    private fun shows() = sent.map { it.first }.filter { it == "wvShow" || it == "wvHide" }

    @Test
    fun aDialogShowsTheWebViewInIt() {
        browser()
        val closed = LinkedBlockingQueue<String>()
        val dialog = onMain {
            val view = WebView(null)
            Dialog(screen()).apply {
                setContentView(FrameLayout(context).apply { addView(view) })
                setOnCancelListener { closed += "cancel" }
                setOnDismissListener { closed += "dismiss" }
                show()
            }
        }
        assertTrue(dialog.isShowing())
        assertEquals(listOf("wvShow"), shows())
        events += event("dismissed")
        assertEquals("cancel", closed.poll(5, TimeUnit.SECONDS))
        assertEquals("dismiss", closed.poll(5, TimeUnit.SECONDS))
        assertFalse(dialog.isShowing())
    }

    @Test
    fun aDialogHidesWithItsWindowsAlpha() {
        browser()
        onMain {
            val dialog = Dialog(screen()).apply { setContentView(WebView(null)) }
            val window = dialog.getWindow()
            fun alpha(value: Float) = window.setAttributes(window.attributes.apply { alpha = value })
            alpha(0f)
            dialog.show()
            assertTrue(dialog.isShowing())
            assertEquals(emptyList(), shows())
            alpha(1f)
            alpha(1f)
            assertEquals(listOf("wvShow"), shows())
            alpha(0f)
            dialog.dismiss()
            assertEquals(listOf("wvShow", "wvHide"), shows())
        }
    }

    @Test
    fun otherDialogsNeverShow() {
        browser()
        onMain {
            Presentation(screen(), null).apply { setContentView(WebView(null)) }.show()
            assertFailsWith<IllegalStateException> { AlertDialog.Builder(screen()).setView(WebView(null)).show() }
        }
        assertEquals(emptyList(), shows())
    }

    @Test
    fun runsAPageLikeTheExtensionsHelper() {
        browser { script -> if (script == "document.title") "\"Example\"" else "null" }
        val started = CopyOnWriteArrayList<String>()
        val logged = CompletableDeferred<String>()
        val title = onMain {
            assertEquals(Looper.getMainLooper(), Looper.myLooper())
            val done = CompletableDeferred<String>()
            val view = WebView(null)
            assertEquals("Browser/1.0", view.settings.userAgentString)
            view.settings.javaScriptEnabled = true
            view.webViewClient = object : WebViewClient() {
                override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                    assertEquals(Looper.getMainLooper(), Looper.myLooper())
                    started += url!!
                    view!!.evaluateJavascript("window.injected = true", null)
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    view!!.evaluateJavascript("document.title") { done.complete(it) }
                }
            }
            view.webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                    assertEquals(ConsoleMessage.MessageLevel.WARNING, consoleMessage!!.messageLevel())
                    logged.complete("${consoleMessage.message()} (${consoleMessage.sourceId()}:${consoleMessage.lineNumber()})")
                    return true
                }
            }
            view.loadUrl("https://example.com/", mapOf("Referer" to "https://example.com/"))
            events += event("pageStarted", "url" to JsonPrimitive("https://example.com/"))
            events += event("console", "level" to JsonPrimitive("warn"), "message" to JsonPrimitive("hi"), "source" to JsonPrimitive("a.js"), "line" to JsonPrimitive(3))
            events += event("pageFinished", "url" to JsonPrimitive("https://example.com/"), "cookies" to JsonArray(emptyList()))
            try {
                done.await()
            } finally {
                view.stopLoading()
                view.destroy()
            }
        }
        assertEquals("\"Example\"", title)
        assertEquals(listOf("https://example.com/"), started)
        assertEquals("hi (a.js:3)", runBlocking { withTimeout(5_000) { logged.await() } })
        // Scripts reach the browser in the order they were sent.
        assertEquals(listOf("window.injected = true", "document.title"), sentArgs("wvEvaluate").map { it.getValue("script").jsonPrimitive.content })
        val load = sentArgs("wvLoad").single()
        assertEquals("https://example.com/", load.getValue("headers").jsonObject.getValue("Referer").jsonPrimitive.content)
        val settings = load.getValue("settings").jsonObject
        assertEquals(JsonNull, settings.getValue("userAgent"))
        assertEquals("true", settings.getValue("javaScriptEnabled").jsonPrimitive.content)
        assertEquals("false", settings.getValue("blockImages").jsonPrimitive.content)
    }

    class Bridge {
        val received = LinkedBlockingQueue<String>()

        @JavascriptInterface
        fun post(message: String) {
            received += "$message on ${Thread.currentThread().name}"
        }

        fun hidden(message: String) {
            received += "hidden $message"
        }
    }

    @Test
    fun pageCallsReachAnnotatedMethodsOffTheMainThread() {
        browser()
        val bridge = Bridge()
        val view = WebView(null)
        // An anonymous object, as the helper registers, needs reflection made
        // accessible.
        val anonymous = LinkedBlockingQueue<String>()
        view.addJavascriptInterface(
            object {
                @JavascriptInterface
                fun postMessage(message: String) {
                    anonymous += message
                }
            },
            "anon",
        )
        view.addJavascriptInterface(bridge, "bridge")
        view.loadDataWithBaseURL("https://example.com/", "<p>", "text/html", "UTF-8", null)
        val interfaces = sentArgs("wvLoadData").single().getValue("settings").jsonObject.getValue("interfaces").jsonArray
            .associate { it.jsonObject.getValue("name").jsonPrimitive.content to it.jsonObject.getValue("methods").jsonArray.map { m -> m.jsonPrimitive.content } }
        assertEquals(mapOf("bridge" to listOf("post"), "anon" to listOf("postMessage")), interfaces)

        fun js(name: String, method: String, vararg args: String) =
            event("js", "name" to JsonPrimitive(name), "method" to JsonPrimitive(method), "args" to JsonArray(args.map { JsonPrimitive(it) }))
        events += js("bridge", "hidden", "x")
        events += js("bridge", "post", "a", "b")
        // In the page's order, one by one, as on Android's JavaBridge thread.
        for (part in 1..20) events += js("bridge", "post", "part $part")
        events += js("anon", "postMessage", "{}")
        assertEquals((1..20).map { "part $it on JavaBridge" }, List(20) { bridge.received.poll(5, TimeUnit.SECONDS) })
        assertEquals("{}", anonymous.poll(5, TimeUnit.SECONDS))
        assertNull(bridge.received.poll(200, TimeUnit.MILLISECONDS))
        view.destroy()
    }

    @Test
    fun interceptedRequestsAreAnsweredWithTheirBody() {
        browser()
        val view = WebView(null)
        val seen = LinkedBlockingQueue<WebResourceRequest>()
        view.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                seen += request!!
                if (!request.url.toString().endsWith("/blocked.js")) return null
                return WebResourceResponse("text/javascript", "UTF-8", 403, "Forbidden", mapOf("X-A" to "1"), "no".byteInputStream())
            }
        }
        fun request(requestId: Int, url: String) = event(
            "request",
            "requestId" to JsonPrimitive(requestId),
            "url" to JsonPrimitive(url),
            "method" to JsonPrimitive("POST"),
            "headers" to JsonObject(mapOf("Accept" to JsonPrimitive("*/*"))),
            "mainFrame" to JsonPrimitive(false),
        )
        events += request(1, "https://example.com/blocked.js")
        events += request(2, "https://example.com/ok.js")
        val answers = List(2) { assertNotNull(responses.poll(5, TimeUnit.SECONDS)) }.associateBy { it.getValue("requestId").jsonPrimitive.content }
        val blocked = answers.getValue("1").getValue("response").jsonObject
        assertEquals("403", blocked.getValue("status").jsonPrimitive.content)
        assertEquals("Forbidden", blocked.getValue("reason").jsonPrimitive.content)
        assertEquals("text/javascript", blocked.getValue("mimeType").jsonPrimitive.content)
        assertEquals("UTF-8", blocked.getValue("encoding").jsonPrimitive.content)
        assertEquals("1", blocked.getValue("headers").jsonObject.getValue("X-A").jsonPrimitive.content)
        assertEquals("no", String(Base64.getDecoder().decode(blocked.getValue("body").jsonPrimitive.content)))
        assertEquals(JsonNull, answers.getValue("2").getValue("response"))
        val first = seen.first { it.url.toString().endsWith("/blocked.js") }
        assertEquals("POST", first.method)
        assertEquals("*/*", first.requestHeaders["Accept"])
        assertFalse(first.isForMainFrame)
        view.destroy()
    }

    @Test
    fun cookiesGoWithEachLoadAndComeBackFromThePage() {
        browser()
        val cookies = CookieManager.getInstance()
        cookies.setCookie("https://example.com/", "a=1; Path=/")
        val finished = CompletableDeferred<String?>()
        val view = WebView(null)
        view.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                finished.complete(cookies.getCookie("https://sub.example.com/"))
            }
        }
        view.loadUrl("https://example.com/")
        val sentCookie = sentArgs("wvLoad").single().getValue("cookies").jsonArray.single().jsonObject
        assertEquals(
            mapOf("name" to "a", "value" to "1", "domain" to "example.com", "path" to "/", "expiresAt" to "null", "secure" to "false", "httpOnly" to "false", "hostOnly" to "true"),
            sentCookie.mapValues { it.value.jsonPrimitive.content },
        )

        val expiresAt = System.currentTimeMillis() + 3_600_000
        val earned = buildJsonObject {
            put("name", "clearance")
            put("value", "x")
            put("domain", ".example.com")
            put("path", "/")
            put("expiresAt", expiresAt)
            put("secure", true)
            put("httpOnly", true)
            put("hostOnly", false)
        }
        events += event("pageFinished", "url" to JsonPrimitive("https://example.com/"), "cookies" to JsonArray(listOf(earned)))
        assertEquals("clearance=x", runBlocking { withTimeout(5_000) { finished.await() } })
        assertEquals("a=1; clearance=x", cookies.getCookie("https://example.com/"))
        val stored = cookies.all().single { it.name == "clearance" }
        assertTrue(stored.secure && stored.httpOnly && !stored.hostOnly)
        assertEquals(expiresAt, stored.expiresAt)

        // Set by a request after the page finished (a site's session), as the
        // browser's store reports it.
        val session = buildJsonObject {
            put("name", "session")
            put("value", "s")
            put("domain", "example.com")
            put("path", "/")
            put("expiresAt", JsonNull)
            put("secure", true)
            put("httpOnly", true)
            put("hostOnly", true)
        }
        events += event("cookies", "cookies" to JsonArray(listOf(session)))
        val deadline = System.currentTimeMillis() + 5_000
        while (cookies.getCookie("https://example.com/")?.contains("session=s") != true && System.currentTimeMillis() < deadline) Thread.sleep(20)
        assertEquals("a=1; clearance=x; session=s", cookies.getCookie("https://example.com/"))
        view.destroy()
    }

    // iOS keeps Safari's user agent where an extension asks for Chrome's, so the
    // extension's requests to that site and its subdomains must go out as Safari.
    @Test
    fun aPageRunAsAnotherBrowserLendsItsUserAgentToTheSite() {
        // The browser answers a load with the user agent it runs as: as asked
        // on one site, its own on the other.
        browser(loadReply = { args -> JsonObject(mapOf("userAgent" to JsonPrimitive(if ("www." in args.toString()) "Chrome/1" else "Safari/1"))) })
        val view = WebView(null)
        view.settings.userAgentString = "Chrome/1"
        view.loadUrl("https://www.example.com/")
        view.loadUrl("https://example.com/")
        assertEquals(mapOf("example.com" to "Safari/1"), Host.browserUserAgents.toMap())
        assertEquals("Safari/1", Host.browserUserAgent("api.example.com"))
        assertNull(Host.browserUserAgent("example.org"))
        view.destroy()
    }

    // Android's old idiom: a `javascript:` URL runs in the current page
    // rather than loading anything.
    @Test
    fun javascriptUrlsRunInThePage() {
        val scripts = LinkedBlockingQueue<String>()
        browser { script -> scripts += script; "null" }
        val view = WebView(null)
        view.loadUrl("javascript:window.bridge.post(document.title%20+%20'!')")
        assertEquals("window.bridge.post(document.title + '!')", scripts.poll(5, TimeUnit.SECONDS))
        assertTrue(sentArgs("wvLoad").isEmpty())
        view.destroy()
    }

    @Test
    fun destroyClosesThePollerOnce() {
        browser()
        val view = WebView(null)
        val id = ids.get()
        val poller = Thread.getAllStackTraces().keys.single { it.name == "webview-events-$id" }
        view.destroy()
        view.destroy()
        poller.join(5_000)
        assertFalse(poller.isAlive)
        assertEquals(1, sentArgs("wvDestroy").size)
        // After destroy, nothing more reaches the browser.
        view.loadUrl("https://example.com/")
        view.evaluateJavascript("1", null)
        view.stopLoading()
        assertEquals(listOf("wvCreate", "wvDestroy"), sent.map { it.first }.filter { it != "wvEvents" })
    }

    @Test
    fun visualStateCallbacksCompleteOnTheMainThread() {
        browser()
        val view = WebView(null)
        val completed = CompletableDeferred<Pair<Long, Boolean>>()
        view.postVisualStateCallback(
            9,
            object : WebView.VisualStateCallback() {
                override fun onComplete(requestId: Long) {
                    completed.complete(requestId to (Looper.myLooper() == Looper.getMainLooper()))
                }
            },
        )
        assertEquals(9L to true, runBlocking { withTimeout(5_000) { completed.await() } })
        assertNull(view.parent)
        assertFalse(view.dispatchTouchEvent(null))
        view.destroy()
    }

    @Test
    fun noBrowserFails() {
        val error = assertFailsWith<IllegalStateException> { WebView(null) }
        assertEquals("This app has no browser", error.message)
        assertNotEquals<Any?>(null, runBlocking { withContext(Dispatchers.Main.immediate) { Looper.myLooper() } })
    }

    // As the extensions' helper calls it: boundary interfaces of its own over
    // the handlers, methods found by name.
    interface Factory {
        fun getSupportedFeatures(): Array<String>
        fun createWebView(view: WebView): InvocationHandler
    }

    interface Provider {
        fun getJavaScriptWorld(name: String): Int
        fun addWebMessageListener(name: String, origins: Array<String>, listener: InvocationHandler)
        fun addWebMessageListener(name: String, origins: Array<String>, listener: InvocationHandler, world: String)
        fun addDocumentStartJavaScript(script: String, origins: Array<String>): InvocationHandler
        fun addJavaScriptOnEvent(script: String, origins: Array<String>, event: Int, world: String): InvocationHandler
        fun getProfile(): InvocationHandler
    }

    interface Profile {
        fun clearOriginMatchedHeader(name: String, value: String)
        fun addOriginMatchedHeader(name: String, value: String, origins: Set<String>)
    }

    interface Message {
        fun getMessagePayload(): InvocationHandler
    }

    interface Payload {
        fun getType(): Int
        fun getAsString(): String
    }

    interface Reply {
        fun postMessage(message: String)
        fun executeJavaScript(script: String, callback: InvocationHandler)
    }

    interface Handle {
        fun remove()
    }

    private inline fun <reified T> InvocationHandler.asBoundary() = Proxy.newProxyInstance(javaClass.classLoader, arrayOf(T::class.java), this) as T

    private fun provider(view: WebView): Provider {
        val glue = Class.forName("org.chromium.support_lib_glue.SupportLibReflectionUtil", false, WebView.getWebViewClassLoader())
        val factory = (glue.getDeclaredMethod("createWebViewProviderFactory").invoke(null) as InvocationHandler).asBoundary<Factory>()
        assertTrue("JS_INJECTION_IN_FRAME_AND_WORLD" in factory.getSupportedFeatures())
        return factory.createWebView(view).asBoundary()
    }

    @Test
    fun aPageTalksThroughTheSupportLibrary() {
        browser { script -> if (script == "1 + 1") "2" else "null" }
        val view = WebView(null)
        val provider = provider(view)
        val posted = CompletableDeferred<List<Any?>>()
        provider.getJavaScriptWorld("w")
        provider.addWebMessageListener("bridge", arrayOf("https://example.com"), { _, _, _ -> null })
        provider.addWebMessageListener(
            "bridge",
            arrayOf("*"),
            { _, method, args ->
                assertEquals("onPostMessage", method.name)
                val payload = (args[1] as InvocationHandler).asBoundary<Message>().getMessagePayload().asBoundary<Payload>()
                assertEquals(0, payload.getType())
                val reply = (args[4] as InvocationHandler).asBoundary<Reply>()
                reply.postMessage("it's \"here\"")
                reply.executeJavaScript("1 + 1") { _, called, result ->
                    posted.complete(listOf(args[0], payload.getAsString(), args[2].toString(), args[3], called.name, result[0]))
                    null
                }
                null
            },
            "w",
        )
        view.loadUrl("https://example.com/")
        events += event(
            "message", "name" to JsonPrimitive("bridge"), "world" to JsonPrimitive("w"), "message" to JsonPrimitive("hi"),
            "origin" to JsonPrimitive("https://example.com"), "mainFrame" to JsonPrimitive(true), "frame" to JsonPrimitive("doc-1"),
        )
        assertEquals(
            listOf(view, "hi", "https://example.com", true, "onSuccess", "2"),
            runBlocking { withTimeout(5_000) { posted.await() } },
        )
        val (receive, evaluate) = sentArgs("wvEvaluate")
        assertContains(receive.getValue("script").jsonPrimitive.content, """"it's \"here\"""")
        assertEquals("doc-1", evaluate.getValue("frame").jsonPrimitive.content)
        assertEquals("w", evaluate.getValue("world").jsonPrimitive.content)
        view.destroy()
    }

    @Test
    fun scriptsAndHeadersGoWithTheNextLoad() {
        browser()
        val view = WebView(null)
        val provider = provider(view)
        val profile = provider.getProfile().asBoundary<Profile>()
        provider.addDocumentStartJavaScript("start()", arrayOf("*"))
        provider.addJavaScriptOnEvent("end()", arrayOf("https://example.com:443", "https://*.example.org:81"), 1, "w")
        provider.addJavaScriptOnEvent("gone()", arrayOf("*"), 0, "").asBoundary<Handle>().remove()
        assertFailsWith<IllegalArgumentException> { provider.addDocumentStartJavaScript("x", arrayOf("example.com")) }
        profile.addOriginMatchedHeader("X-Requested-With", "", setOf("*"))
        profile.addOriginMatchedHeader("X-A", "1", setOf("https://example.com"))
        profile.clearOriginMatchedHeader("x-a", "1")
        profile.addOriginMatchedHeader("X-A", "1", setOf("https://example.net"))
        view.loadUrl("https://example.com/")
        profile.clearOriginMatchedHeader("X-A", "1")
        profile.clearOriginMatchedHeader("X-Requested-With", "")

        val settings = sentArgs("wvLoad").single().getValue("settings").jsonObject
        val scripts = settings.getValue("scripts").jsonArray.map { it.jsonObject }
        assertEquals(listOf("start()", "end()"), scripts.map { it.getValue("source").jsonPrimitive.content })
        assertEquals(listOf("false", "true"), scripts.map { it.getValue("atEnd").jsonPrimitive.content })
        val origins = Regex(scripts[1].getValue("origins").jsonPrimitive.content)
        assertTrue(origins.matches("https://example.com") && origins.matches("https://a.b.example.org:81"))
        for (other in listOf("https://example.com:444", "http://example.com", "https://exampleXcom", "https://example.org:81", "null")) assertFalse(origins.matches(other), other)
        val header = settings.getValue("headers").jsonArray.single().jsonObject
        assertEquals("^(?:https://example\\.net)$", header.getValue("origins").jsonPrimitive.content)
        view.destroy()
    }

    companion object {
        private val CLOSED = JsonObject(emptyMap())
        private val ids = AtomicInteger()
    }
}
