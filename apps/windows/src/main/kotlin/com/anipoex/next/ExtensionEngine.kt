package com.anipoex.next

import com.anipoex.shared.extensions.ProcessEngine
import java.io.File

/** The runtime Gradle puts with the app: a Java and the engine's jars. */
fun extensionEngine(): ProcessEngine {
  val runtime = File(System.getProperty("compose.application.resources.dir").orEmpty(), "runtime")
  val data = File(appData, "extensions")
  val command =
    listOf(
      File(runtime, if (onWindows) "jre/bin/java.exe" else "jre/bin/java").path,
      "-Xmx512m",
      "-XX:+ExitOnOutOfMemoryError",
      "-Xbootclasspath/a:${File(runtime, "boot/jul-shim.JAR")}",
      "-cp",
      File(runtime, "lib/*").path,
      "anipoex.server.MainKt",
      data.path,
    )
  // shortcut: no browser, JavaScript, drawing or PDF here yet; the sources that
  // need one say so. Add them with the reader's feature.
  return ProcessEngine(command, data.toPath().resolve("server.log")) { method, _ ->
    error("This source needs something the Windows app can't do yet ($method)")
  }
}
