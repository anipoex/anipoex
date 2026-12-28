package android.text;

/** Styled text a source can add spans to; the JVM keeps only the characters. */
public interface Spannable extends Spanned {
    void setSpan(Object what, int start, int end, int flags);
}
