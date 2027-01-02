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

  /** Out of 10 with one decimal, as MangaUpdates rates. */
  internal fun toTen(score: Double) = (score * 100 / max).roundToInt() / 10.0

  /** Rounded to what this one can say; a low [rating] never becomes none. */
  internal fun ofTen(rating: Double): Double {
    if (rating == 0.0) return 0.0
    val steps = (rating / 10 * max / step).roundToInt()
    return if (steps == 0) 1.0 else if (step == 1.0) steps.toDouble() else steps / 10.0
  }
}
