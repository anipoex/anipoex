package com.anipoex.shared.tracking

import kotlin.math.roundToInt

/** The account's own scale: a score is kept and sent in it. */
enum class ScoreScale(val max: Int, val step: Double = 1.0) {
  Point100(100),
  Point10Decimal(10, 0.1),
  Point10(10),
  Point5(5),
  Point3(3);

  /** AniList keeps no score as 0. */
  fun label(score: Double): String {
    if (score == 0.0) return "—"
    if (this != Point10Decimal) return "${score.roundToInt()}"
    val tenths = (score * 10).roundToInt()
    return "${tenths / 10}.${tenths % 10}"
  }
}
