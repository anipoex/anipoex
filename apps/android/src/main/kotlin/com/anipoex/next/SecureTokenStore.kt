package com.anipoex.next

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.core.content.edit
import com.anipoex.shared.session.TokenStore
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import org.json.JSONObject

private const val PROVIDER = "AndroidKeyStore"
private const val CIPHER = "AES/GCM/NoPadding"
private const val SERVICE = "key_v1"
private const val ALIAS = "$CIPHER:$SERVICE:keystoreUnauthenticated"
private const val ENTRY = "$SERVICE-anilist_access_token"

/**
 * Same place and format as the Expo app, so replacing it keeps the session.
 *
 * @see https://github.com/expo/expo/tree/main/packages/expo-secure-store/android
 */
class SecureTokenStore(context: Context) : TokenStore {
  private val preferences = context.getSharedPreferences("SecureStore", Context.MODE_PRIVATE)

  override fun read(): String? {
    val saved = preferences.getString(ENTRY, null) ?: return null
    // An entry outlives its key after a reinstall or a restored backup.
    return try {
      val item = JSONObject(saved)
      val cipher = Cipher.getInstance(CIPHER)
      val spec = GCMParameterSpec(item.getInt("tlen"), decode(item.getString("iv")))
      cipher.init(Cipher.DECRYPT_MODE, key(), spec)
      cipher.doFinal(decode(item.getString("ct"))).decodeToString()
    } catch (_: Exception) {
      null
    }
  }

  override fun write(token: String?): Boolean =
    try {
      val item = token?.let { encrypt(it).toString() }
      preferences.edit(commit = true) { putString(ENTRY, item) }
      preferences.getString(ENTRY, null) == item
    } catch (_: Exception) {
      false
    }

  private fun encrypt(token: String): JSONObject {
    val cipher = Cipher.getInstance(CIPHER)
    cipher.init(Cipher.ENCRYPT_MODE, key())
    val spec = cipher.parameters.getParameterSpec(GCMParameterSpec::class.java)
    return JSONObject()
      .put("ct", encode(cipher.doFinal(token.encodeToByteArray())))
      .put("iv", encode(spec.iv))
      .put("tlen", spec.tLen)
      .put("scheme", "aes")
      .put("usesKeystoreSuffix", true)
      .put("keystoreAlias", SERVICE)
      .put("requireAuthentication", false)
  }

  private fun key(): SecretKey {
    val store = KeyStore.getInstance(PROVIDER).apply { load(null) }
    (store.getKey(ALIAS, null) as? SecretKey)?.let { return it }
    val spec =
      KeyGenParameterSpec.Builder(
          ALIAS,
          KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
        .setKeySize(256)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .build()
    return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, PROVIDER)
      .apply { init(spec) }
      .generateKey()
  }

  private fun encode(bytes: ByteArray) = Base64.encodeToString(bytes, Base64.NO_WRAP)

  private fun decode(text: String) = Base64.decode(text, Base64.DEFAULT)
}
