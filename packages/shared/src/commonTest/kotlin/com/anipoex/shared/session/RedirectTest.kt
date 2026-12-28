package com.anipoex.shared.session

import kotlin.test.Test
import kotlin.test.assertEquals

class RedirectTest {
  @Test
  fun readsTheTokenFromTheFragment() {
    val url = "anipoex://auth#token_type=Bearer&access_token=abc&expires_in=31536000"
    assertEquals(Redirect.Token("abc"), parseRedirect(url))
  }

  @Test
  fun deniedIsNotAnError() {
    assertEquals(Redirect.Denied, parseRedirect("anipoex://auth?error=access_denied"))
    assertEquals(Redirect.Denied, parseRedirect("anipoex://auth#error=access_denied"))
  }

  @Test
  fun aRedirectWithoutTokenIsInvalid() {
    listOf("anipoex://auth", "anipoex://auth#access_token=", "anipoex://auth?access_token=abc")
      .forEach { assertEquals(Redirect.Invalid, parseRedirect(it)) }
  }
}
