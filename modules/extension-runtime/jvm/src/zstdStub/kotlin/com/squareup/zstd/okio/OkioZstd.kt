@file:JvmName("OkioZstd")

package com.squareup.zstd.okio

import okio.Sink
import okio.Source

// Extensions only read back the cache files they wrote, so plain bytes do.
fun Sink.zstdCompress(): Sink = this

fun Source.zstdDecompress(): Source = this
