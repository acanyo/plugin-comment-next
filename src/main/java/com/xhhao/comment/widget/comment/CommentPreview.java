package com.xhhao.comment.widget.comment;

import org.jsoup.Jsoup;
import org.jsoup.nodes.TextNode;

/** Plain text used on public surfaces without an interactive spoiler control. */
public final class CommentPreview {
    private CommentPreview() {
    }

    public static String text(String html) {
        if (html == null || html.isBlank()) {
            return "";
        }
        var body = Jsoup.parseBodyFragment(html).body();
        for (var spoiler : body.select("code.comment-next-spoiler")) {
            spoiler.replaceWith(new TextNode("[剧透]"));
        }
        return body.text();
    }
}
