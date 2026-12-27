package android.icu.text;

import java.math.BigInteger;

public class RuleBasedCollator extends Collator {
    private int strength = TERTIARY;
    private boolean numeric = false;

    @Override
    public void setStrength(int strength) {
        this.strength = strength;
    }

    public void setNumericCollation(boolean numeric) {
        this.numeric = numeric;
    }

    // Only for the comparisons Collator.primary leaves out.
    public void setCaseLevel(boolean caseLevel) {}

    @Override
    public void setDecomposition(int decomposition) {}

    @Override
    public int compare(String source, String target) {
        int order = comparePrimary(primary(source), primary(target));
        return order != 0 || strength == PRIMARY ? order : source.compareTo(target);
    }

    private int comparePrimary(String a, String b) {
        int i = 0;
        int j = 0;
        while (i < a.length() && j < b.length()) {
            char x = a.charAt(i);
            char y = b.charAt(j);
            int order;
            if (numeric && Character.isDigit(x) && Character.isDigit(y)) {
                int endA = digitsEnd(a, i);
                int endB = digitsEnd(b, j);
                order = new BigInteger(a.substring(i, endA)).compareTo(new BigInteger(b.substring(j, endB)));
                i = endA;
                j = endB;
            } else {
                order = rank(x) != rank(y) ? rank(x) - rank(y) : x - y;
                i++;
                j++;
            }
            if (order != 0) return order;
        }
        return (a.length() - i) - (b.length() - j);
    }

    private static int digitsEnd(String text, int start) {
        int end = start;
        while (end < text.length() && Character.isDigit(text.charAt(end))) end++;
        return end;
    }

    // Spaces and punctuation sort before digits, and digits before letters.
    private static int rank(char c) {
        return Character.isLetter(c) ? 2 : Character.isDigit(c) ? 1 : 0;
    }
}
