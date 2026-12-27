package android.icu.text;

import java.text.CharacterIterator;

/** Finds a pattern whatever its accents or case, as ICU's does at PRIMARY strength, the only one here. */
public final class StringSearch extends SearchIterator {
    private String pattern;
    private String target;
    // Each target character as Collator.primary leaves it: none for an accent.
    private String[] folded;
    private int start = DONE;
    private int end = 0;

    public StringSearch(String pattern, CharacterIterator target, RuleBasedCollator collator) {
        setPattern(pattern);
        setTarget(target);
    }

    public void setPattern(String pattern) {
        this.pattern = Collator.primary(pattern);
    }

    public void setTarget(CharacterIterator text) {
        target = read(text);
        folded = target.chars().mapToObj(c -> Collator.primary(String.valueOf((char) c))).toArray(String[]::new);
        start = DONE;
    }

    @Override
    public int first() {
        return find(0);
    }

    @Override
    public int next() {
        return start == DONE ? DONE : find(overlapping ? start + 1 : end);
    }

    @Override
    public String getMatchedText() {
        return start == DONE ? null : target.substring(start, end);
    }

    private int find(int from) {
        for (start = from; start < folded.length && !pattern.isEmpty(); start++) {
            if (folded[start].isEmpty()) continue;
            int matched = 0;
            for (end = start; end < folded.length && pattern.startsWith(folded[end], matched); end++) matched += folded[end].length();
            if (matched == pattern.length()) return start;
        }
        return start = DONE;
    }

    static String read(CharacterIterator text) {
        StringBuilder out = new StringBuilder();
        for (char c = text.first(); text.getIndex() < text.getEndIndex(); c = text.next()) out.append(c);
        return out.toString();
    }
}
