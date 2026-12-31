package anipoex.android

import android.app.Application
import com.anipoex.shared.extensions.Engine
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** [ExtensionEngine] behind the JSON calls the other systems' engines answer. */
class AndroidEngine(app: Application) : Engine {
  private val engine by lazy { ExtensionEngine(app) }
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

  override fun call(method: String, args: String, reply: (String) -> Unit) {
    scope.launch {
      val answer =
        try {
          "result" to run(method, Json.parseToJsonElement(args).jsonObject).toJson()
        } catch (error: Throwable) {
          // Errors too: an extension the host can't link throws one.
          "error" to JsonPrimitive(error.message ?: error.toString())
        }
      reply(JsonObject(mapOf(answer)).toString())
    }
  }

  private suspend fun run(method: String, args: JsonObject): Any? {
    fun optional(name: String) = args[name]?.jsonPrimitive?.contentOrNull
    fun text(name: String) = requireNotNull(optional(name)) { "$method needs $name" }
    fun number(name: String) = args.getValue(name).jsonPrimitive.int
    return when (method) {
      "install" -> engine.install(text("apkUrl"), text("signingKey"))
      "installed" -> engine.installed()
      "uninstall" -> engine.uninstall(text("pkg"))
      "popular" -> engine.popular(text("sourceId"), number("page"))
      "search" -> engine.search(text("sourceId"), text("query"), number("page"))
      "mangaWebUrl" -> engine.mangaWebUrl(text("sourceId"), text("mangaUrl"))
      "getDns" -> engine.network.dns
      "setDns" -> engine.network.dns = text("dns")
      "challengedHosts" -> engine.challengedHosts
      "chapters" ->
        engine.chapters(text("sourceId"), text("mangaUrl"), text("title"), optional("memo"))
      "pages" -> engine.pages(text("sourceId"), text("chapterUrl"), optional("memo"))
      "image" -> engine.image(text("sourceId"), text("url"), text("imageUrl"), number("index"))
      "stagePage" ->
        engine.stagePage(
          text("sourceId"), text("url"), text("imageUrl"), number("index"), text("stage"), text("name"),
        )
      "pack" -> engine.pack(text("stage"), text("comicInfo"))
      "dropStage" -> engine.dropStage(text("stage"))
      "unpack" -> engine.unpack(text("uri"), text("key"))
      "unpacked" -> engine.unpacked(text("key"))
      else -> error("Unknown method $method")
    }
  }
}

private fun Any?.toJson(): JsonElement =
  when (this) {
    null, Unit -> JsonNull
    is Map<*, *> -> JsonObject(entries.associate { (key, value) -> key.toString() to value.toJson() })
    is List<*> -> JsonArray(map { it.toJson() })
    is Number -> JsonPrimitive(this)
    is Boolean -> JsonPrimitive(this)
    else -> JsonPrimitive(toString())
  }
