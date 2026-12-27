package android.text;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Element;
import org.jsoup.nodes.Entities;
import org.jsoup.nodes.Node;
import org.jsoup.nodes.TextNode;
import org.jsoup.select.NodeVisitor;

/** Html.fromHtml as plain text: tags go, br and block ends break the line. */
public final class Html {
    private Html() {}

    public static String escapeHtml(CharSequence text) {
        return Entities.escape(text.toString());
    }

    public static Spanned fromHtml(String source) {
        return fromHtml(source, 0);
    }

    public static Spanned fromHtml(String source, int flags) {
        StringBuilder out = new StringBuilder();
        Jsoup.parseBodyFragment(source).body().traverse(new NodeVisitor() {
            @Override
            public void head(Node node, int depth) {
                if (node instanceof TextNode text) out.append(text.text());
                else if (node instanceof Element el && el.normalName().equals("br")) out.append('\n');
            }

            @Override
            public void tail(Node node, int depth) {
                if (!(node instanceof Element el)) return;
                switch (el.normalName()) {
                    case "p" -> out.append("\n\n");
                    case "div", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6" -> out.append('\n');
                    default -> {}
                }
            }
        });
        // shortcut: trailing breaks are trimmed (Android keeps them) and no
        // styling survives, until an extension reads spans.
        int end = out.length();
        while (end > 0 && out.charAt(end - 1) == '\n') end--;
        return new SpannableString(out.substring(0, end));
    }
}
