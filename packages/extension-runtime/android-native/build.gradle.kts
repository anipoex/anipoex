plugins { id("com.android.library") }

kotlin { jvmToolchain(17) }

android {
  namespace = "anipoex.android"
  compileSdk { version = release(37) { minorApiLevel = 1 } }
  defaultConfig {
    minSdk = 24
    consumerProguardFiles("../android/proguard-rules.pro")
  }
  sourceSets.getByName("main").kotlin.directories.add("../android/src/main/java")
}

// The Expo module's, minus Glide: extensions run against the same host in both apps.
dependencies {
  api(project(":packages:shared"))
  implementation(platform("com.squareup.okhttp3:okhttp-bom:5.5.1"))
  implementation("com.squareup.okhttp3:okhttp")
  implementation("com.squareup.okhttp3:okhttp-brotli")
  implementation("com.squareup.okhttp3:okhttp-zstd")
  implementation("com.squareup.okhttp3:okhttp-dnsoverhttps")
  implementation("org.jsoup:jsoup:1.24.1")
  implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.10.0")
  implementation("org.jetbrains.kotlinx:kotlinx-serialization-json-okio:1.10.0")
  implementation("org.jetbrains.kotlinx:kotlinx-serialization-protobuf:1.10.0")
  implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.11.0")
  implementation("uy.kohesive.injekt:injekt-core:1.16.1")
  implementation("androidx.preference:preference:1.2.1")
  implementation("androidx.webkit:webkit:1.17.1")
  implementation("com.github.zhanghai.quickjs-java:quickjs-android:547f5b1597")
  implementation("ca.mpreg:imagedecoder:19")
  implementation("io.reactivex:rxjava:1.3.8")
}
