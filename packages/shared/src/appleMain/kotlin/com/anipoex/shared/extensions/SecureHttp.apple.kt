package com.anipoex.shared.extensions

import com.apollographql.apollo.network.http.DefaultHttpEngine
import com.apollographql.apollo.network.http.HttpEngine

/** The system refuses plain http by itself. */
internal actual fun secureHttp(): HttpEngine = DefaultHttpEngine()
