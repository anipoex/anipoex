package com.anipoex.shared.sync

import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.suspendCancellableCoroutine
import okhttp3.Call
import okhttp3.Callback
import okhttp3.Headers.Companion.toHeaders
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okio.IOException

internal actual fun http(): Http {
  val client = OkHttpClient()
  return Http { method, url, headers, body ->
    val request = Request.Builder().url(url).headers(headers.toHeaders()).method(method, body?.toRequestBody()).build()
    suspendCancellableCoroutine { waiting ->
      val call = client.newCall(request)
      waiting.invokeOnCancellation { call.cancel() }
      call.enqueue(
        object : Callback {
          override fun onFailure(call: Call, e: IOException) = waiting.resumeWithException(e)

          override fun onResponse(call: Call, response: Response) =
            try {
              waiting.resume(response.use(::read))
            } catch (e: IOException) {
              waiting.resumeWithException(e)
            }
        }
      )
    }
  }
}

private fun read(response: Response) =
  HttpAnswer(
    response.code,
    response.headers.associate { (name, value) -> name.lowercase() to value },
    response.body.string(),
  )
