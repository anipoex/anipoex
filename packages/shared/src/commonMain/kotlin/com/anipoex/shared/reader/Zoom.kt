package com.anipoex.shared.reader

import kotlin.math.floor

const val MAX_SCALE = 3.0

/** A double tap goes to the next whole step, and from the last one back to the start. */
fun nextScale(scale: Double): Double = (floor(scale + 0.1) + 1).takeIf { it <= MAX_SCALE } ?: 1.0
