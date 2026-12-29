package com.anipoex.shared.extensions

import com.apollographql.apollo.network.http.DefaultHttpEngine
import com.apollographql.apollo.network.http.HttpEngine
import okhttp3.OkHttpClient

internal actual fun secureHttp(): HttpEngine =
  DefaultHttpEngine(OkHttpClient.Builder().followSslRedirects(false).build())
