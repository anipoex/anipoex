plugins {
  id("org.jetbrains.kotlin.jvm")
  id("org.jetbrains.compose")
  id("org.jetbrains.kotlin.plugin.compose")
}

kotlin { jvmToolchain(17) }

dependencies {
  implementation(project(":packages:compose-ui"))
  implementation(compose.desktop.currentOs)
}

compose.desktop.application.mainClass = "com.anipoex.next.MainKt"
