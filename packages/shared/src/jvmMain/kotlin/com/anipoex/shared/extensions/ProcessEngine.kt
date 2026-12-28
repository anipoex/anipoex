package com.anipoex.shared.extensions

import java.io.IOException
import java.nio.file.Files
import java.nio.file.Path
import kotlin.concurrent.thread
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull

/**
 * The engine in a Java process of its own, a line of JSON each way. It leaves
 * when its input closes, so it never outlives the app.
 *
 * [host] answers what Java can't do, with JSON; what it throws is the error.
 */
class ProcessEngine(
  private val command: List<String>,
  private val log: Path,
  private val host: (method: String, args: String) -> String,
) : Engine {
  private class Running(process: Process) {
    val input = process.outputStream.bufferedWriter()
    val output = process.inputStream.bufferedReader()
    val waiting = mutableMapOf<Long, (String) -> Unit>()
  }

  private var running: Running? = null
  private var last = 0L

  override fun call(method: String, args: String, reply: (String) -> Unit) {
    val failure = synchronized(this) {
      try {
        val engine = running ?: launch().also { running = it }
        engine.waiting[++last] = reply
        engine.send("""{"id":$last,"method":${JsonPrimitive(method)},"args":$args}""")
        null
      } catch (error: IOException) {
        error
      }
    }
    if (failure != null) reply(failed("Couldn't start the extension engine: ${failure.message}"))
  }

  private fun launch(): Running {
    Files.createDirectories(log.parent)
    // Emptied once per run of the app: a crash's trace survives the restart.
    if (last == 0L) Files.deleteIfExists(log)
    val process = ProcessBuilder(command).redirectError(ProcessBuilder.Redirect.appendTo(log.toFile())).start()
    return Running(process).also { thread(isDaemon = true, name = "extension-engine") { read(it) } }
  }

  private fun read(engine: Running) {
    try {
      engine.output.forEachLine { answer(engine, it) }
    } catch (_: IOException) {
      // Its output broke off: the same as an end.
    }
    val left = synchronized(this) {
      if (running === engine) running = null
      engine.waiting.values.toList()
    }
    left.forEach { it(failed("The extension engine stopped")) }
  }

  private fun answer(engine: Running, line: String) {
    // Java can print there itself, such as a fatal error's banner.
    val message =
      try {
        Json.parseToJsonElement(line) as? JsonObject
      } catch (_: SerializationException) {
        null
      } ?: return
    val id = (message["id"] as? JsonPrimitive)?.longOrNull ?: return
    val asked = message["host"]?.jsonPrimitive?.contentOrNull
    if (asked == null) {
      synchronized(this) { engine.waiting.remove(id) }?.invoke(line)
      return
    }
    // Off this thread, which has other replies to read.
    thread(isDaemon = true, name = "extension-host") {
      val answer: Pair<String, JsonElement> =
        try {
          "result" to Json.parseToJsonElement(host(asked, message["args"].toString()))
        } catch (error: Exception) {
          "error" to JsonPrimitive(error.message ?: error.toString())
        }
      synchronized(this) { engine.send(JsonObject(mapOf("hostReply" to JsonPrimitive(id), answer)).toString()) }
    }
  }

  /** A dead engine fails the write; the end of its output answers the calls. */
  private fun Running.send(line: String) {
    try {
      input.write(line + "\n")
      input.flush()
    } catch (_: IOException) {}
  }

  private fun failed(message: String) = JsonObject(mapOf("error" to JsonPrimitive(message))).toString()
}
