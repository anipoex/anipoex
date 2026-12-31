package com.anipoex.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.hoverable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsHoveredAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.carousel.CarouselState
import androidx.compose.material3.carousel.HorizontalMultiBrowseCarousel
import androidx.compose.material3.carousel.rememberCarouselState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.MotionDurationScale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.currentStateAsState
import com.anipoex.shared.library.MangaItem
import com.anipoex.ui.library.Cover
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.shell.rememberTouchExploration
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay

private val STAY = 6.seconds
private val SCRIM = Brush.verticalGradient(0.3f to Color.Transparent, 1f to Color.Black.copy(alpha = 0.7f))

/**
 * The first of Trending, moving on by themselves.
 *
 * @see <a href="https://m3.material.io/components/carousel/guidelines">Carousel</a>
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun Hero(manga: List<MangaItem>, onOpen: (Int) -> Unit) {
  val hover = remember { MutableInteractionSource() }
  val hovered by hover.collectIsHoveredAsState()
  val state = rememberCarouselState { manga.size }
  // Sliding away would pull a card from under the screen reader.
  if (!hovered && !rememberTouchExploration()) Advance(state, manga.size)
  BoxWithConstraints(Modifier.fillMaxWidth().padding(horizontal = GUTTER).hoverable(hover)) {
    HorizontalMultiBrowseCarousel(
      state,
      // The next one peeks in beside it.
      preferredItemWidth = minOf(maxWidth - 60.dp, 360.dp),
      Modifier.fillMaxWidth().height(224.dp),
      itemSpacing = 8.dp,
    ) { index ->
      val it = manga[index]
      val place = "#${index + 1} trending"
      Box(
        Modifier.fillMaxSize()
          .maskClip(MaterialTheme.shapes.extraLarge)
          .clickable { onOpen(it.id) }
          .clearAndSetSemantics {
            contentDescription = "$place, ${it.title}"
            role = Role.Button
          }
      ) {
        Cover(it.art ?: it.cover, it.color, Modifier.fillMaxSize())
        Box(Modifier.fillMaxSize().background(SCRIM))
        Column(
          Modifier.align(Alignment.BottomStart)
            .graphicsLayer {
              // On a card that only peeks in, the words would be cut.
              val shown = carouselItemDrawInfo
              alpha = ((shown.size / shown.maxSize - 0.6f) / 0.4f).coerceIn(0f, 1f)
              translationX = shown.maskRect.left
            }
            .padding(18.dp, 0.dp, 18.dp, 16.dp)
        ) {
          Text(place, color = Color.White, maxLines = 1, style = MaterialTheme.typography.labelMedium)
          Text(
            it.title,
            color = Color.White,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            style = MaterialTheme.typography.titleLarge,
          )
        }
      }
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Advance(state: CarouselState, count: Int) {
  val lifecycle by LocalLifecycleOwner.current.lifecycle.currentStateAsState()
  val front = lifecycle.isAtLeast(Lifecycle.State.RESUMED)
  LaunchedEffect(state, count, front) {
    // Android's "Remove animations".
    val still = currentCoroutineContext()[MotionDurationScale]?.scaleFactor == 0f
    while (front && !still) {
      delay(STAY)
      if (!state.isScrollInProgress) state.animateScrollToItem(if (state.canScrollForward) state.currentItem + 1 else 0)
    }
  }
}
