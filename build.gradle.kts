buildscript {
  dependencies {
    // Newer than the Kotlin that AGP brings.
    classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:2.4.21")
  }
}

plugins {
  id("com.android.application") version "9.5.0" apply false
  id("com.android.library") version "9.5.0" apply false
  id("com.android.kotlin.multiplatform.library") version "9.5.0" apply false
  id("com.apollographql.apollo") version "5.2.0" apply false
  id("org.jetbrains.compose") version "1.13.0" apply false
  id("org.jetbrains.kotlin.plugin.compose") version "2.4.21" apply false
  id("org.jetbrains.kotlin.plugin.serialization") version "2.4.21" apply false
}
