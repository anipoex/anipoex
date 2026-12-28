plugins {
  id("com.android.application")
  id("org.jetbrains.kotlin.plugin.compose")
}

kotlin { jvmToolchain(17) }

android {
  namespace = "com.anipoex.next"
  compileSdk { version = release(37) { minorApiLevel = 1 } }

  defaultConfig {
    applicationId = "com.anipoex.next"
    minSdk = 24
    targetSdk = 36
    versionCode = 1
    versionName = "0.1.0"
  }

  buildTypes.getByName("release") {
    isMinifyEnabled = true
    isShrinkResources = true
    proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
    // Until the app replaces the Expo one, only to try it on a device.
    signingConfig = signingConfigs.getByName("debug")
  }

  buildFeatures.compose = true
}

dependencies {
  implementation(project(":packages:compose-ui"))
  implementation(project(":packages:extension-runtime:android-native"))
  implementation("androidx.activity:activity-compose:1.13.0")
  implementation("androidx.browser:browser:1.10.0")
}
