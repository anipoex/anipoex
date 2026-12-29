package com.anipoex.shared.extensions

import com.apollographql.apollo.network.http.HttpEngine

/** Never follows https to plain http, where someone on the way could answer. */
internal expect fun secureHttp(): HttpEngine
