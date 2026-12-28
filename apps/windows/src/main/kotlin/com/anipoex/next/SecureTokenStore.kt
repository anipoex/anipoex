package com.anipoex.next

import com.anipoex.shared.session.TokenStore
import com.sun.jna.platform.win32.Crypt32Util
import java.io.File
import java.io.IOException
import java.nio.file.Files
import java.nio.file.attribute.PosixFilePermissions

fun tokenStore(): TokenStore =
  if (System.getProperty("os.name").startsWith("Windows")) {
    DpapiTokenStore(File(System.getenv("LOCALAPPDATA"), "Anipoex Next/session"))
  } else {
    DevelopmentTokenStore(File("build/session"))
  }

/** Encrypted by Windows for this user account. */
private class DpapiTokenStore(private val file: File) : TokenStore {
  override fun read() =
    try {
      Crypt32Util.cryptUnprotectData(file.readBytes()).decodeToString()
    } catch (_: Exception) {
      null
    }

  override fun write(token: String?) =
    try {
      file.parentFile.mkdirs()
      if (token == null) Files.deleteIfExists(file.toPath())
      else file.writeBytes(Crypt32Util.cryptProtectData(token.encodeToByteArray()))
      true
    } catch (_: Exception) {
      false
    }
}

/** For running the Windows app on the Mac it is developed on: a file only its user can read. */
internal class DevelopmentTokenStore(private val file: File) : TokenStore {
  override fun read() = if (file.exists()) file.readText() else null

  override fun write(token: String?) =
    try {
      Files.deleteIfExists(file.toPath())
      if (token != null) {
        file.absoluteFile.parentFile.mkdirs()
        val onlyMe = PosixFilePermissions.fromString("rw-------")
        Files.createFile(file.toPath(), PosixFilePermissions.asFileAttribute(onlyMe))
        file.writeText(token)
      }
      true
    } catch (_: IOException) {
      false
    }
}
