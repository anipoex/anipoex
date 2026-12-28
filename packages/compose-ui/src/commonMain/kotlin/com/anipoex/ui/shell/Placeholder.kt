package com.anipoex.ui.shell

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyGridState
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.material3.DropdownMenuGroup
import androidx.compose.material3.DropdownMenuPopup
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.SelectableDropdownMenuItem
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.anipoex.shared.layout.PanePreset
import com.anipoex.shared.layout.Panes
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.arrow_back
import com.anipoex.ui.resources.close
import com.anipoex.ui.resources.dock_to_left
import com.anipoex.ui.resources.open_in_full
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

private val PanePreset.label
  get() =
    when (this) {
      PanePreset.Grid -> "Grid only"
      PanePreset.Inspector -> "With inspector"
      PanePreset.TwoPanes -> "Two panes"
      PanePreset.Detail -> "Full detail"
    }

@Composable
internal fun LibraryPane(panes: Panes, grid: LazyGridState, onChange: (Panes) -> Unit) {
  val rows = panes.fits && panes.libraryIsNarrow
  Column {
    TopAppBar(
      title = { Text("Reading") },
      actions = { if (panes.fits) PresetMenu(panes, onChange) },
    )
    LazyVerticalGrid(
      if (rows) GridCells.Fixed(1) else GridCells.Adaptive(if (panes.compact) 80.dp else 120.dp),
      Modifier.fillMaxSize(),
      grid,
      PaddingValues(horizontal = 16.dp, vertical = 8.dp),
      verticalArrangement = Arrangement.spacedBy(12.dp),
      horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
      items(60, key = { it }) {
        val marked = panes.fits && panes.x < panes.width && it == panes.manga
        Surface(
          onClick = { onChange(panes.opened(it)) },
          (if (rows) Modifier.fillMaxWidth().height(72.dp) else Modifier.aspectRatio(0.68f)).semantics {
            if (panes.fits) selected = marked
          },
          shape = MaterialTheme.shapes.large,
          color =
            if (marked) MaterialTheme.colorScheme.secondaryContainer
            else MaterialTheme.colorScheme.surfaceContainerHigh,
        ) {
          Box(Modifier.padding(12.dp), Alignment.BottomStart) { Text("Manga $it") }
        }
      }
    }
  }
}

@Composable
internal fun DetailPane(panes: Panes, manga: Int?, onChange: (Panes) -> Unit) {
  if (manga == null) {
    Box(Modifier.fillMaxSize(), Alignment.Center) { Text("Choose a manga") }
    return
  }
  val alone = panes.x == 0
  Column {
    TopAppBar(
      title = { Text("Manga $manga") },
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
      Block("Cover, progress and synopsis")
      if (panes.detailIsWide) Block("Chapters")
    }
  }
}

@Composable
private fun RowScope.Block(text: String) {
  Surface(
    Modifier.weight(1f).height(320.dp),
    shape = MaterialTheme.shapes.extraLarge,
    color = MaterialTheme.colorScheme.surfaceContainer,
  ) {
    Box(contentAlignment = Alignment.Center) { Text(text) }
  }
}

@Composable
private fun PresetMenu(panes: Panes, onChange: (Panes) -> Unit) {
  var open by remember { mutableStateOf(false) }
  Box {
    Action(Res.drawable.dock_to_left, "Layout") { open = true }
    DropdownMenuPopup(open, { open = false }) {
      DropdownMenuGroup(MenuDefaults.groupShapes()) {
        PanePreset.entries.forEachIndexed { index, preset ->
          SelectableDropdownMenuItem(
            selected = panes.preset == preset,
            onClick = {
              open = false
              onChange(panes.preset(preset))
            },
            text = { Text(preset.label) },
            shapes = MenuDefaults.itemShape(index, PanePreset.entries.size),
            enabled = preset != PanePreset.Detail || panes.manga != null,
          )
        }
      }
    }
  }
}

@Composable
private fun Action(icon: DrawableResource, label: String, onClick: () -> Unit) {
  IconButton(onClick) { Icon(painterResource(icon), label) }
}
