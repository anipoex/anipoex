package android.icu.text;

import java.text.Normalizer;
import java.util.Comparator;
import java.util.Locale;

/** ICU's order for names: accents and case count only between equal letters. */
public abstract class Collator implements Comparator<Object> {
    public static final int PRIMARY = 0;
    public static final int SECONDARY = 1;
    public static final int TERTIARY = 2;
    public static final int NO_DECOMPOSITION = 16;
    public static final int CANONICAL_DECOMPOSITION = 17;

    // shortcut: one order for every locale; add a locale's rules when a source needs them.
    public static Collator getInstance(Locale locale) {
        return new RuleBasedCollator();
    }

    public static Collator getInstance() {
        return new RuleBasedCollator();
    }

    public abstract int compare(String source, String target);

    @Override
    public int compare(Object source, Object target) {
        return compare(source.toString(), target.toString());
    }

    public abstract void setStrength(int strength);

    public abstract void setDecomposition(int decomposition);

    public Collator freeze() {
        return this;
    }

    /** The text without accents or case, all that PRIMARY strength compares. */
    static String primary(String text) {
        return Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{Mn}+", "").toLowerCase(Locale.ROOT);
    }
}
