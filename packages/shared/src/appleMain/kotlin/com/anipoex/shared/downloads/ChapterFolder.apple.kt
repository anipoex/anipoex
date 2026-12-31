package com.anipoex.shared.downloads

import okio.Path
import okio.Path.Companion.toPath
import platform.Foundation.NSURL

internal actual fun Path.address(): String = NSURL.fileURLWithPath("$this").absoluteString!!

internal actual fun String.file(): Path = NSURL(string = this).path!!.toPath()
