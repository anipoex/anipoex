package android.view;

public interface WindowManager {
    /** What a dialog's window is set to; it never opens here. */
    class LayoutParams extends ViewGroup.LayoutParams {
        public float alpha = 1f;

        public LayoutParams() {
            super(MATCH_PARENT, MATCH_PARENT);
        }
    }
}
