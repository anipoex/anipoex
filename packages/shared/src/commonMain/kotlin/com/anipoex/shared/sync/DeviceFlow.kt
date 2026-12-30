package com.anipoex.shared.sync

import kotlinx.coroutines.delay
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okio.IOException

private const val LOGIN = "https://github.com/login"
private const val GRANT = "urn:ietf:params:oauth:grant-type:device_code"

/** What the user types at [address]. */
internal class DeviceCode(
  val userCode: String,
  val address: String,
  val deviceCode: String,
  /** Seconds between polls. */
  val interval: Int,
  val expiresAt: Long,
)

@Serializable
private class Reply(
  @SerialName("device_code") val deviceCode: String? = null,
  @SerialName("user_code") val userCode: String? = null,
  @SerialName("verification_uri") val address: String? = null,
  val interval: Int = 5,
  @SerialName("expires_in") val expiresIn: Int = 900,
  @SerialName("access_token") val token: String? = null,
  val error: String? = null,
  @SerialName("error_description") val description: String? = null,
)

/**
 * Signs in with a code typed on GitHub, which needs no secret in the app.
 *
 * @see https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#device-flow
 */
internal class DeviceFlow(private val http: Http, private val clientId: String, private val clock: () -> Long) {
  suspend fun code(): DeviceCode {
    val reply = post("device/code", "scope" to "gist")
    if (reply.deviceCode == null || reply.userCode == null) throw refused(reply, "GitHub gave no code")
    val until = clock() + reply.expiresIn * 1000L
    return DeviceCode(reply.userCode, reply.address ?: "$LOGIN/device", reply.deviceCode, reply.interval, until)
  }

  /** Waits until the user accepts it on GitHub. */
  suspend fun token(code: DeviceCode): String {
    var interval = code.interval
    while (clock() < code.expiresAt) {
      delay(interval * 1000L)
      val reply =
        try {
          post("oauth/access_token", "device_code" to code.deviceCode, "grant_type" to GRANT)
        } catch (problem: SyncProblem) {
          // A missed poll, not a refusal.
          if (problem.kind == SyncProblem.Kind.Offline) continue else throw problem
        }
      reply.token?.let { return it }
      when (reply.error) {
        "authorization_pending" -> {}
        "slow_down" -> interval += 5
        "access_denied" -> throw SyncProblem(SyncProblem.Kind.Other, "Access was denied on GitHub")
        else -> throw refused(reply, "GitHub refused the code")
      }
    }
    throw SyncProblem(SyncProblem.Kind.Other, "The code expired")
  }

  private fun refused(reply: Reply, otherwise: String) =
    SyncProblem(SyncProblem.Kind.Other, reply.description ?: reply.error ?: otherwise)

  private suspend fun post(path: String, vararg fields: Pair<String, String>): Reply {
    val body = buildJsonObject {
      put("client_id", clientId)
      fields.forEach { (name, value) -> put(name, value) }
    }
    val headers = mapOf("Accept" to "application/json", "Content-Type" to "application/json")
    return try {
      http.send("POST", "$LOGIN/$path", headers, body.toString()).read()
    } catch (_: IOException) {
      throw SyncProblem(SyncProblem.Kind.Offline, "No connection to GitHub")
    }
  }
}
