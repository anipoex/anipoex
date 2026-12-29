package com.anipoex.shared.extensions

import com.anipoex.shared.community.Confirm
import com.anipoex.shared.library.sortTitle
import kotlin.math.roundToInt

/** The versions of Mihon's library the engine runs. */
private val SUPPORTED_LIBS = setOf("1.4", "1.6")

enum class Operation(internal val verb: String) {
  Installing("install"),
  Updating("update"),
  Uninstalling("uninstall");

  val label
    get() = "$name…"
}

/** One package: what is installed, or what a repository offers. */
data class Extension(
  val pkg: String,
  val name: String,
  val icon: String?,
  val language: Language,
  val version: String,
  /** The newest build of the repository that signed it, when it isn't this one. */
  val latest: String?,
  val nsfw: Boolean,
  val installed: Boolean,
  val website: String?,
  val repo: String?,
  /** What is being done to it now. */
  val operation: Operation? = null,
) {
  internal val key = sortTitle(name)

  val hasUpdate
    get() = latest != null

  val versions
    get() = if (latest == null) version else "$version → $latest"

  /** What its row says under the name. */
  val details
    get() = operation?.label ?: listOfNotNull(versions, language.name, "18+".takeIf { nsfw }).joinToString(" · ")

  val initials
    get() = initials(name)

  /** Behind the initials: a shade of its own, as "#eedbc4". */
  fun tint(dark: Boolean) = tint(name, dark)
}

fun uninstalling(extension: Extension) =
  Confirm(
    "Uninstall ${extension.name}?",
    if (extension.repo == null) "No repository lists it right now, so you may not be able to install it again."
    else "You can install it again from its repository.",
    confirm = "Uninstall",
    cancel = "Cancel",
    destructive = true,
  )

enum class ExtensionFilter {
  All,
  Installed,
  Available,
  Updates,
}

class ExtensionSection(val title: String, val extensions: List<Extension>)

data class CatalogState(
  val extensions: List<Extension> = emptyList(),
  val repos: List<Repo> = emptyList(),
  val loading: Boolean = false,
  internal val languages: Set<String> = emptySet(),
) {
  val updates = extensions.count { it.hasUpdate }

  /** The languages there are to filter by, in order. */
  val choices = extensions.map { it.language }.distinctBy { it.code }.sortedBy { it.name }

  /** "1452 extensions"; null while it lists none. */
  fun offered(repo: Repo): String? =
    when (val count = extensions.count { it.repo == repo.name }) {
      0 -> null
      1 -> "1 extension"
      else -> "$count extensions"
    }

  /**
   * [language]: a code, [ALL_LANGUAGES], or null for the user's, which hide
   * only what isn't installed.
   */
  fun sections(filter: ExtensionFilter, language: String?, search: String): List<ExtensionSection> {
    val wanted = sortTitle(search.trim())
    val shown =
      extensions.filter {
        val code = it.language.code
        val inLanguage =
          when (language) {
            null -> it.installed || code == MULTI || baseLanguage(code) in languages
            ALL_LANGUAGES -> true
            else -> code == language
          }
        inLanguage && wanted in it.key
      }
    val (installed, available) = shown.partition { it.installed }
    return when (filter) {
      ExtensionFilter.All ->
        listOf(ExtensionSection("Installed", installed.updatesFirst()), ExtensionSection("Available", available))
      ExtensionFilter.Installed -> listOf(ExtensionSection("Installed", installed.updatesFirst()))
      ExtensionFilter.Available -> listOf(ExtensionSection("Available", available))
      ExtensionFilter.Updates -> listOf(ExtensionSection("Updates", installed.filter { it.hasUpdate }))
    }.filter { it.extensions.isNotEmpty() }
  }
}

private fun List<Extension>.updatesFirst() = sortedByDescending { it.hasUpdate }

/** Of two words, or of the capitals of one. */
internal fun initials(name: String): String {
  val words = name.split(' ').filter { it.isNotEmpty() }
  val letters = if (words.size > 1) "${words[0][0]}${words[1][0]}" else name.filter { it.isUpperCase() }.take(2)
  return (if (letters.length == 2) letters else name.take(2)).uppercase()
}

/** The same shade the Expo app gives each name; a pastel on light. */
internal fun tint(name: String, dark: Boolean): String {
  val hue = name.fold(0) { hash, letter -> (hash * 31 + letter.code) % 360 }
  val light = if (dark) 0.38 else 0.85
  val reach = (if (dark) 0.45 else 0.55) * minOf(light, 1 - light)
  return listOf(0, 8, 4).joinToString("", "#") { channel ->
    val step = (channel + hue / 30.0) % 12
    val level = light - reach * minOf(step - 3, 9 - step, 1.0).coerceAtLeast(-1.0)
    (level * 255).roundToInt().toString(16).padStart(2, '0')
  }
}

internal fun RepoEntry.supported() = lib in SUPPORTED_LIBS

/** One per package: the installed build beside the repository that signed it. */
internal fun extensions(
  listings: List<Pair<Repo, List<RepoEntry>>>,
  installed: List<InstalledExtension>,
): List<Extension> {
  val offers = LinkedHashMap<String, MutableList<Pair<Repo, RepoEntry>>>()
  for ((repo, entries) in listings) {
    for (entry in entries) if (entry.supported()) offers.getOrPut(entry.pkg, ::mutableListOf) += repo to entry
  }
  val local = installed.associateBy { it.pkg }
  val listed = offers.map { (pkg, options) ->
    val build = local[pkg]
    if (build == null) options.first().let { (repo, entry) -> entry.offered(repo) }
    else build.shown(options.find { (repo) -> repo.signingKey == build.signingKey })
  }
  return listed + installed.filter { it.pkg !in offers }.map { it.shown(null) }
}

private fun RepoEntry.offered(repo: Repo) =
  Extension(
    pkg,
    name,
    iconUrl,
    languageOf(sources.map { it.lang }),
    version,
    latest = null,
    nsfw,
    installed = false,
    sources.firstNotNullOfOrNull { it.homeUrl },
    repo.name,
  )

private fun InstalledExtension.shown(offer: Pair<Repo, RepoEntry>?) =
  Extension(
    pkg,
    name.ifBlank { pkg },
    // The engine's own, as it needs no network.
    icon ?: offer?.second?.iconUrl,
    languageOf(sources.map { it.lang }),
    version,
    offer?.second?.version?.takeIf { it != version },
    offer?.second?.nsfw == true,
    installed = true,
    sources.firstNotNullOfOrNull { it.homeUrl.web() } ?: offer?.second?.sources?.firstNotNullOfOrNull { it.homeUrl },
    offer?.first?.name,
  )
