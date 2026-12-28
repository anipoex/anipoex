package com.anipoex.ui.shell

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anipoex.shared.layout.PanePreset
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.library.MangaItem
import com.anipoex.ui.library.Cover
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.arrow_back
import com.anipoex.ui.resources.close
import com.anipoex.ui.resources.open_in_full

/** Provisional, until the real detail. */
@Composable
internal fun DetailPane(panes: Panes, manga: MangaItem?, onChange: (Panes) -> Unit) {
  val alone = panes.x == 0
  if (manga == null) {
    Box(Modifier.fillMaxSize()) {
      Text("Choose a manga", Modifier.align(Alignment.Center))
      if (alone) TopAppBar({}, navigationIcon = { Action(Res.drawable.arrow_back, "Back") { onChange(panes.back()) } })
    }
    return
  }
  Column {
    TopAppBar(
      title = { Text(manga.title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
      navigationIcon = {
        if (alone) Action(Res.drawable.arrow_back, "Back") { onChange(panes.back()) }
      },
      actions = {
        if (panes.fits && !alone) {
          Action(Res.drawable.open_in_full, "Full detail") { onChange(panes.preset(PanePreset.Detail)) }
          Action(Res.drawable.close, "Close detail") { onChange(panes.preset(PanePreset.Grid)) }
        }
      },
    )
    Row(Modifier.padding(16.dp), Arrangement.spacedBy(16.dp)) {
      Cover(manga, Modifier.size(120.dp, 180.dp).clip(MaterialTheme.shapes.large))
      Block("Progress and synopsis")
      if (panes.detailIsWide) Block("Chapters")
    }
  }
}

@Composable
private fun RowScope.Block(text: String) {
  Surface(
    Modifier.weight(1f).height(180.dp),
    shape = MaterialTheme.shapes.extraLarge,
    color = MaterialTheme.colorScheme.surfaceContainer,
  ) {
    Box(contentAlignment = Alignment.Center) { Text(text) }
  }
}
