package com.anipoex.shared

import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.allocPointerTo
import kotlinx.cinterop.memScoped
import kotlinx.cinterop.ptr
import kotlinx.cinterop.value
import platform.posix.addrinfo
import platform.posix.freeaddrinfo
import platform.posix.getaddrinfo

@OptIn(ExperimentalForeignApi::class)
internal actual fun resolves(host: String): Boolean = memScoped {
  val found = allocPointerTo<addrinfo>()
  if (getaddrinfo(host, null, null, found.ptr) != 0) return false
  freeaddrinfo(found.value)
  true
}
