package com.anipoex.shared.extensions

import java.io.File
import java.io.FileDescriptor
import java.io.FileOutputStream
import java.io.PrintStream
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import kotlin.io.path.createTempDirectory
import kotlin.system.exitProcess
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

class ProcessEngineTest {
  private val java = File(System.getProperty("java.home"), "bin/java").path
  private val log = createTempDirectory("engine").resolve("made/for/it/server.log")
  private val engine = engine(java)

  private fun engine(java: String) =
    ProcessEngine(listOf(java, "-cp", System.getProperty("java.class.path"), FakeEngine::class.java.name), log) { method, args ->
      check(method == "echo") { "No $method here" }
      """{"heard":$args}"""
    }

  private fun ProcessEngine.ask(method: String, args: String = "{}") =
    CompletableFuture<String>().also { answer -> call(method, args) { answer.complete(it) } }

  private fun CompletableFuture<String>.json() = Json.parseToJsonElement(get(10, TimeUnit.SECONDS)).jsonObject

  private fun CompletableFuture<String>.text(name: String) = json().getValue(name).jsonPrimitive.content

  @Test
  fun answersReachTheirOwnCall() {
    val first = engine.ask("hold", """{"name":"first"}""")
    val second = engine.ask("release", """{"name":"second"}""")
    assertEquals("second", second.text("result"))
    assertEquals("first", first.text("result"))
  }

  @Test
  fun aDeadEngineFailsWhatWasWaiting() {
    val waiting = engine.ask("hold", """{"name":"first"}""")
    assertEquals("The extension engine stopped", engine.ask("crash").text("error"))
    assertEquals("The extension engine stopped", waiting.text("error"))
  }

  @Test
  fun theNextCallStartsItAgain() {
    val before = engine.ask("pid").text("result")
    engine.ask("crash").json()
    assertNotEquals(before, engine.ask("pid").text("result"))
  }

  @Test
  fun aHostRequestGetsItsReply() {
    val reply = engine.ask("host", """{"method":"echo"}""").json().getValue("result").jsonObject
    assertEquals("""{"hostReply":7,"result":{"heard":{"text":"é"}}}""", reply.toString())
  }

  @Test
  fun aHostThatCantSaysWhy() {
    val reply = engine.ask("host", """{"method":"solveChallenge"}""").json().getValue("result").jsonObject
    assertEquals("""{"hostReply":7,"error":"No solveChallenge here"}""", reply.toString())
  }

  @Test
  fun aLineThatIsntAReplyIsSkipped() {
    assertEquals("ok", engine.ask("noise").text("result"))
  }

  @Test
  fun aMissingJavaIsAnError() {
    val error = engine("/nonexistent/java").ask("pid").text("error")
    assertEquals("Couldn't start the extension engine", error.substringBefore(":"))
  }
}

/** Speaks the runtime's protocol, in a process of its own. */
object FakeEngine {
  @JvmStatic
  fun main(args: Array<String>) {
    var held: () -> Unit = {}
    var asking = ""
    val out = PrintStream(FileOutputStream(FileDescriptor.out), true, Charsets.UTF_8)
    System.`in`.bufferedReader().forEachLine { line ->
      val message = Json.parseToJsonElement(line).jsonObject
      if ("hostReply" in message) {
        out.println("""{"id":$asking,"result":$message}""")
        return@forEachLine
      }
      val id = message.getValue("id").toString()
      val sent = message.getValue("args").jsonObject
      fun reply(text: String?) = out.println(JsonObject(mapOf("id" to message.getValue("id"), "result" to JsonPrimitive(text))))
      fun name() = sent.getValue("name").jsonPrimitive.content
      when (message.getValue("method").jsonPrimitive.content) {
        "hold" -> name().let { held = { reply(it) } }
        "release" -> {
          reply(name())
          held()
        }
        "pid" -> reply(ProcessHandle.current().pid().toString())
        "crash" -> exitProcess(1)
        "noise" -> {
          out.println("not json")
          out.println("[1]")
          reply("ok")
        }
        "host" -> {
          asking = id
          out.println("""{"host":${sent["method"]},"id":7,"args":{"text":"é"}}""")
        }
      }
    }
  }
}
