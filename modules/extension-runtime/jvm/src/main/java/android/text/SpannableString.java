package android.text;

/** Android's SpannableString without its spans: no layout here reads them. */
public class SpannableString implements Spannable {
    private final String value;

    public SpannableString(CharSequence source) {
        value = source.toString();
    }

    @Override
    public void setSpan(Object what, int start, int end, int flags) {}

    @Override
    public int length() {
        return value.length();
    }

    @Override
    public char charAt(int index) {
        return value.charAt(index);
    }

    @Override
    public CharSequence subSequence(int start, int end) {
        return value.subSequence(start, end);
    }

    @Override
    public String toString() {
        return value;
    }
}
