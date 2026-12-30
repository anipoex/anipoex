package com.anipoex.shared.sync

import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.cinterop.BetaInteropApi
import kotlinx.coroutines.suspendCancellableCoroutine
import okio.IOException
import platform.Foundation.NSHTTPURLResponse
import platform.Foundation.NSMutableURLRequest
import platform.Foundation.NSString
import platform.Foundation.NSURL
import platform.Foundation.NSURLSession
import platform.Foundation.NSURLSessionConfiguration
import platform.Foundation.NSUTF8StringEncoding
import platform.Foundation.create
import platform.Foundation.dataTaskWithRequest
import platform.Foundation.dataUsingEncoding
import platform.Foundation.setHTTPBody
import platform.Foundation.setHTTPMethod
import platform.Foundation.setValue

@OptIn(BetaInteropApi::class)
internal actual fun http(): Http {
  // Keeps nothing on disk, and never answers with what it had: a file just written would read old.
  val settings = NSURLSessionConfiguration.ephemeralSessionConfiguration.apply { URLCache = null }
  val session = NSURLSession.sessionWithConfiguration(settings)
  return Http { method, url, headers, body ->
    val request = NSMutableURLRequest(NSURL(string = url))
    request.setHTTPMethod(method)
    headers.forEach { (name, value) -> request.setValue(value, forHTTPHeaderField = name) }
    @Suppress("CAST_NEVER_SUCCEEDS") // A Kotlin String is an NSString here.
    body?.let { request.setHTTPBody((it as NSString).dataUsingEncoding(NSUTF8StringEncoding)) }
    suspendCancellableCoroutine { waiting ->
      val task =
        session.dataTaskWithRequest(request) { data, response, error ->
          val answer = response as? NSHTTPURLResponse
          if (answer == null || data == null || error != null) {
            waiting.resumeWithException(IOException(error?.localizedDescription ?: "No answer"))
          } else {
            val fields = answer.allHeaderFields.entries.associate { (name, value) -> "$name".lowercase() to "$value" }
            val text = NSString.create(data, NSUTF8StringEncoding)?.toString().orEmpty()
            waiting.resume(HttpAnswer(answer.statusCode.toInt(), fields, text))
          }
        }
      waiting.invokeOnCancellation { task.cancel() }
      task.resume()
    }
  }
}
