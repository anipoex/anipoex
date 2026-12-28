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

compose.desktop.application.mainClass = "com.anipoex.next.MainKt"
