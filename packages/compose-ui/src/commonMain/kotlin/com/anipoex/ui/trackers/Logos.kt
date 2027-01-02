package com.anipoex.ui.trackers

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import com.anipoex.shared.sources.Tone
import com.anipoex.shared.trackers.TrackerKind
import com.anipoex.shared.trackers.TrackerLogos
import com.anipoex.ui.detail.fill
import com.anipoex.ui.detail.ink
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.anilist
import com.anipoex.ui.resources.arrow_upward
import com.anipoex.ui.resources.close
import com.anipoex.ui.resources.mangaupdates
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

/** Where the manga is tracked, with a mark on the one that needs something. */
@Composable
internal fun Logos(logos: TrackerLogos) =
  Row(
    Modifier.clearAndSetSemantics { contentDescription = logos.label },
    Arrangement.spacedBy(6.dp),
    Alignment.CenterVertically,
  ) {
    Logo(Res.drawable.anilist, logos.aniList)
    logos.site?.let { Logo(Res.drawable.mangaupdates, it) }
  }

@Composable
private fun Logo(logo: DrawableResource, kind: TrackerKind) {
  Box {
    Image(
      painterResource(logo),
      null,
      Modifier.size(20.dp)
        .alpha(if (kind == TrackerKind.SignedOut) 0.5f else 1f)
        .clip(MaterialTheme.shapes.extraSmall),
    )
    // They differ by shape too, not only by color.
    val tone = kind.mark
    if (tone == Tone.Neutral) return@Box
    Icon(
      painterResource(if (tone == Tone.Bad) Res.drawable.close else Res.drawable.arrow_upward),
      null,
      Modifier.align(Alignment.BottomEnd)
        .offset(5.dp, 5.dp)
        // The card's color around it, or it would melt into the logo.
        .background(MaterialTheme.colorScheme.surfaceContainerHigh, CircleShape)
        .padding(1.dp)
        .background(tone.fill, CircleShape)
        .size(12.dp)
        .padding(1.dp),
      tone.ink,
    )
  }
}
