plugins {
  id("org.jetbrains.kotlin.multiplatform")
  id("com.android.kotlin.multiplatform.library")
  id("com.apollographql.apollo")
  id("org.jetbrains.kotlin.plugin.serialization")
}

val generateEnv by tasks.registering {
  val file = rootProject.layout.projectDirectory.file(".env.local")
  val text = providers.fileContents(file).asText.orElse("")
  val output = layout.buildDirectory.dir("generated/env")
  val keys =
    listOf(
      "ANILIST_GRAPHQL_URL",
      "ANILIST_AUTHORIZE_URL",
      "ANILIST_CLIENT_ID_NATIVE",
      "ANILIST_CLIENT_ID_WEB",
      "GITHUB_CLIENT_ID",
    )
  inputs.property("text", text)
  outputs.dir(output)
  doLast {
    val env =
      text.get().lines().associate { line ->
        line.substringBefore("=") to line.substringAfter("=", "").substringBefore(" #").trim()
      }
    val missing = keys.filter { env[it].isNullOrBlank() }
    if (missing.isNotEmpty()) throw GradleException("Missing in .env.local: ${missing.joinToString()}")
    val constants = keys.joinToString("\n") { "  const val $it = \"${env[it]}\"" }
    output.get().file("Env.kt").asFile.writeText("package com.anipoex.shared\n\nobject Env {\n$constants\n}\n")
  }
}

apollo {
  service("anilist") {
    packageName = "com.anipoex.shared.anilist.graphql"
    srcDir("src/commonMain/graphql")
    schemaFiles.from(rootProject.file("apps/expo/schema.graphql"), "src/commonMain/graphql/extra.graphqls")
    generateAsInternal = true
    plugin("com.apollographql.cache:normalized-cache-apollo-compiler-plugin:1.0.9")
    pluginArgument("com.apollographql.cache.packageName", packageName.get())
  }
}

kotlin {
  jvmToolchain(17)

  android {
    namespace = "com.anipoex.shared"
    compileSdk { version = release(37) { minorApiLevel = 1 } }
    minSdk = 24
  }
  jvm()
  listOf(iosArm64(), iosSimulatorArm64(), macosArm64()).forEach {
    it.binaries.all { linkerOpts("-lsqlite3") }
    it.binaries.framework {
      baseName = "Shared"
      isStatic = true
    }
  }

  sourceSets {
    commonMain {
      kotlin.srcDir(generateEnv)
      dependencies {
        implementation("com.apollographql.apollo:apollo-runtime:5.2.0")
        implementation("com.apollographql.cache:normalized-cache-sqlite:1.0.9")
        api("org.jetbrains.kotlinx:kotlinx-coroutines-core:1.11.0")
        implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.10.0")
        implementation("org.jetbrains.kotlinx:kotlinx-serialization-protobuf:1.10.0")
      }
    }
    // Both run on Java, and have the OkHttp that comes with Apollo.
    androidMain { kotlin.srcDir("src/javaMain/kotlin") }
    jvmMain { kotlin.srcDir("src/javaMain/kotlin") }
    commonTest.dependencies {
      implementation(kotlin("test"))
      implementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.11.0")
    }
  }
}
