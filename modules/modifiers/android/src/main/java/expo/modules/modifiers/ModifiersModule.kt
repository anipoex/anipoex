package expo.modules.modifiers

import android.graphics.Color
import android.os.Build
import android.view.View
import android.view.ViewGroup
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityManager
import android.view.accessibility.AccessibilityNodeInfo
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.node.RootForTest
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.rememberNestedScrollInteropConnection
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import expo.modules.kotlin.records.recordFromMap
import expo.modules.ui.ModifierRegistry
import expo.modules.ui.compose
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withTimeoutOrNull
import java.util.WeakHashMap
import java.util.concurrent.atomic.AtomicInteger
import kotlinx.coroutines.launch

/** Compose modifiers @expo/ui lacks, for any of its components. */
@OptIn(ExperimentalMaterial3Api::class)
class ModifiersModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("Modifiers")

    Function("monochromeColors") { isDark: Boolean -> monochromeColors(isDark) }

    OnCreate {
      // An RN LinearGradient needs an RNHostView, and one per grid card made
      // the manga grid jank.
      ModifierRegistry.register("linearGradient") { map, _, context, _ ->
        val params = recordFromMap<LinearGradientParams>(map, context)
        val colors = params.colors.map { it.compose }
        if (colors.size < 2) return@register Modifier
        val stops = params.locations?.takeIf { it.size == colors.size }?.zip(colors)
          ?: colors.mapIndexed { i, color -> i / (colors.size - 1f) to color }
        Modifier.drawBehind {
          val start = Offset(params.startPoint.x * size.width, params.startPoint.y * size.height)
          val end = Offset(params.endPoint.x * size.width, params.endPoint.y * size.height)
          drawRect(Brush.linearGradient(*stops.toTypedArray(), start = start, end = end))
        }
      }

      // @expo/ui's graphicsLayer drops its values and reports no end.
      ModifierRegistry.register("animatedAlpha") { map, _, context, eventDispatcher ->
        val params = recordFromMap<AnimatedAlphaParams>(map, context)
        val dispatch by rememberUpdatedState(eventDispatcher)
        val alpha = remember { Animatable(params.alpha) }
        // Reports even with nothing to fade (mounted at its target), where
        // animateFloatAsState's finishedListener never runs.
        LaunchedEffect(params.alpha) {
          alpha.animateTo(params.alpha, tween(params.durationMillis))
          dispatch("animatedAlpha", mapOf("alpha" to params.alpha))
        }
        Modifier.graphicsLayer { this.alpha = alpha.value }
      }

      // @expo/ui's semantics has no heading, which TalkBack jumps between.
      ModifierRegistry.register("heading") { _, _, _, _ -> Modifier.semantics { heading() } }

      // Not in @expo/ui's semantics; M3's clickable list item sets no role.
      ModifierRegistry.register("role") { map, _, _, _ ->
        if (map["role"]?.asString() != "button") Modifier else Modifier.semantics { role = Role.Button }
      }
      ModifierRegistry.register("stateDescription") { map, _, _, _ ->
        val state = map["stateDescription"]?.asString()
        if (state == null) Modifier else Modifier.semantics { stateDescription = state }
      }

      // Text another node already says, so TalkBack doesn't read it twice.
      ModifierRegistry.register("clearAndSetSemantics") { _, _, _, _ -> Modifier.clearAndSetSemantics {} }

      // Compose can't move TalkBack's focus: its node provider can, by node id.
      ModifierRegistry.register("accessibilityFocus") { map, _, context, _ ->
        val params = recordFromMap<AccessibilityFocusParams>(map, context)
        val view = LocalView.current
        val touch = remember { view.context.getSystemService(AccessibilityManager::class.java) }
        // The move count as `watching` turned on
        var start by remember { mutableStateOf<Int?>(null) }
        // The count after TalkBack's own move off what left, or CANCELLED
        var settled by remember { mutableStateOf<Int?>(null) }
        LaunchedEffect(params.watching) {
          start = if (params.watching) focusMoves(view.rootView)?.get() else null
        }
        LaunchedEffect(params.armed) {
          settled = null
          if (!params.armed || !touch.isTouchExplorationEnabled) return@LaunchedEffect
          val moves = focusMoves(view.rootView)
          val from = start
          // Moved while the work ran: what left wasn't holding focus
          if (moves == null || (from != null && moves.get() != from)) {
            settled = CANCELLED
            return@LaunchedEffect
          }
          val at = moves.get()
          withTimeoutOrNull(1000) { while (moves.get() == at) delay(50) }
          settled = if (moves.get() > at) at + 1 else at
        }
        LaunchedEffect(params.label) {
          val label = params.label
          if (label.isNullOrEmpty() || !touch.isTouchExplorationEnabled) return@LaunchedEffect
          val moves = focusMoves(view.rootView)
          val base = withTimeoutOrNull(1500) { snapshotFlow { settled }.filterNotNull().first() }
          val fallback: () -> Unit = { params.fallback?.let { view.announceForAccessibility(it) } }
          // The node comes with a later frame: look for up to a second.
          repeat(20) {
            // Moved again since: the user took focus somewhere
            if (moves == null || moves.get() != base) return@LaunchedEffect fallback()
            val provider = view.accessibilityNodeProvider ?: return@LaunchedEffect fallback()
            val root = (view as? RootForTest)?.semanticsOwner?.rootSemanticsNode ?: return@LaunchedEffect fallback()
            val node = root.find { n -> n.config.getOrNull(SemanticsProperties.Text)?.any { it.text == label } == true }
            if (node != null) {
              // Refused when clipped, or when TalkBack's own move already focused it
              val done = provider.performAction(node.id, AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS, null)
              if (!done && provider.createAccessibilityNodeInfo(node.id)?.isAccessibilityFocused != true) fallback()
              return@LaunchedEffect
            }
            delay(50)
          }
          fallback()
        }
        Modifier
      }

      // M3's pinned bar behavior, reporting only whether the content scrolled
      // under it: a bar in another Host can't take the connection itself.
      ModifierRegistry.register("pinnedScrollBehavior") { _, _, _, dispatch ->
        val behavior = TopAppBarDefaults.pinnedScrollBehavior()
        // A pixel of slack: the summed scroll deltas may not land on zero.
        val scrolled by remember { derivedStateOf { behavior.state.contentOffset < -1f } }
        LaunchedEffect(scrolled) { dispatch("pinnedScrollBehavior", mapOf("scrolled" to scrolled)) }
        Modifier.nestedScroll(behavior.nestedScrollConnection)
      }

      // A Compose list in a native form sheet hands the sheet the scroll it
      // leaves, or both take the same drag.
      // https://developer.android.com/develop/ui/compose/touch-input/pointer-input/scroll#compose-in-view
      ModifierRegistry.register("nestedScrollInteropConnection") { _, _, _, _ ->
        Modifier.nestedScroll(rememberNestedScrollInteropConnection())
      }

      // A tap with no semantics: as a parent, `clickable` merged its children
      // into one TalkBack node.
      ModifierRegistry.register("onTap") { _, _, _, eventDispatcher ->
        val dispatch by rememberUpdatedState(eventDispatcher)
        Modifier.pointerInput(Unit) { detectTapGestures(onTap = { dispatch("onTap", emptyMap()) }) }
      }

      // SwiftUI's `buttonRepeatBehavior`, which Compose lacks.
      ModifierRegistry.register("buttonRepeatBehavior") { _, _, _, eventDispatcher ->
        val dispatch by rememberUpdatedState(eventDispatcher)
        Modifier.pointerInput(Unit) {
          coroutineScope {
            awaitEachGesture {
              // Initial pass: watch the press before the button's own clickable
              // consumes it.
              awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
              dispatch("buttonRepeatBehavior", mapOf("type" to "start"))
              val repeat = launch {
                delay(400)
                while (true) {
                  dispatch("buttonRepeatBehavior", mapOf("type" to "repeat"))
                  delay(80)
                }
              }
              waitForUpOrCancellation(PointerEventPass.Initial)
              repeat.cancel()
            }
          }
        }
      }
    }
    OnDestroy {
      ModifierRegistry.unregister("linearGradient")
      ModifierRegistry.unregister("animatedAlpha")
      ModifierRegistry.unregister("pinnedScrollBehavior")
      ModifierRegistry.unregister("nestedScrollInteropConnection")
      ModifierRegistry.unregister("buttonRepeatBehavior")
      ModifierRegistry.unregister("onTap")
      ModifierRegistry.unregister("accessibilityFocus")
    }
  }
}

