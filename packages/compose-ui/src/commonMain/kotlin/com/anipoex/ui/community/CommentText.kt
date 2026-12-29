package com.anipoex.ui.community

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.anipoex.shared.community.Block
import com.anipoex.shared.community.shown
import com.anipoex.ui.shell.open

private val THUMBNAIL = 140.dp

/** A comment's AniList markdown; a tap opens a link, or an image whole. */
@Composable
internal fun CommentText(blocks: List<Block>, revealed: Boolean) {
  val links = LocalUriHandler.current
  val colors = MaterialTheme.colorScheme
  Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
    blocks.forEach { block ->
      when {
        block is Block.Text ->
          Text(
            block.drawn(revealed, colors, links::open),
            if (block.quote) Modifier.quoted(colors.outlineVariant) else Modifier,
            color = if (block.quote) colors.onSurfaceVariant else colors.onSurface,
            style = MaterialTheme.typography.bodyMedium,
          )
        block is Block.Image && block.spoiler && !revealed ->
          Text("Spoiler", color = colors.onSurfaceVariant, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodyMedium)
        block is Block.Image ->
          AsyncImage(
            block.url,
            contentDescription = null,
            Modifier.fillMaxWidth().height(THUMBNAIL).clickable { links.open(block.url) },
            alignment = Alignment.CenterStart,
            contentScale = ContentScale.Fit,
          )
      }
    }
  }
}

private fun Modifier.quoted(color: Color) =
  drawBehind { drawRect(color, size = Size(3.dp.toPx(), size.height)) }.padding(start = 11.dp)

private fun Block.Text.drawn(revealed: Boolean, colors: ColorScheme, open: (String) -> Unit): AnnotatedString = buildAnnotatedString {
  shown(revealed).forEach { span ->
    val hidden = span.spoiler && !revealed
    val style =
      SpanStyle(
        color = if (hidden) colors.onSurfaceVariant else if (span.link != null) colors.primary else Color.Unspecified,
        fontWeight = if (span.bold || hidden) FontWeight.Bold else null,
        fontStyle = if (span.italic) FontStyle.Italic else null,
        textDecoration =
          if (span.strike) TextDecoration.LineThrough else if (span.link != null) TextDecoration.Underline else null,
      )
    withStyle(style) {
      val url = span.link
      if (url == null) append(span.text) else withLink(LinkAnnotation.Clickable(url) { open(url) }) { append(span.text) }
    }
  }
}
