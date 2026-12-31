package com.anipoex.shared.extensions

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest

@OptIn(ExperimentalCoroutinesApi::class)
class ExtensionDnsTest {
  private val waiting = mutableListOf<Pair<String, (String) -> Unit>>()
  private val said = mutableListOf<String>()

  private fun TestScope.dns(): ExtensionDns {
    val engine =
      object : Engine {
        override fun call(method: String, args: String, reply: (String) -> Unit) {
          waiting += "$method $args" to { reply(it) }
        }
      }
    val dns = ExtensionDns(Extensions(engine), backgroundScope)
    backgroundScope.launch(UnconfinedTestDispatcher(testScheduler)) { dns.problems.toList(said) }
    return dns
  }

  private suspend fun TestScope.answer(call: String, reply: String) {
    testScheduler.runCurrent()
    val (asked, answer) = waiting.removeAt(0)
    assertEquals(call, asked)
    answer(reply)
    settle()
  }

  @Test
  fun theEnginesOwnIsShown() = runTest {
    val dns = dns()
    assertNull(dns.state.value)
    dns.opened()
    dns.opened()
    answer("getDns {}", """{"result":"quad9"}""")
    assertEquals(Dns.Quad9, dns.state.value)
    dns.opened()
    settle()
    assertEquals(emptyList(), waiting)
  }

  @Test
  fun oneRefusedGoesBack() = runTest {
    val dns = dns()
    dns.opened()
    answer("getDns {}", """{"result":"cloudflare"}""")
    dns.set(Dns.Google)
    assertEquals(Dns.Google, dns.state.value)
    answer("""setDns {"dns":"google"}""", """{"error":"no"}""")
    assertEquals(Dns.Cloudflare, dns.state.value)
    assertEquals(listOf("Couldn't change the DNS"), said)
  }

  /** Two quick picks: the first one's failure says nothing of the second. */
  @Test
  fun theLastPickedStays() = runTest {
    val dns = dns()
    dns.opened()
    answer("getDns {}", """{"result":"cloudflare"}""")
    dns.set(Dns.Google)
    testScheduler.runCurrent()
    dns.set(Dns.System)
    answer("""setDns {"dns":"google"}""", """{"error":"no"}""")
    assertEquals(Dns.System, dns.state.value)
    answer("""setDns {"dns":"system"}""", """{"result":null}""")
    assertEquals(Dns.System, dns.state.value)
    assertEquals(emptyList(), said)
  }

  /** The replies are read off the main thread, which virtual time doesn't wait for. */
  private suspend fun TestScope.settle() {
    repeat(20) {
      kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Default) { kotlinx.coroutines.delay(5) }
      testScheduler.runCurrent()
    }
  }
}