private fun SemanticsNode.find(match: (SemanticsNode) -> Boolean): SemanticsNode? =
  if (match(this)) this else children.firstNotNullOfOrNull { it.find(match) }

data class AccessibilityFocusParams(
  @Field val label: String? = null,
  // From the action that may take focus's element away: a move then is the user's
  @Field val watching: Boolean = false,
  // Set as what held focus leaves: TalkBack's next move is its own
  @Field val armed: Boolean = false,
  // Said instead when focus doesn't move
  @Field val fallback: String? = null
) : Record

private const val CANCELLED = -1

private val windowFocusMoves = WeakHashMap<View, AtomicInteger>()

// TalkBack's focus moves in a window: every view's event passes its root.
private fun focusMoves(root: View): AtomicInteger? = windowFocusMoves[root] ?: run {
  // Below 29 there's no getter: nothing in RN or Compose sets one on the DecorView
  if (Build.VERSION.SDK_INT >= 29 && root.accessibilityDelegate != null) return null
  val count = AtomicInteger()
  root.accessibilityDelegate = object : View.AccessibilityDelegate() {
    override fun onRequestSendAccessibilityEvent(host: ViewGroup, child: View, event: AccessibilityEvent): Boolean {
      if (event.eventType == AccessibilityEvent.TYPE_VIEW_ACCESSIBILITY_FOCUSED) count.incrementAndGet()
      return super.onRequestSendAccessibilityEvent(host, child, event)
    }
  }
  windowFocusMoves[root] = count
  count
}

data class AnimatedAlphaParams(
  @Field val alpha: Float = 1f,
  @Field val durationMillis: Int = 150
) : Record

// SwiftUI's unit points: 0–1 of the width and height.
data class UnitPoint(@Field val x: Float = 0.5f, @Field val y: Float = 0f) : Record

data class LinearGradientParams(
  @Field val colors: List<Color> = emptyList(),
  // Evenly spread when left out.
  @Field val locations: List<Float>? = null,
  @Field val startPoint: UnitPoint = UnitPoint(0.5f, 0f),
  @Field val endPoint: UnitPoint = UnitPoint(0.5f, 1f)
) : Record
