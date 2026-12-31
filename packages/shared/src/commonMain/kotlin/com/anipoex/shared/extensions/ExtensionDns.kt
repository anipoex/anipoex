package com.anipoex.shared.extensions

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** All but the device's own go over HTTPS. */
enum class Dns(val label: String) {
  System("System"),
  Cloudflare("Cloudflare"),
  Google("Google"),
  AdGuard("AdGuard"),
  Quad9("Quad9");

  internal val id
    get() = name.lowercase()
}

const val DNS_NOTE = "The resolver extensions use"

/** The engine keeps the choice, on this device only. Call it from the main thread. */
class ExtensionDns internal constructor(private val extensions: Extensions, private val scope: CoroutineScope) {
  private val mutableState = MutableStateFlow<Dns?>(null)

  /** Null until the engine says. */
  val state: StateFlow<Dns?> = mutableState
  private val mutableProblems = MutableSharedFlow<String>(extraBufferCapacity = 4)
  val problems: Flow<String> = mutableProblems

  /** The engine's, as far as it said. */
  private var kept: Dns? = null
  private val turn = Mutex()

  fun opened() {
    if (kept != null) return
    scope.launch {
      turn.withLock {
        if (kept != null) return@launch
        val id =
          try {
            extensions.dns()
          } catch (_: IllegalStateException) {
            return@launch
          }
        kept = Dns.entries.find { it.id == id }
        if (state.value == null) mutableState.value = kept
      }
    }
  }

  fun set(dns: Dns) {
    mutableState.value = dns
    scope.launch {
      turn.withLock {
        // Another was picked while this one waited.
        if (state.value != dns || dns == kept) return@launch
        try {
          extensions.setDns(dns.id)
          kept = dns
        } catch (_: IllegalStateException) {
          if (state.value != dns) return@launch
          mutableState.value = kept
          mutableProblems.tryEmit("Couldn't change the DNS")
        }
      }
    }
  }
}
