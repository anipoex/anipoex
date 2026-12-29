package com.anipoex.shared.extensions

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

internal fun installed(pkg: String, version: String = "1.6.1", key: String = "key", lang: String = "en") =
  """{"pkg":"$pkg","name":"Source $pkg","version":"$version","lib":1.6,"signingKey":"$key","icon":"data:,$pkg",
  "sources":[{"id":"1","name":"Source $pkg","lang":"$lang","homeUrl":"https://$pkg.example.org","headers":{}}]}"""

/** Keeps what it installs. [before] sees each call first, and can hold or fail it. */
internal class InstallingEngine(vararg installed: Pair<String, String>) : Engine {
  val installed = mutableMapOf(*installed)
  val asked = mutableListOf<String>()
  /** The package its files hold, when it isn't the one asked for. */
  var holds: String? = null
  var before: (method: String, pkg: String, answer: () -> Unit) -> String? = { _, _, answer ->
    answer()
    null
  }

  override fun call(method: String, args: String, reply: (String) -> Unit) {
    val sent = Json.parseToJsonElement(args).jsonObject
    val address = sent["apkUrl"]?.jsonPrimitive?.content
    val pkg = address?.substringAfterLast('/')?.substringBefore('@') ?: sent["pkg"]?.jsonPrimitive?.content.orEmpty()
    asked += "$method $pkg".trim()
    val problem =
      before(method, pkg) {
        val result =
          when (method) {
            "installed" -> installed.values.joinToString(prefix = "[", postfix = "]")
            "uninstall" -> "null".also { installed -= pkg }
            else -> {
              val version = address!!.substringAfter('@')
              val real = holds ?: pkg
              installed(real, version, sent.getValue("signingKey").jsonPrimitive.content).also { installed[real] = it }
            }
          }
        reply("""{"result":$result}""")
      }
    if (problem != null) reply("""{"error":"$problem"}""")
  }
}
