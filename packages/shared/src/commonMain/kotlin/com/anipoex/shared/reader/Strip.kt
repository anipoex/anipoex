package com.anipoex.shared.reader

/** Height over width of a page not read yet. */
private const val GUESS = 1 / 0.7

/** Where each page lies, one under another, for a system whose lazy column can't zoom. */
class Strip(private val pages: Int) {
  private val ratios = DoubleArray(pages) { GUESS }

  /** And after the last one, where they end. */
  private val tops = DoubleArray(pages + 1)

  var width = 0.0
    set(value) {
      field = value
      lay()
    }

  val height
    get() = tops[pages]

  /** [ratio] is the image's height over its width. */
  fun measured(index: Int, ratio: Double) {
    ratios[index] = ratio
    lay()
  }

  fun top(index: Int) = tops[index]

  /** Past the last page it goes on from it, beyond 1. */
  fun at(y: Double): Spot {
    val index = tops.indexOfLast { it <= y }.coerceIn(0, pages - 1)
    val tall = tops[index + 1] - tops[index]
    return Spot(index + 1, if (tall > 0) ((y - tops[index]) / tall).coerceAtLeast(0.0) else 0.0)
  }

  fun y(spot: Spot) = tops[spot.page - 1] + spot.offset * (tops[spot.page] - tops[spot.page - 1])

  /** The pages with some of them from one height to another. */
  fun between(from: Double, to: Double) = at(from).page - 1..<at(to).page

  private fun lay() {
    for (index in 0..<pages) tops[index + 1] = tops[index] + width * ratios[index]
  }
}
