package android.graphics

/** Where [Canvas.drawBitmap] puts a bitmap, in the canvas's own order. */
class Matrix {
    internal var values = Canvas.IDENTITY
        private set

    fun postTranslate(dx: Float, dy: Float): Boolean {
        val (a, b, c, d, e) = values
        values = floatArrayOf(a, b, c, d, e + dx, values[5] + dy)
        return true
    }

    fun postScale(sx: Float, sy: Float, px: Float, py: Float): Boolean {
        val (a, b, c, d, e) = values
        values = floatArrayOf(a * sx, b * sy, c * sx, d * sy, (e - px) * sx + px, (values[5] - py) * sy + py)
        return true
    }
}
