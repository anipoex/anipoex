package com.anipoex.shared.downloads

import java.io.File
import java.net.URI
import okio.Path
import okio.Path.Companion.toOkioPath

internal actual fun Path.address(): String = toFile().toURI().toString()

internal actual fun String.file(): Path = File(URI(this)).toOkioPath()
