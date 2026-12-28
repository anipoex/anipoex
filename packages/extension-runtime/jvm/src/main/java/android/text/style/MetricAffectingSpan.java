package android.text.style;

import android.text.TextPaint;

/** A span that changes the text's size, as a fallback font does. */
public abstract class MetricAffectingSpan extends CharacterStyle {
    public abstract void updateMeasureState(TextPaint paint);
}
