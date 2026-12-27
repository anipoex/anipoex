package android.icu.text;

public abstract class SearchIterator {
    public static final int DONE = -1;

    protected boolean overlapping = false;

    public void setOverlapping(boolean overlapping) {
        this.overlapping = overlapping;
    }

    public abstract int first();

    public abstract int next();

    public abstract String getMatchedText();
}
