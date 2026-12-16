package com.xhhao.comment.widget.comment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.xhhao.comment.widget.badge.CommentNextBadgeIdentity;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Sort;
import reactor.core.publisher.Flux;
import run.halo.app.core.extension.User;
import run.halo.app.core.extension.content.Comment;
import run.halo.app.core.extension.content.Post;
import run.halo.app.core.extension.content.Reply;
import run.halo.app.core.extension.content.SinglePage;
import run.halo.app.extension.ListOptions;
import run.halo.app.extension.Metadata;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.app.extension.Ref;

class ReaderMemoriesTest {
    private final ReactiveExtensionClient client = mock(ReactiveExtensionClient.class);
    private final ReaderMemories service = new ReaderMemories(new ReaderHistory(client));
    private final CommentNextBadgeIdentity reader = CommentNextBadgeIdentity.user("reader").orElseThrow();
    private final ZoneId zone = ZoneId.of("Asia/Shanghai");
    private final LocalDate today = LocalDate.of(2026, 12, 15);

    @Test
    void matchesTheLocalCalendarDayAndRedactsSpoilersAndPrivateThreads() {
        var first = comment("first", "2025-12-14T16:00:00Z");
        first.getSpec().setContent("<p>你好<code class='comment-next-spoiler'>结局</code></p>");
        var parent = comment("parent", "2024-12-15T15:59:59Z");
        parent.getSpec().getOwner().setName("somebody-else");
        var hidden = comment("hidden", "2024-12-15T02:00:00Z");
        hidden.getSpec().setHidden(true);
        var pending = comment("pending", "2024-12-15T02:00:00Z");
        pending.getSpec().setApproved(false);
        var deleted = comment("deleted", "2024-12-15T02:00:00Z");
        deleted.getMetadata().setDeletionTimestamp(Instant.now());
        var guest = comment("guest", "2024-12-15T02:00:00Z");
        guest.getSpec().getOwner().setKind(Comment.CommentOwner.KIND_EMAIL);
        var privateReply = reply("private-reply", "first");
        privateReply.getSpec().setHidden(true);
        seed(List.of(first, parent, hidden, pending, deleted, guest,
            comment("today", "2026-12-15T00:00:00Z"),
            comment("future", "2027-12-15T00:00:00Z"),
            comment("yesterday", "2025-12-14T15:59:59Z")),
            List.of(reply("response", "parent"), privateReply, reply("orphan", "missing"),
                reply("to-hidden", "hidden"), reply("to-pending", "pending"),
                reply("to-deleted", "deleted")), post());

        var result = service.list(reader, today, zone).block();
        assertThat(result.readerKey()).isEqualTo(reader.profileName());
        assertThat(result.items()).extracting(ReaderMemories.Memory::id)
            .containsExactly("first", "response");
        var memory = result.items().getFirst();
        assertThat(memory.excerpt()).isEqualTo("你好[剧透]");
        assertThat(memory.daysAgo()).isEqualTo(365);
        assertThat(memory.url()).isEqualTo("/test#halo-comment=first");
        assertThat(result.items().getLast().url()).isEqualTo("/test#halo-comment=parent&reply=response");
        assertThat(result.items().getLast().yearsAgo()).isEqualTo(2);
    }

    @Test
    void skipsInaccessibleOrUnpublishedSubjectsAndInvalidLinks() {
        var article = post();
        seed(List.of(comment("one", "2025-12-15T01:00:00Z")), List.of(), article);
        article.getSpec().setVisible(Post.VisibleEnum.PRIVATE);
        assertThat(service.list(reader, today, zone).block().items()).isEmpty();
        article.getSpec().setVisible(Post.VisibleEnum.PUBLIC);
        article.getMetadata().setLabels(Map.of());
        assertThat(service.list(reader, today, zone).block().items()).isEmpty();
        article.getMetadata().setLabels(Map.of(Post.PUBLISHED_LABEL, "true"));
        article.getStatus().setPermalink("javascript:void(0)");
        assertThat(service.list(reader, today, zone).block().items()).isEmpty();
    }

