package android.icu.text;

import java.text.Normalizer;
import java.util.Locale;

public final class Normalizer2 {
    private static final Normalizer2 NFKC_CASEFOLD = new Normalizer2();

    private Normalizer2() {}

    public static Normalizer2 getNFKCCasefoldInstance() {
        return NFKC_CASEFOLD;
    }

    public String normalize(CharSequence source) {
        return Normalizer.normalize(source, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
    }
}
