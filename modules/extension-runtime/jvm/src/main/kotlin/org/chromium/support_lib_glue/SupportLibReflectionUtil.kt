package org.chromium.support_lib_glue

import android.net.Uri
import android.webkit.WebView
import kotlinx.serialization.json.JsonPrimitive
import java.lang.reflect.InvocationHandler
import java.lang.reflect.Proxy
import java.util.concurrent.CopyOnWriteArrayList

/**
 * Chromium's entry for androidx.webkit, which the extensions' WebView helper
 * uses too: handlers that answer its boundary interfaces' methods by name.
 *
 * https://source.chromium.org/chromium/chromium/src/+/main:android_webview/support_library/
 */
object SupportLibReflectionUtil {
    // Without USER_AGENT_METADATA and MUTE_AUDIO: the app's browsers send a
    // user agent's hints and mute their pages by themselves.
    private val features = arrayOf(
        "WEB_MESSAGE_LISTENER",
        // Only text gets through, but the helper opens no bridge without this.
        "WEB_MESSAGE_ARRAY_BUFFER",
        "DOCUMENT_START_SCRIPT:1",
        "JS_INJECTION_IN_FRAME_AND_WORLD",
        "MULTI_PROFILE",
        "CUSTOM_REQUEST_HEADERS",
    )

    internal val headers = CopyOnWriteArrayList<Header>()

    @JvmStatic
    fun createWebViewProviderFactory(): InvocationHandler = answering { method, args ->
        when (method) {
            "getSupportedFeatures" -> features.clone()
            "createWebView" -> provider(args[0] as WebView)
            else -> unsupported(method)
        }
    }

    private fun provider(view: WebView) = answering { method, args ->
        when (method) {
            "addWebMessageListener" -> {
                val callback = boundary<WebMessageListener>(args[2])
                view.listeners += Listener(args[0] as String, args.getOrNull(3) as String? ?: "", originPattern(args[1] as Array<*>), callback)
            }
            "addDocumentStartJavaScript" -> inject(view, Script(args[0] as String, 0, "", originPattern(args[1] as Array<*>)))
            "addJavaScriptOnEvent" -> inject(view, Script(args[0] as String, args[2] as Int, args[3] as String, originPattern(args[1] as Array<*>)))
            // A world's id, which nothing takes: the other calls name it, and the
            // browser makes it when something first runs there.
            "getJavaScriptWorld" -> 1
            "getProfile" -> profile
            else -> unsupported(method)
        }
    }

    private fun inject(view: WebView, script: Script): InvocationHandler {
        view.scripts += script
        return answering { method, _ -> if (method == "remove") view.scripts -= script else unsupported(method) }
    }

    // The app's one profile, so its headers reach every WebView.
    private val profile = answering { method, args ->
        when (method) {
            "addOriginMatchedHeader" -> headers += Header(args[0] as String, args[1] as String, originPattern((args[2] as Set<*>).toTypedArray()))
            "clearOriginMatchedHeader" -> headers.removeIf { it.name.equals(args[0] as String, ignoreCase = true) && it.value == args[1] }
            else -> unsupported(method)
        }
    }

    /** Hands [listener] what the document [frame] of [view] posted. */
    internal fun deliver(view: WebView, listener: Listener, text: String, origin: String, mainFrame: Boolean, frame: String) {
        val payload = answering { method, _ ->
            when (method) {
                "getType" -> 0 // A string, not an ArrayBuffer
                "getAsString" -> text
                else -> unsupported(method)
            }
        }
        val message = answering { method, _ -> if (method == "getMessagePayload") payload else unsupported(method) }
        val reply = answering { method, args ->
            when (method) {
                "postMessage" -> view.evaluateIn(frame, listener.world, received(listener.name, args[0] as String)) {}
                "executeJavaScript" -> {
                    val callback = args[1]?.let { boundary<ScriptCallback>(it) }
                    view.evaluateIn(frame, listener.world, args[0] as String) { callback?.onSuccess(it) }
                }
                else -> unsupported(method)
            }
        }
        listener.callback.onPostMessage(view, message, Uri.parse(origin), mainFrame, reply)
    }

    private fun received(name: String, text: String) = """
        ((target) => {
          const event = new MessageEvent("message", { data: ${JsonPrimitive(text)} });
          target.dispatchEvent(event);
          target.onmessage?.(event);
        })(globalThis[${JsonPrimitive(name)}])
    """.trimIndent()

    private fun answering(answer: (method: String, args: Array<out Any?>) -> Any?) = InvocationHandler { _, method, args ->
        answer(method.name, args ?: emptyArray()).takeUnless { method.returnType == Void.TYPE }
    }

    private fun unsupported(method: String): Nothing = throw UnsupportedOperationException("WebView support library: $method")

    private inline fun <reified T> boundary(handler: Any?): T =
        Proxy.newProxyInstance(javaClass.classLoader, arrayOf(T::class.java), handler as InvocationHandler) as T

    /** WebView's origin rules as a JavaScript pattern for `self.origin`. */
    private fun originPattern(rules: Array<*>): String = rules.joinToString("|", "^(?:", ")$") { rule ->
        if (rule == "*") return@joinToString ".*"
        val (scheme, wildcard, host, port) = requireNotNull(ORIGIN_RULE.matchEntire(rule as String)) { "allowedOriginRules $rule is invalid" }.destructured
        val subdomains = if (wildcard.isEmpty()) "" else """[^/]+\."""
        // An origin leaves its scheme's own port out.
        val explicit = port.takeUnless { it == mapOf("https" to ":443", "http" to ":80")[scheme] }.orEmpty()
        """$scheme://$subdomains${host.lowercase().replace(".", """\.""")}$explicit"""
    }

    private val ORIGIN_RULE = Regex("""([a-z][a-z0-9+.-]*)://(\*\.)?([A-Za-z0-9_.-]+)(:\d+)?""")
}

/** Runs [source] as a document starts, or once it's parsed ([event] 1), in [world] ("" is the page's). */
internal class Script(val source: String, val event: Int, val world: String, val origins: String)

/** A page's `window.[name]`, whose `postMessage` reaches [callback]. */
internal class Listener(val name: String, val world: String, val origins: String, val callback: WebMessageListener)

internal class Header(val name: String, val value: String, val origins: String)

// The two boundary interfaces an extension's handlers answer to.
internal interface WebMessageListener {
    fun onPostMessage(view: WebView, message: InvocationHandler, sourceOrigin: Uri, isMainFrame: Boolean, replyProxy: InvocationHandler)
}

internal interface ScriptCallback {
    fun onSuccess(result: String)
}
