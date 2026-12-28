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
    maven("https://jitpack.io") {
      content { includeGroup("com.github.zhanghai.quickjs-java") }
    }
  }
}

rootProject.name = "anipoex"
include(
  ":apps:android",
  ":apps:windows",
  ":packages:compose-ui",
  ":packages:extension-runtime:android-native",
  ":packages:shared",
)
