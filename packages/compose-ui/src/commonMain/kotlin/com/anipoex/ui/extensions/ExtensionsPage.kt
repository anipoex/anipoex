package com.anipoex.ui.extensions

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import androidx.navigationevent.NavigationEventInfo
import androidx.navigationevent.compose.NavigationBackHandler
import androidx.navigationevent.compose.rememberNavigationEventState
import coil3.compose.AsyncImage
import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.extensions.Extensions
import com.anipoex.shared.extensions.OpenChapter
import com.anipoex.shared.extensions.Source
import com.anipoex.shared.extensions.SourceManga
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.arrow_back
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.painterResource

private sealed interface Step {
  data object Sources : Step

  data class Popular(val source: Source) : Step

  data class Chapters(val source: Source, val manga: SourceManga) : Step

  data class Reader(val source: Source, val chapter: Chapter) : Step
}

/** Provisional: walks from an APK's address to a page, to try the engine on each system. */
@Composable
internal fun ExtensionsPage(extensions: Extensions) {
  val steps = remember { mutableStateListOf<Step>(Step.Sources) }
  fun back() {
    if (steps.size > 1) steps.removeAt(steps.lastIndex)
  }
  NavigationBackHandler(
    rememberNavigationEventState(NavigationEventInfo.None),
    isBackEnabled = steps.size > 1,
    onBackCompleted = ::back,
  )

  Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing)) {
    if (steps.size > 1) {
      IconButton(::back) { Icon(painterResource(Res.drawable.arrow_back), "Back") }
    }
    when (val step = steps.last()) {
      Step.Sources -> Sources(extensions) { steps += Step.Popular(it) }
      is Step.Popular ->
        Loaded(step, { extensions.popular(step.source) }) { found ->
          Rows(found, { it.title }) { steps += Step.Chapters(step.source, it) }
        }
      is Step.Chapters ->
        Loaded(step, { extensions.chapters(step.source, step.manga) }) { found ->
          Rows(found, { it.name }) { steps += Step.Reader(step.source, it) }
        }
      is Step.Reader ->
        Loaded(step, { extensions.open(step.source, step.chapter) }) { Pages(it) }
    }
  }
}

@Composable
private fun Sources(extensions: Extensions, onOpen: (Source) -> Unit) {
  var installs by remember { mutableIntStateOf(0) }
  Install(extensions) { installs++ }
  Loaded(installs, extensions::sources) { found ->
    Rows(found, { "${it.name} (${it.lang})" }, onOpen)
  }
}

@Composable
private fun Install(extensions: Extensions, onInstalled: () -> Unit) {
  var address by remember { mutableStateOf("") }
  var key by remember { mutableStateOf("") }
  var problem by remember { mutableStateOf<String?>(null) }
  var busy by remember { mutableStateOf(false) }
  val scope = rememberCoroutineScope()

  Column(Modifier.padding(16.dp), Arrangement.spacedBy(8.dp)) {
    OutlinedTextField(
      address,
      { address = it },
      Modifier.fillMaxWidth(),
      label = { Text("APK address") },
      singleLine = true,
    )
    OutlinedTextField(
      key,
      { key = it },
      Modifier.fillMaxWidth(),
      label = { Text("Signing key") },
      singleLine = true,
    )
    Row(verticalAlignment = Alignment.CenterVertically) {
      Button(
        onClick = {
          scope.launch {
            busy = true
            problem = attempt { extensions.install(address.trim(), key.trim()) }.exceptionOrNull()?.message
            busy = false
            if (problem == null) onInstalled()
          }
        },
        enabled = !busy && address.isNotBlank() && key.isNotBlank(),
      ) {
        Text(if (busy) "Installing…" else "Install")
      }
      problem?.let {
        Text(it, Modifier.padding(start = 12.dp), color = MaterialTheme.colorScheme.error)
      }
    }
  }
}

@Composable
private fun <T> Rows(items: List<T>, label: (T) -> String, onClick: (T) -> Unit) {
  LazyColumn {
    items(items) { ListItem(onClick = { onClick(it) }) { Text(label(it)) } }
  }
}

@Composable
private fun Pages(chapter: OpenChapter) {
  DisposableEffect(chapter) { onDispose(chapter::close) }
  LazyColumn(Modifier.fillMaxSize()) {
    items(chapter.size) { index ->
      Box(Modifier.fillMaxWidth().heightIn(min = 320.dp), Alignment.Center) {
        Loaded(chapter to index, { chapter.image(index) }) {
          AsyncImage(it, "Page ${index + 1}", Modifier.fillMaxWidth(), contentScale = ContentScale.FillWidth)
        }
      }
    }
  }
}

@Composable
private fun <T> Loaded(key: Any, load: suspend () -> T, content: @Composable (T) -> Unit) {
  var attempts by remember(key) { mutableIntStateOf(0) }
  var result by remember(key) { mutableStateOf<Result<T>?>(null) }
  LaunchedEffect(key, attempts) { result = attempt(load) }

  val loaded = result
  when {
    loaded == null -> CircularProgressIndicator(Modifier.padding(16.dp))
    loaded.isSuccess -> content(loaded.getOrThrow())
    else ->
      Column(Modifier.padding(16.dp)) {
        Text(loaded.exceptionOrNull()?.message.orEmpty(), color = MaterialTheme.colorScheme.error)
        TextButton({
          result = null
          attempts++
        }) {
          Text("Try again")
        }
      }
  }
}

private suspend fun <T> attempt(block: suspend () -> T): Result<T> =
  try {
    Result.success(block())
  } catch (cancelled: CancellationException) {
    throw cancelled
  } catch (error: Exception) {
    Result.failure(error)
  }
