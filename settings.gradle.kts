pluginManagement {
  repositories {
    google()
    mavenCentral()
    gradlePluginPortal()
  }
}

plugins {
  // Downloads the JetBrains Runtime that Compose Hot Reload runs on.
  id("org.gradle.toolchains.foojay-resolver-convention") version "1.0.0"
}

dependencyResolutionManagement {
  repositories {
    google()
    mavenCentral()
  }
}

rootProject.name = "anipoex"
include(":apps:android", ":apps:windows", ":packages:compose-ui", ":packages:shared")
