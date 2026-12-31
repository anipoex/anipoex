package com.anipoex.shared.downloads

import java.io.File
import java.net.URI
import okio.Path
import okio.Path.Companion.toOkioPath

internal actual fun Path.address(): String = toFile().toURI().toString()

internal actual fun String.file(): Path = File(URI(this)).toOkioPath()

/** Android's backups are off for the whole app, and Windows has none of its own. */
internal actual fun Path.outOfBackups() = Unit
