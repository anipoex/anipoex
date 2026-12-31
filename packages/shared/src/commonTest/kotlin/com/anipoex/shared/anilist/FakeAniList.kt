package com.anipoex.shared.anilist

import com.apollographql.apollo.api.http.HttpRequest
import com.apollographql.apollo.api.http.HttpResponse
import com.apollographql.apollo.exception.ApolloNetworkException
import com.apollographql.apollo.network.http.HttpEngine
import com.apollographql.cache.normalized.api.CacheHeaders
import com.apollographql.cache.normalized.api.DefaultRecordMerger
import com.apollographql.cache.normalized.api.NormalizedCacheFactory
import com.apollographql.cache.normalized.api.Record
import com.apollographql.cache.normalized.memory.MemoryCacheFactory
import kotlin.concurrent.Volatile
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.jsonObject
import okio.Buffer

internal class FakeAniList(var answer: suspend (operation: String) -> HttpResponse) : HttpEngine {
  /** Answers first, by what was asked too, when it gives anything. */
  var instead: suspend (operation: String, variables: Map<String, JsonElement>) -> HttpResponse? = { _, _ -> null }

  /** Requests come from several threads at once. */
  private val writing = Mutex()

  @Volatile
  var tokens = emptyList<String?>()
    private set

  @Volatile
  var asked = emptyList<String>()
    private set

  /** What the last request of each operation carried. */
  @Volatile
  var variables = emptyMap<String, Map<String, JsonElement>>()
    private set

  override suspend fun execute(request: HttpRequest): HttpResponse {
    val body = Buffer().also { request.body!!.writeTo(it) }.readUtf8()
    val operation = body.substringAfter("\"operationName\":\"").substringBefore('"')
    val carried = Json.parseToJsonElement(body).jsonObject["variables"]?.jsonObject.orEmpty()
    writing.withLock {
      tokens = tokens + request.headers.find { it.name == "Authorization" }?.value
      asked = asked + operation
      variables = variables + (operation to carried)
    }
    return instead(operation, carried) ?: answer(operation)
  }
}

/** One device's cache: every run of the app opens the same one. */
internal class Device : NormalizedCacheFactory() {
  private val cache = MemoryCacheFactory().create()

  override fun create() = cache

  /** As if [field] had never been asked for. */
  suspend fun forgets(field: String) {
    fun Map<*, *>.without(): Map<String, Any?> =
      entries.filter { it.key != field }.associate { (key, value) -> "$key" to ((value as? Map<*, *>)?.without() ?: value) }
    val records = cache.dump().values.flatMap { it.values }.distinctBy { it.key }
    cache.clearAll()
    cache.merge(records.map { Record(it.key, it.fields.without()) }, CacheHeaders.NONE, DefaultRecordMerger)
  }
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
