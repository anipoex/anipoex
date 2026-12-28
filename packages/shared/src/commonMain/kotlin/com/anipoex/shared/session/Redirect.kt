package com.anipoex.shared.session

internal sealed interface Redirect {
  data class Token(val value: String) : Redirect

  data object Denied : Redirect

  data object Invalid : Redirect
}

/** AniList answers in the fragment, except for a denial, which may be in the query. */
internal fun parseRedirect(url: String): Redirect {
  if (Regex("[?#&]error=").containsMatchIn(url)) return Redirect.Denied
  val token =
    url.substringAfter("#", "").split("&").firstNotNullOfOrNull {
      it.substringAfter("access_token=", "").takeIf(String::isNotEmpty)
    }
  return if (token == null) Redirect.Invalid else Redirect.Token(token)
}
