package com.xhhao.comment.widget.comment;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class CommentPreviewTest {
    @Test
    void masksSpoilersWithoutChangingNormalCodeOrExposingImageDescriptions() {
        var html = """
            <p>答案是<code class="comment-next-spoiler"><b>秘密</b></code></p>
            <p><code class="language-js">a &amp; b</code></p>
            <p><code class="comment-next-spoiler"><img src="/photo" alt="秘密"></code></p>
            """;
        assertThat(CommentPreview.text(html)).isEqualTo("答案是[剧透] a & b [剧透]");
    }
}
