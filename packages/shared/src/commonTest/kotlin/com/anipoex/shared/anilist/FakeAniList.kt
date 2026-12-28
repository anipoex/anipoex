package com.anipoex.shared.anilist

import com.apollographql.apollo.api.http.HttpRequest
import com.apollographql.apollo.api.http.HttpResponse
import com.apollographql.apollo.exception.ApolloNetworkException
import com.apollographql.apollo.network.http.HttpEngine
import com.apollographql.cache.normalized.api.NormalizedCacheFactory
import com.apollographql.cache.normalized.memory.MemoryCacheFactory
import okio.Buffer

internal class FakeAniList(var answer: suspend (operation: String) -> HttpResponse) : HttpEngine {
  val tokens = mutableListOf<String?>()
  val asked = mutableListOf<String>()

  override suspend fun execute(request: HttpRequest): HttpResponse {
    tokens += request.headers.find { it.name == "Authorization" }?.value
    val body = Buffer().also { request.body!!.writeTo(it) }.readUtf8()
    val operation = body.substringAfter("\"operationName\":\"").substringBefore('"')
    asked += operation
    return answer(operation)
  }
}

/** One device's cache: every run of the app opens the same one. */
internal class Device : NormalizedCacheFactory() {
  private val cache = MemoryCacheFactory().create()

  override fun create() = cache
}

internal fun json(status: Int, body: String) =
  HttpResponse.Builder(status)
    .addHeader("Content-Type", "application/json")
    .body(Buffer().writeUtf8(body))
    .build()

internal fun viewer(id: Int = 7) =
  json(200, """{"data":{"Viewer":{"__typename":"User","id":$id,"name":"Reader","avatar":{"__typename":"UserAvatar","large":"a.png"}}}}""")

internal fun refused() = json(400, """{"data":null,"errors":[{"message":"Invalid token","status":400}]}""")

internal fun offline(): HttpResponse = throw ApolloNetworkException("offline")
