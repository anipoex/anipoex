package android.app

import android.content.Context
import android.content.DialogInterface
import android.view.Display
import android.view.View
import android.view.ViewGroup
import android.view.Window
import android.view.WindowManager
import android.webkit.WebView
import android.widget.Button

/**
 * Shows the WebView in it over the app, for a check that wants the user's
 * tap; any other view stays unseen.
 */
open class Dialog @JvmOverloads constructor(val context: Context?, themeResId: Int = 0) : DialogInterface {
    // shortcut: the whole page shows, not the part a source cuts out of it;
    // send the hosts that box when a page around its check gets in the way.
    private var shown: WebView? = null
    private var visible = false
    private var onCancel: DialogInterface.OnCancelListener? = null
    private var onDismiss: DialogInterface.OnDismissListener? = null
    private val decor = object : ViewGroup(context) {}

    private val window = object : Window() {
        override fun setAttributes(attributes: WindowManager.LayoutParams) {
            super.setAttributes(attributes)
            shown?.let(::update)
        }
    }

    fun getWindow(): Window = window

    @JvmOverloads
    fun setContentView(view: View, params: ViewGroup.LayoutParams? = null) = decor.addView(view)

    fun setOnShowListener(listener: DialogInterface.OnShowListener?) {}

    fun setOnCancelListener(listener: DialogInterface.OnCancelListener?) {
        onCancel = listener
    }

    fun setOnDismissListener(listener: DialogInterface.OnDismissListener?) {
        onDismiss = listener
    }

    fun setCancelable(cancelable: Boolean) {}

    fun isShowing(): Boolean = shown != null

    open fun show() {
        val page = decor.findWebView() ?: return
        update(page)
        shown = page
    }

    // The extensions' helper hides an open dialog with its window's alpha.
    private fun update(page: WebView) {
        val visible = window.attributes.alpha > 0
        if (visible == this.visible) return
        if (visible) page.show(::cancel) else page.hide()
        this.visible = visible
    }

    override fun dismiss() {
        val page = shown ?: return
        shown = null
        if (visible) page.hide()
        visible = false
        onDismiss?.onDismiss(this)
    }

    override fun cancel() {
        if (shown == null) return
        onCancel?.onCancel(this)
        dismiss()
    }
}

/** On a virtual display, which nobody sees. */
class Presentation(context: Context?, display: Display?) : Dialog(context) {
    override fun show() {}
}

/** Never shows, so its buttons are never pressed. */
class AlertDialog(context: Context?) : Dialog(context) {
    fun getButton(whichButton: Int): Button = Button(null)

    class Builder(private val context: Context?) {
        fun setTitle(title: CharSequence?): Builder = this

        fun setMessage(message: CharSequence?): Builder = this

        fun setView(view: View?): Builder = this

        fun setCancelable(cancelable: Boolean): Builder = this

        fun setPositiveButton(text: CharSequence?, listener: DialogInterface.OnClickListener?): Builder = this

        fun setNegativeButton(text: CharSequence?, listener: DialogInterface.OnClickListener?): Builder = this

        fun setPositiveButton(textId: Int, listener: DialogInterface.OnClickListener?): Builder = this

        fun setNegativeButton(textId: Int, listener: DialogInterface.OnClickListener?): Builder = this

        fun setNeutralButton(text: CharSequence?, listener: DialogInterface.OnClickListener?): Builder = this

        fun setOnCancelListener(listener: DialogInterface.OnCancelListener?): Builder = this

        fun setOnDismissListener(listener: DialogInterface.OnDismissListener?): Builder = this

        fun create(): AlertDialog = AlertDialog(context)

        // Fails at once: a source waits for its answer, which never comes.
        fun show(): AlertDialog = throw IllegalStateException("This app can't show a source's dialog")
    }
}
