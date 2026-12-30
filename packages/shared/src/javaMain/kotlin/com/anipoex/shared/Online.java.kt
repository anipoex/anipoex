package com.anipoex.shared

import java.net.InetAddress
import java.net.UnknownHostException

internal actual fun resolves(host: String): Boolean =
  try {
    InetAddress.getByName(host)
    true
  } catch (_: UnknownHostException) {
    false
  }
