package com.anipoex.shared.extensions

import com.anipoex.shared.community.Confirm
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.descriptors.PrimitiveKind
import kotlinx.serialization.descriptors.PrimitiveSerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.JsonDecoder
import kotlinx.serialization.json.JsonNames
import kotlinx.serialization.protobuf.ProtoNumber

/** Where extensions come from. [indexUrl] tells one from another; the Expo app stores the same fields. */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class Repo(
  val baseUrl: String,
  val name: String,
  /** Its APKs must carry it. */
  val signingKey: String,
  // The defaults read a repository the Expo app saved before it had them.
  @EncodeDefault val indexUrl: String = "$baseUrl/repo.json",
  /** A `repo.json` with its `index.min.json`, before stores had one file. */
  @EncodeDefault val legacy: Boolean = true,
  val extensionListUrl: String? = null,
  val website: String? = null,
)

fun trusting(repo: Repo) =
  Confirm(
    "Trust ${repo.name}?",
    "Its extensions will run inside the app. Signing key ${repo.signingKey.take(8)}…",
    confirm = "Trust",
    cancel = "Cancel",
  )

fun removing(repo: Repo) =
  Confirm(
    "Remove ${repo.name}?",
    "Its extensions leave the list. Installed ones stay installed.",
    confirm = "Remove",
    cancel = "Cancel",
    destructive = true,
  )

internal data class RepoEntry(
  val pkg: String,
  val name: String,
  val version: String,
  val lib: String,
  val apkUrl: String,
  val iconUrl: String?,
  val nsfw: Boolean,
  val sources: List<RepoSource>,
)

internal data class RepoSource(val id: Long, val name: String, val lang: String, val homeUrl: String?)

/** @see https://github.com/mihonapp/mihon/blob/main/data/src/main/java/mihon/data/extension/model/NetworkLegacyExtensionRepo.kt */
@Serializable
internal class LegacyRepo(val meta: Meta? = null, @SerialName("index_v2") val indexV2: String? = null) {
  @Serializable
  class Meta(val name: String? = null, val website: String? = null, val signingKeyFingerprint: String? = null)
}

/** @see https://github.com/mihonapp/mihon/blob/main/data/src/main/java/mihon/data/extension/model/NetworkLegacyExtension.kt */
@Serializable
internal class LegacyExtension(
  val pkg: String,
  val name: String,
  val version: String,
  val apk: String,
  val nsfw: Int = 0,
  val sources: List<StoreSource> = emptyList(),
) {
  fun entry(folder: String) =
    RepoEntry(
      pkg,
      // As Mihon shows it.
      name.removePrefix("Tachiyomi: "),
      version,
      version.substringBeforeLast('.', ""),
      "$folder/apk/$apk",
      "$folder/icon/$pkg.png",
      nsfw == 1,
      sources.mapNotNull { it.source() },
    )
}

/**
 * The same in JSON and in protobuf.
 *
 * @see https://github.com/mihonapp/mihon/blob/main/data/src/main/java/mihon/data/extension/model/NetworkExtensionStore.kt
 */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
internal class Store(
  @ProtoNumber(1) val name: String? = null,
  @ProtoNumber(3) val signingKey: String? = null,
  @ProtoNumber(4) val contact: Contact? = null,
  @ProtoNumber(101) val extensionList: StoreList? = null,
  @ProtoNumber(102) val extensionListUrl: String? = null,
) {
  @Serializable class Contact(@ProtoNumber(1) val website: String? = null)
}

@OptIn(ExperimentalSerializationApi::class)
@Serializable
internal class StoreList(@ProtoNumber(1) val extensions: List<StoreExtension> = emptyList())

@OptIn(ExperimentalSerializationApi::class)
@Serializable
internal class StoreExtension(
  @ProtoNumber(1) val name: String? = null,
  @ProtoNumber(2) val packageName: String? = null,
  @ProtoNumber(3) val resources: Resources? = null,
  @ProtoNumber(4) val extensionLib: String? = null,
  @ProtoNumber(6) val versionName: String? = null,
  @Serializable(WarningSerializer::class) @ProtoNumber(7) val contentWarning: Int = 0,
  @ProtoNumber(8) val sources: List<StoreSource> = emptyList(),
) {
  @Serializable
  class Resources(@ProtoNumber(1) val apkUrl: String? = null, @ProtoNumber(2) val iconUrl: String? = null)

  fun entry(): RepoEntry? {
    return RepoEntry(
      packageName ?: return null,
      name ?: return null,
      versionName ?: return null,
      extensionLib ?: return null,
      resources?.apkUrl ?: return null,
      resources.iconUrl.web(),
      contentWarning >= WARNINGS.indexOf("MIXED"),
      sources.mapNotNull { it.source() },
    )
  }
}

/** The older list names two of its fields otherwise. */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
internal class StoreSource(
  @ProtoNumber(1) val id: Long = 0,
  @ProtoNumber(2) val name: String? = null,
  @JsonNames("lang") @ProtoNumber(3) val language: String? = null,
  @JsonNames("baseUrl") @ProtoNumber(4) val homeUrl: String? = null,
) {
  fun source(): RepoSource? {
    return RepoSource(id, name ?: return null, language ?: return null, homeUrl.web())
  }
}

private val WARNINGS = listOf("UNSPECIFIED", "SAFE", "MIXED", "NSFW")

/** A name in JSON and a number in protobuf; one unknown counts as safe, as in Mihon. */
internal object WarningSerializer : KSerializer<Int> {
  override val descriptor = PrimitiveSerialDescriptor("ContentWarning", PrimitiveKind.INT)

  override fun deserialize(decoder: Decoder): Int {
    if (decoder !is JsonDecoder) return decoder.decodeInt().takeIf { it in WARNINGS.indices } ?: 0
    return maxOf(0, WARNINGS.indexOf(decoder.decodeString().removePrefix("CONTENT_WARNING_")))
  }

  override fun serialize(encoder: Encoder, value: Int) = encoder.encodeInt(value)
}

/** What a repository says is somebody else's: only a web address is opened. */
internal fun String?.web() = takeIf { url ->
  listOf("https://", "http://").any { url?.startsWith(it, ignoreCase = true) == true }
}
