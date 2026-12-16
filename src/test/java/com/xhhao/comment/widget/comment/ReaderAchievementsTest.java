package com.xhhao.comment.widget.comment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.xhhao.comment.widget.badge.CommentNextBadgeIdentity;
import com.xhhao.comment.widget.badge.CommentNextBadgeProfileService;
import com.xhhao.comment.widget.badge.CommentNextBadgeProfileSnapshot;
import com.xhhao.comment.widget.interaction.CommentNextReaction;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Sort;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.User;
import run.halo.app.core.extension.content.Comment;
import run.halo.app.extension.ListOptions;
import run.halo.app.extension.Metadata;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.app.extension.Ref;

class ReaderAchievementsTest {
    private final ReactiveExtensionClient client = mock(ReactiveExtensionClient.class);
    private final ReaderHistory history = mock(ReaderHistory.class);
    private final CommentNextBadgeProfileService profiles = mock(CommentNextBadgeProfileService.class);
    private final ReaderAchievements service = new ReaderAchievements(history, client, profiles);
    private final CommentNextBadgeIdentity reader = CommentNextBadgeIdentity.user("reader").orElseThrow();
    private final ZoneId zone = ZoneId.of("Asia/Shanghai");
    private final Instant now = Instant.parse("2026-12-15T08:00:00Z");
    private final CommentNextBadge badge = new CommentNextBadge("level", "常客", "level", "", "", "");

    @BeforeEach
    void setUp() {
        var user = new User();
        var spec = new User.UserSpec();
        spec.setDisplayName("青栀");
        user.setSpec(spec);
        when(client.fetch(User.class, reader.identity())).thenReturn(Mono.just(user));
        when(profiles.fetchSnapshot(reader))
            .thenReturn(Mono.just(new CommentNextBadgeProfileSnapshot(60, List.of(badge))));
        when(client.listAll(eq(CommentNextReaction.class), any(ListOptions.class), any(Sort.class)))
            .thenReturn(Flux.empty());
        seats(Flux.empty());
    }

    @Test
    void previousBadgesRemainButNeverUnlockAchievementsWithoutPublicHistory() {
        visits(Flux.empty());
        var result = service.list(reader, now, zone).block();
        assertThat(result.badges()).containsExactly(badge);
        assertThat(result.displayName()).isEqualTo("青栀");
        assertThat(result.items()).hasSize(8).allMatch(item -> !item.unlocked() && item.progress() == 0);
        verify(client, never()).listAll(eq(CommentNextReaction.class), any(), any());
    }

    @Test
    void grantsAllEightFromHistoryIncludingPublicRepliesAndPerTargetReactions() {
        visits(Flux.range(1, 30).map(i -> visit("c" + i, "post" + i, false,
            "2025-12-14T16:00:00Z", "2024-12-14T16:00:00Z", i <= 4))
            .concatWithValues(visit("reply", "post1", true,
                "2026-12-13T10:00:00Z", null, true)));
        var names = java.util.stream.IntStream.rangeClosed(1, 30)
            .mapToObj(i -> "c" + i).iterator();
        seats(Flux.defer(() -> Flux.just(names.next())));
        when(client.listAll(eq(CommentNextReaction.class), any(ListOptions.class), any(Sort.class)))
            .thenReturn(Flux.range(1, 20).map(i -> reaction("REPLY", "reply", i)));

        var items = items(now);
        assertThat(items).hasSize(8);
        assertThat(items.values()).allMatch(ReaderAchievements.Achievement::unlocked);
        assertThat(items.get("explorer").progress()).isEqualTo(30);
        assertThat(items.get("first-seat").progress()).isEqualTo(10);
        assertThat(items.get("resonance").progress()).isEqualTo(20);
        assertThat(items.get("favorite").progress()).isEqualTo(5);
    }

    @Test
    void doesNotPoolReactionsOrCountRepliesAsFirstSeatsAndUsesDistinctPosts() {
        var post = visit("a", "one", false, "2026-12-14T21:00:00Z", null, false);
        var reply = visit("b", "one", true, "2026-12-14T21:00:00Z", null, true);
        var page = visit("page", "notes", false, "2026-12-14T21:00:00Z",
            "2019-01-01T00:00:00Z", false);
        page.entry().ref().setKind("SinglePage");
        visits(Flux.just(post, reply, page));
        seats(Flux.just("earlier"));
        var removed = reaction("COMMENT", "a", 50);
        removed.getMetadata().setDeletionTimestamp(now);
        when(client.listAll(eq(CommentNextReaction.class), any(ListOptions.class), any(Sort.class)))
            .thenReturn(Flux.range(1, 19).map(i -> reaction("COMMENT", "a", i))
                .concatWithValues(removed, reaction("REPLY", "b", 20),
                    reaction("SUBJECT", "a", 21), reaction("COMMENT", "other", 22)));

        var items = items(now);
        assertThat(items.get("explorer").progress()).isOne();
        assertThat(items.get("first-seat").progress()).isZero();
        assertThat(items.get("night-owl").unlocked()).isFalse();
        assertThat(items.get("archaeologist").unlocked()).isFalse();
        assertThat(items.get("resonance").progress()).isEqualTo(19);
        assertThat(items.get("resonance").unlocked()).isFalse();
        assertThat(items.get("favorite").progress()).isOne();
        verify(client).listTopNames(eq(Comment.class), any(), any(Sort.class), eq(1));
    }

    @Test
    void calendarYearSpanningLeapDayIsNotAlways365Days() {
        visits(Flux.just(visit("c", "post", false, "2023-03-01T00:00:00Z",
            "2022-03-01T00:00:01Z", false)));
        var before = items(Instant.parse("2024-02-29T15:59:59Z"));
        assertThat(before.get("old-friend").target()).isEqualTo(366);
        assertThat(before.get("old-friend").progress()).isEqualTo(365);
        assertThat(before.get("old-friend").unlocked()).isFalse();
        assertThat(before.get("archaeologist").unlocked()).isFalse();
        assertThat(items(Instant.parse("2024-02-29T16:00:00Z")).get("old-friend").unlocked()).isTrue();
    }

    private Map<String, ReaderAchievements.Achievement> items(Instant at) {
        return service.list(reader, at, zone).block().items().stream()
            .collect(Collectors.toMap(ReaderAchievements.Achievement::id, Function.identity()));
    }

    private void visits(Flux<ReaderHistory.Visit> entries) {
        when(history.visits(eq(reader.identity()), any())).thenReturn(entries);
    }

    private void seats(Flux<String> names) {
        when(client.listTopNames(eq(Comment.class), any(), any(Sort.class), eq(1))).thenReturn(names);
    }

    private ReaderHistory.Visit visit(String id, String subject, boolean reply, String at,
        String publish, boolean featured) {
        var ref = new Ref();
        ref.setGroup("content.halo.run");
        ref.setKind("Post");
        ref.setName(subject);
        var entry = new ReaderHistory.Entry(id, reply ? "parent" : null, ref,
            Instant.parse(at), "content", featured);
        return new ReaderHistory.Visit(entry, "文章", "/article",
            publish == null ? null : Instant.parse(publish));
    }

    private CommentNextReaction reaction(String type, String target, int index) {
        var reaction = new CommentNextReaction();
        reaction.setMetadata(new Metadata());
        reaction.getMetadata().setName("reaction-" + index);
        reaction.getSpec().setTargetType(type);
        reaction.getSpec().setTargetKey(target);
        return reaction;
    }
}
