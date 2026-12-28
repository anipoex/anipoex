package com.anipoex.next

import java.io.File
import java.nio.file.Files
import java.nio.file.attribute.PosixFilePermissions
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class DevelopmentTokenStoreTest {
  @Test
  fun keepsTheTokenForItsUserOnly() {
    val file = File(Files.createTempDirectory("session").toFile(), "new/session")
    val store = DevelopmentTokenStore(file)
    assertNull(store.read())

    assertTrue(store.write("first") && store.write("abc"))
    assertEquals("abc", store.read())
    val permissions = Files.getPosixFilePermissions(file.toPath())
    assertEquals("rw-------", PosixFilePermissions.toString(permissions))

    assertTrue(store.write(null))
    assertNull(store.read())
  }
}
