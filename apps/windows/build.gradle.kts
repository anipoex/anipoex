plugins {
  id("org.jetbrains.kotlin.jvm")
  id("org.jetbrains.compose")
  id("org.jetbrains.kotlin.plugin.compose")
}

kotlin { jvmToolchain(17) }

dependencies {
  implementation(project(":packages:compose-ui"))
  implementation(compose.desktop.currentOs)
  implementation("org.jetbrains.kotlinx:kotlinx-coroutines-swing:1.11.0")
  implementation("net.java.dev.jna:jna-platform:5.19.1")
  testImplementation(kotlin("test"))
}

tasks.test { useJUnitPlatform() }

// Built by `moon run extension-runtime:desktop`.
val extensionRuntime by tasks.registering(Sync::class) {
  val built = rootProject.layout.projectDirectory.dir("packages/extension-runtime/jvm/build")
  from(built.dir("install/extension-runtime")) {
    include("boot/**", "lib/**")
    // jpackage puts every `.jar` on the app's own classpath, and these need a newer Java.
    rename { it.replace(Regex("\\.jar$"), ".JAR") }
  }
  from(built.dir("jre")) {
    into("jre")
    // They come read-only, and packaging again couldn't replace them.
    filesMatching("legal/**") { permissions { unix("644") } }
  }
  into(layout.buildDirectory.dir("app-resources/common/runtime"))
}

compose.desktop.application {
  mainClass = "com.anipoex.next.MainKt"
  nativeDistributions {
    packageVersion = "0.1.0"
    appResourcesRootDir = layout.dir(extensionRuntime.map { it.destinationDir.parentFile.parentFile })
    // From `suggestRuntimeModules`: the trimmed Java leaves them out.
    modules("java.instrument", "java.sql", "jdk.httpserver", "jdk.unsupported")
  }
}

// Hot Reload doesn't pass the resources on, as Compose's own `run` does.
tasks.withType<JavaExec>().named { it.startsWith("hot") }.configureEach {
  dependsOn(extensionRuntime)
  systemProperty("compose.application.resources.dir", layout.buildDirectory.dir("app-resources/common").get().asFile.path)
}
