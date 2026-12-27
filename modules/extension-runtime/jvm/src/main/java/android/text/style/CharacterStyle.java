package android.text.style;

import android.text.TextPaint;

/** The base of the spans a source declares; no layout here applies one. */
public abstract class CharacterStyle {
    public abstract void updateDrawState(TextPaint paint);
}
