package android.icu.text;

import java.text.CharacterIterator;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** By regex: the iOS JDK has no rule data for java.text's own. */
public final class BreakIterator {
    public static final int DONE = -1;
    public static final int WORD_NONE = 0;
    private static final int WORD_LETTER = 200;

    private static final Pattern CHARACTER = Pattern.compile("\\X", Pattern.DOTALL);
    // shortcut: text written without spaces (Chinese, Japanese, Thai) is one word; ICU has dictionaries for it.
    private static final Pattern WORD = Pattern.compile("([\\p{L}\\p{N}\\p{M}_]+(?:['’.][\\p{L}\\p{N}\\p{M}_]+)*)|\\X", Pattern.DOTALL);

    private final Pattern pattern;
    private Matcher matcher;
    private int status = WORD_NONE;

    private BreakIterator(Pattern pattern) {
        this.pattern = pattern;
        matcher = pattern.matcher("");
    }

    public static BreakIterator getCharacterInstance() {
        return new BreakIterator(CHARACTER);
    }

    public static BreakIterator getWordInstance() {
        return new BreakIterator(WORD);
    }

    public void setText(CharacterIterator text) {
        matcher = pattern.matcher(StringSearch.read(text));
    }

    public int first() {
        matcher.reset();
        status = WORD_NONE;
        return 0;
    }

    public int next() {
        if (!matcher.find()) return DONE;
        status = matcher.groupCount() > 0 && matcher.group(1) != null ? WORD_LETTER : WORD_NONE;
        return matcher.end();
    }

    /** WORD_NONE for spaces and punctuation, more for a word. */
    public int getRuleStatus() {
        return status;
    }
}
