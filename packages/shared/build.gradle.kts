plugins {
  id("org.jetbrains.kotlin.multiplatform")
  id("com.android.kotlin.multiplatform.library")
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
    it.binaries.framework {
      baseName = "Shared"
      isStatic = true
    }
  }

  sourceSets.commonTest.dependencies { implementation(kotlin("test")) }
}
