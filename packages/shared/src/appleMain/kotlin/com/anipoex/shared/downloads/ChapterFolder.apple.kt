package com.anipoex.shared.downloads

import kotlinx.cinterop.ExperimentalForeignApi
import okio.Path
import okio.Path.Companion.toPath
import platform.Foundation.NSNumber
import platform.Foundation.NSURL
import platform.Foundation.NSURLIsExcludedFromBackupKey
import platform.Foundation.numberWithBool

internal actual fun Path.address(): String = NSURL.fileURLWithPath("$this").absoluteString!!

internal actual fun String.file(): Path = NSURL(string = this).path!!.toPath()

@OptIn(ExperimentalForeignApi::class)
internal actual fun Path.outOfBackups() {
  NSURL.fileURLWithPath("$this").setResourceValue(NSNumber.numberWithBool(true), NSURLIsExcludedFromBackupKey, null)
}
