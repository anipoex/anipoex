package com.anipoex.shared.trackers

import com.anipoex.shared.community.Confirm
import com.anipoex.shared.library.Waiting
import com.anipoex.shared.sync.plural
import com.anipoex.shared.timeAgo
import kotlin.time.Clock
import kotlin.time.Instant

/** Amber waits for something, red failed or can't go. */
enum class TrackerTone { None, Warning, Error }

enum class TrackerKind(
  /** Of the row's text. */
  val tone: TrackerTone = TrackerTone.None,
  /** Over the logo. */
  val mark: TrackerTone = tone,
) {
  Unlinked,
  SignedOut,
  Expired(TrackerTone.Error),
  Differs(TrackerTone.Warning),
  Failed(TrackerTone.Error),
  Waiting(mark = TrackerTone.Warning),
  Sending,
  Sent,
  Linked,
}

enum class TrackerAction(val label: String) {
  SignIn("Sign in"),
  Choose("Choose which to keep"),
  SendNow("Send now"),
  Open("Open on $SITE"),
  Change("Change series"),
  Unlink("Unlink"),
}

/** What the tracking sheet says of a manga there. */
data class TrackerRow(
  val kind: TrackerKind,
  val text: String,
  val spoken: String,
  /** With no link there is one thing to do, so a tap does it. */
  val tap: TrackerAction?,
  /** Of its menu. */
  val actions: List<TrackerAction>,
  /** The series' own page. */
  val page: String?,
)

/** The logos of a manga's card. */
data class TrackerLogos(
  val aniList: TrackerKind,
  /** Null while it isn't linked. */
  val site: TrackerKind?,
  /** What a screen reader says of them. */
  val label: String,
)

@ConsistentCopyVisibility
data class TrackerState
internal constructor(
  internal val account: SiteAccount.State = SiteAccount.State(),
  /** The sign-in is on its way. */
  val signingIn: Boolean = false,
  /** Why the last sign-in failed. */
  val problem: String? = null,
  internal val series: Map<Int, String> = emptyMap(),
  internal val waiting: Map<Int, Send> = emptyMap(),
  internal val sent: Map<Int, Long> = emptyMap(),
  internal val sending: Set<Int> = emptySet(),
) {
  /** Null while nobody is signed in. */
  val name
    get() = account.user?.name

  /** The site ended the session of [name]: what waits needs a new one. */
  val expired
    get() = name != null && account.token == null

  /** What the site can take now. */
  internal val toSend
    get() = if (account.token == null) emptyMap() else waiting.filterValues { it.error == null }

  /** What needs the user first. */
  internal val stuck
    get() = waiting - toSend.keys

  /** What to ask before signing out, of it or of AniList; null when nothing is lost. */
  fun leaving(): Confirm? =
    if (waiting.isEmpty()) null
    else
      Confirm(
        "Sign out with ${plural(waiting.size, "unsent change")}?",
        "They're kept on this device for your $SITE account and are lost when you sign out.",
        confirm = "Sign out",
        cancel = "Cancel",
        destructive = true,
      )

  /** Null shows no row. [listed] is whether the manga is on the user's lists. */
  fun row(manga: Int, listed: Boolean): TrackerRow? = row(manga, listed, Clock.System.now().toEpochMilliseconds())

  internal fun row(manga: Int, listed: Boolean, now: Long): TrackerRow? {
    val linked = series[manga]
    if (linked == null && !(listed && name != null)) return null
    val kind = kind(manga)
    val signedOut = kind == TrackerKind.SignedOut || kind == TrackerKind.Expired
    val at = sent[manga]?.takeIf { kind == TrackerKind.Sent }
    val ago = at?.let { timeAgo(it / 1000, Instant.fromEpochMilliseconds(now)) }
    val text =
      when (kind) {
        TrackerKind.Unlinked -> "Not linked"
        TrackerKind.SignedOut -> "Not signed in on this device"
        TrackerKind.Expired -> "Sign in again"
        TrackerKind.Differs -> DIFFERS
        TrackerKind.Failed -> "Not sent: ${waiting[manga]?.error}"
        TrackerKind.Waiting -> "Waiting to send"
        TrackerKind.Sending -> "Sending…"
        TrackerKind.Sent -> "Sent ${ago?.short}"
        TrackerKind.Linked -> "Linked"
      }
    val spoken =
      when (kind) {
        TrackerKind.Sending -> "sending"
        TrackerKind.Sent -> "Sent ${ago?.spoken}"
        else -> text
      }
    if (linked == null)
      return TrackerRow(
        kind, text, spoken, if (signedOut) TrackerAction.SignIn else TrackerAction.Change, emptyList(), page = null,
      )
    val canSend = !signedOut && kind != TrackerKind.Differs && kind != TrackerKind.Sending
    val actions =
      listOfNotNull(
        TrackerAction.SignIn.takeIf { signedOut },
        TrackerAction.Choose.takeIf { kind == TrackerKind.Differs },
        TrackerAction.SendNow.takeIf { canSend && (listed || manga in waiting) },
        TrackerAction.Open,
        TrackerAction.Change.takeIf { !signedOut },
        TrackerAction.Unlink,
      )
    return TrackerRow(kind, text, spoken, tap = null, actions, seriesPage(linked))
  }

  private fun kind(manga: Int): TrackerKind {
    val send = waiting[manga]
    return when {
      name == null -> TrackerKind.SignedOut
      expired -> TrackerKind.Expired
      manga !in series -> TrackerKind.Unlinked
      manga in sending -> TrackerKind.Sending
      send?.error == DIFFERS -> TrackerKind.Differs
      send?.error != null -> TrackerKind.Failed
      send != null -> TrackerKind.Waiting
      (sent[manga] ?: 0) > 0 -> TrackerKind.Sent
      else -> TrackerKind.Linked
    }
  }

  /** [unsent] are the changes AniList doesn't have. */
  fun logos(manga: Int, unsent: List<Waiting>): TrackerLogos {
    val aniList =
      when (unsent.find { it.manga == manga }?.refused) {
        true -> TrackerKind.Failed
        false -> TrackerKind.Waiting
        null -> TrackerKind.Linked
      }
    if (manga !in series) {
      val label = listOfNotNull("Tracked on AniList", aniList.note("AniList")).joinToString()
      return TrackerLogos(aniList, null, label)
    }
    // On its way still counts as waiting: a logo says it all in one look.
    val site = copy(sending = emptySet()).kind(manga)
    val notes =
      if (aniList == TrackerKind.Waiting && site == aniList) listOf("both waiting to send")
      else listOfNotNull(aniList.note("AniList"), site.note(SITE))
    return TrackerLogos(aniList, site, (listOf("Tracked on AniList and $SITE") + notes).joinToString())
  }

  private fun TrackerKind.note(site: String) =
    when (this) {
      TrackerKind.Waiting -> "$site waiting to send"
      TrackerKind.Differs -> "$site has other values"
      TrackerKind.Failed -> "not sent to $site"
      TrackerKind.Expired -> "sign in to $site again"
      TrackerKind.SignedOut -> "not signed in to $site on this device"
      else -> null
    }
}

/** What to ask before unlinking a manga. */
fun unlinking(): Confirm =
  Confirm(
    "Unlink from $SITE?",
    "Your saves of this manga stop going there. Your rating there stays.",
    confirm = "Unlink",
    cancel = "Cancel",
    destructive = true,
  )

/** The other way to answer [unlinking]. */
const val UNLINK_AND_REMOVE = "Unlink and remove from $SITE"
