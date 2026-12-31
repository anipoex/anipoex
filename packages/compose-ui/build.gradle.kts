plugins {
  id("org.jetbrains.kotlin.multiplatform")
  id("com.android.kotlin.multiplatform.library")
  id("org.jetbrains.compose")
  id("org.jetbrains.kotlin.plugin.compose")
}

kotlin {
  jvmToolchain(17)

  android {
    namespace = "com.anipoex.ui"
    compileSdk { version = release(37) { minorApiLevel = 1 } }
    minSdk = 24
    androidResources.enable = true
  }
  jvm()

  sourceSets.commonMain.dependencies {
    api(project(":packages:shared"))
    implementation("org.jetbrains.compose.foundation:foundation:1.13.0")
    implementation("org.jetbrains.compose.material3:material3:1.13.0")
    implementation("org.jetbrains.compose.components:components-resources:1.13.0")
    implementation("androidx.navigationevent:navigationevent-compose:1.1.1")
    implementation("io.coil-kt.coil3:coil-compose:3.7.0")
    implementation("io.coil-kt.coil3:coil-network-okhttp:3.7.0")
  }
  sourceSets.androidMain.dependencies { implementation("androidx.activity:activity-compose:1.13.0") }
  // Java's own folder picker isn't the system's.
  sourceSets.jvmMain.dependencies { implementation("io.github.vinceglb:filekit-dialogs:0.17.1") }
  sourceSets.jvmTest.dependencies {
    implementation(kotlin("test"))
    implementation("org.jetbrains.compose.ui:ui-test:1.13.0")
    implementation(compose.desktop.currentOs)
  }
}

compose.resources { packageOfResClass = "com.anipoex.ui.resources" }
