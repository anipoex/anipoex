package com.anipoex.ui.stats

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PlainTooltip
import androidx.compose.material3.Text
import androidx.compose.material3.TooltipAnchorPosition
import androidx.compose.material3.TooltipBox
import androidx.compose.material3.TooltipDefaults
import androidx.compose.material3.rememberTooltipState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anipoex.shared.sources.Tone
import com.anipoex.shared.stats.Kpi
import com.anipoex.shared.stats.KpiKind
import com.anipoex.shared.stats.PeriodStats
import com.anipoex.shared.stats.Trend
import com.anipoex.ui.detail.fill
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.book_2
import com.anipoex.ui.resources.calendar_today
import com.anipoex.ui.resources.done_all
import com.anipoex.ui.resources.local_fire_department
import org.jetbrains.compose.resources.painterResource

/** How strong the days before are painted next to the days now. */
internal const val BEFORE = 0.35f
private const val FAINT = 0.16f
private val PLOT = 168.dp

/** Half a line of the axis's figures, so that they sit on their lines. */
private val EDGE = 8.dp

private val KpiKind.icon
  get() =
    when (this) {
      KpiKind.Chapters -> Res.drawable.book_2
      KpiKind.Days -> Res.drawable.calendar_today
      KpiKind.Streak -> Res.drawable.local_fire_department
      KpiKind.Finished -> Res.drawable.done_all
    }

@Composable
internal fun Figures(all: List<Kpi>, modifier: Modifier = Modifier) {
  val gap = Arrangement.spacedBy(10.dp)
  Column(modifier, gap) {
    all.chunked(if (isCompact()) 1 else 2).forEach { row ->
      Row(Modifier.height(IntrinsicSize.Min), gap) {
        row.forEach { Figure(it, Modifier.weight(1f).fillMaxHeight()) }
      }
    }
  }
}

@Composable
private fun Figure(kpi: Kpi, modifier: Modifier) {
  val colors = MaterialTheme.colorScheme
  val muted = colors.onSurfaceVariant
  StatsCard(modifier.clearAndSetSemantics { contentDescription = kpi.spoken }) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
      Icon(painterResource(kpi.kind.icon), null, Modifier.size(16.dp), muted)
      Text(
        kpi.kind.title,
        color = muted,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        style = MaterialTheme.typography.labelLarge,
      )
    }
    Row {
      Text(
        kpi.value,
        Modifier.alignByBaseline(),
        maxLines = 1,
        style = MaterialTheme.typography.headlineMedium,
      )
      kpi.unit?.let {
        Text(
          it,
          Modifier.alignByBaseline().padding(start = 3.dp),
          color = muted,
          style = MaterialTheme.typography.labelMedium,
        )
      }
      Spacer(Modifier.weight(1f))
      Box(Modifier.alignByBaseline()) {
        kpi.note?.let { Tinted(it, muted) }
        kpi.delta?.let { (text, trend) ->
          when (trend) {
            Trend.Up -> Tinted("▲ $text", Tone.Good.fill)
            Trend.Down -> Tinted("▼ $text", colors.error)
            Trend.Flat -> Tinted(text, muted)
          }
        }
      }
    }
    val finished = kpi.kind == KpiKind.Finished
    kpi.bars?.let { Spark(it, if (finished) Tone.Good.fill else colors.primary) }
    kpi.strip?.let { Strip(it) }
  }
}

/** A bar a day, for the shape alone. */
@Composable
private fun Spark(values: List<Int>, color: Color) {
  val most = values.max().coerceAtLeast(1)
  Row(Modifier.fillMaxWidth().height(28.dp), Arrangement.spacedBy(2.dp), Alignment.Bottom) {
    values.forEach {
      val fill = if (it > 0) color else color.copy(alpha = FAINT)
      Box(
        Modifier.weight(1f).height((28.dp * it / most).coerceAtLeast(3.dp)).background(fill, RoundedCornerShape(2.dp))
      )
    }
  }
}

@Composable
private fun Strip(days: List<Boolean>) {
  val dense = days.size > 14
  val colors = MaterialTheme.colorScheme
  Row(
    Modifier.fillMaxWidth().height(28.dp),
    Arrangement.spacedBy(if (dense) 1.dp else 3.dp),
    Alignment.CenterVertically,
  ) {
    days.forEach {
      val fill = if (it) colors.primary else colors.surfaceContainerHighest
      Box(Modifier.weight(1f).height(18.dp).background(fill, RoundedCornerShape(if (dense) 2.dp else 4.dp)))
    }
  }
}

/** Each day or week next to the one before it. Pointing at one, or holding it, says its figures. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun ChaptersChart(stats: PeriodStats, compact: Boolean) {
  val colors = MaterialTheme.colorScheme
  val small = MaterialTheme.typography.labelSmall
  Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
    Box(Modifier.height(PLOT).clearAndSetSemantics {}) {
      for (step in 0..stats.steps) Text(
        "${stats.top * step / stats.steps}",
        Modifier.align(BiasAlignment(1f, 1f - 2f * step / stats.steps)),
        color = colors.onSurfaceVariant,
        style = small,
      )
    }
    Row(
      Modifier.weight(1f).drawBehind {
        for (step in 0..stats.steps) {
          val y = EDGE.toPx() + (PLOT - EDGE * 2).toPx() * step / stats.steps
          drawLine(colors.outlineVariant.copy(alpha = 0.5f), Offset(0f, y), Offset(size.width, y), 1.dp.toPx())
        }
      }
    ) {
      stats.bars.forEach { bar ->
        // The tooltip's box drops a weight of its own.
        Box(Modifier.weight(1f)) {
          TooltipBox(
            TooltipDefaults.rememberTooltipPositionProvider(TooltipAnchorPosition.Above),
            { PlainTooltip { Text(bar.spoken) } },
            rememberTooltipState(),
          ) {
            Column(
              Modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = bar.spoken },
              horizontalAlignment = Alignment.CenterHorizontally,
            ) {
              Row(
                Modifier.height(PLOT).fillMaxWidth().padding(horizontal = 2.dp, vertical = EDGE),
                Arrangement.spacedBy(2.dp, Alignment.CenterHorizontally),
                Alignment.Bottom,
              ) {
                Pillar(bar.before, stats.top, colors.primary.copy(alpha = BEFORE))
                Pillar(bar.now, stats.top, colors.primary)
              }
              Text(
                if (compact) bar.short else bar.label,
                color = colors.onSurfaceVariant,
                maxLines = 1,
                textAlign = TextAlign.Center,
                style = small,
              )
            }
          }
        }
      }
    }
  }
}

@Composable
private fun RowScope.Pillar(value: Int, top: Int, color: Color) =
  Box(
    Modifier.weight(1f, fill = false)
      .widthIn(max = 24.dp)
      .fillMaxWidth()
      .fillMaxHeight(value.toFloat() / top)
      .background(color, RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp))
  )