    @Test
    void onlyMatchesLeapDaysExactlyAndLimitsTheNewestItems() {
        var comments = IntStream.range(0, 12)
            .mapToObj(i -> comment("c" + i, "2024-02-29T00:%02d:00Z".formatted(i))).toList();
        seed(comments, List.of(), post());
        assertThat(service.list(reader, LocalDate.of(2025, 2, 28), zone).block().items()).isEmpty();
        var result = service.list(reader, LocalDate.of(2028, 2, 29), zone).block();
        assertThat(result.items()).hasSize(10);
        assertThat(result.items().getFirst().id()).isEqualTo("c11");
        assertThat(result.items().getFirst().daysAgo()).isEqualTo(1461);
    }

    @Test
    void includesPublishedSinglePagesAndTruncatesWithoutSplittingEmoji() {
        var page = new SinglePage();
        page.setMetadata(metadata("note"));
        page.getMetadata().setLabels(Map.of(SinglePage.PUBLISHED_LABEL, "true"));
        page.setSpec(new SinglePage.SinglePageSpec());
        page.getSpec().setTitle("留言板");
        page.getSpec().setDeleted(false);
        page.getSpec().setVisible(Post.VisibleEnum.PUBLIC);
        page.setStatus(new SinglePage.SinglePageStatus());
        page.getStatus().setPermalink("/guestbook");
        var item = comment("note-comment", "2025-12-15T00:00:00Z");
        item.getSpec().setSubjectRef(Ref.of(page));
        item.getSpec().setContent("🌙".repeat(150));
        seed(List.of(item), List.of(), post());
        when(client.listAll(eq(SinglePage.class), any(ListOptions.class), any(Sort.class)))
            .thenReturn(Flux.just(page));
        var memory = service.list(reader, today, zone).block().items().getFirst();
        assertThat(memory.excerpt()).isEqualTo("🌙".repeat(120) + "…");
        assertThat(memory.url()).isEqualTo("/guestbook#halo-comment=note-comment");
    }

    private void seed(List<Comment> comments, List<Reply> replies, Post article) {
        when(client.listAll(eq(Comment.class), any(ListOptions.class), any(Sort.class)))
            .thenReturn(Flux.fromIterable(comments));
        when(client.listAll(eq(Reply.class), any(ListOptions.class), any(Sort.class)))
            .thenReturn(Flux.fromIterable(replies));
        when(client.listAll(eq(Post.class), any(ListOptions.class), any(Sort.class)))
            .thenReturn(Flux.just(article));
    }

    private Comment comment(String name, String time) {
        var comment = new Comment();
        comment.setMetadata(metadata(name));
        var spec = new Comment.CommentSpec();
        spec.setCreationTime(Instant.parse(time));
        spec.setSubjectRef(Ref.of(post()));
        spec.setOwner(owner());
        spec.setApproved(true);
        spec.setContent("评论");
        comment.setSpec(spec);
        return comment;
    }

    private Reply reply(String name, String parent) {
        var reply = new Reply();
        reply.setMetadata(metadata(name));
        var spec = new Reply.ReplySpec();
        spec.setCommentName(parent);
        spec.setCreationTime(Instant.parse("2024-12-15T01:00:00Z"));
        spec.setOwner(owner());
        spec.setApproved(true);
        spec.setContent("回复");
        reply.setSpec(spec);
        return reply;
    }

    private Post post() {
        var post = new Post();
        post.setMetadata(metadata("article"));
        post.getMetadata().setLabels(Map.of(Post.PUBLISHED_LABEL, "true"));
        post.setSpec(new Post.PostSpec());
        post.getSpec().setTitle("文章");
        post.getSpec().setDeleted(false);
        post.getSpec().setVisible(Post.VisibleEnum.PUBLIC);
        post.setStatus(new Post.PostStatus());
        post.getStatus().setPermalink("/test#part");
        return post;
    }

    private Metadata metadata(String name) {
        var metadata = new Metadata();
        metadata.setName(name);
        return metadata;
    }

    private Comment.CommentOwner owner() {
        var owner = new Comment.CommentOwner();
        owner.setKind(User.KIND);
        owner.setName("reader");
        return owner;
    }
}
