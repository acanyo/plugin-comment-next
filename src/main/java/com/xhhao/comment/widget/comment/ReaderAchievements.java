package com.xhhao.comment.widget.comment;

import static run.halo.app.extension.index.query.Queries.equal;
import static run.halo.app.extension.index.query.Queries.in;

import com.xhhao.comment.widget.badge.CommentNextBadgeIdentity;
import com.xhhao.comment.widget.badge.CommentNextBadgeProfileService;
import com.xhhao.comment.widget.interaction.CommentNextReaction;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.User;
import run.halo.app.core.extension.content.Comment;
import run.halo.app.extension.ExtensionUtil;
import run.halo.app.extension.ListOptions;
import run.halo.app.extension.ReactiveExtensionClient;

/** Derive progress from the reader's currently visible entries, including historical activity. */
@Service
@RequiredArgsConstructor
class ReaderAchievements {
    private static final int SEATS = 10;
    private static final int RESPONSES = 20;
    private final ReaderHistory history;
    private final ReactiveExtensionClient client;
    private final CommentNextBadgeProfileService profiles;

    Mono<Response> list(CommentNextBadgeIdentity reader, Instant now, ZoneId zone) {
        var name = client.fetch(User.class, reader.identity())
            .filter(user -> user.getSpec() != null && StringUtils.hasText(user.getSpec().getDisplayName()))
            .map(user -> user.getSpec().getDisplayName()).defaultIfEmpty("读者");
        var items = history.visits(reader.identity(), instant -> !instant.isAfter(now))
            .collect(Stats::new, (stats, visit) -> stats.include(visit, zone))
            .flatMap(stats -> Mono.zip(firstSeats(stats), mostReactions(stats))
                .map(data -> stats.progress(now.atZone(zone).toLocalDate(), data.getT1(), data.getT2())));
        return Mono.zip(name, profiles.fetchSnapshot(reader), items)
            .map(data -> new Response(true, reader.profileName(), data.getT1(),
                data.getT2().badges(), data.getT3()));
    }

    private Mono<Long> firstSeats(Stats stats) {
        // Query just the first public ID per article using the same ordering as the comment list.
        return Flux.fromIterable(stats.articlesWithComments)
            .flatMap(key -> {
                var options = ListOptions.builder().andQuery(ExtensionUtil.notDeleting())
                    .andQuery(equal("spec.approved", true))
                    .andQuery(equal("spec.hidden", false))
                    .andQuery(equal("spec.subjectRef", key)).build();
                return client.listTopNames(Comment.class, options,
                    CommentNextCommentService.firstCommentSort(), 1).next();
            }, 6)
            .filter(stats.comments::contains)
            .take(SEATS).count();
    }

    private Mono<Long> mostReactions(Stats stats) {
        return Flux.concat(reactions(stats.comments, CommentNextReaction.TargetType.COMMENT),
                reactions(stats.replies, CommentNextReaction.TargetType.REPLY))
            .takeUntil(count -> count >= RESPONSES)
            .reduce(0L, Math::max);
    }

    private Flux<Long> reactions(Set<String> targets, CommentNextReaction.TargetType type) {
        return Flux.fromIterable(targets).buffer(ReaderHistory.BATCH).concatMap(ids -> {
            var options = ListOptions.builder().andQuery(ExtensionUtil.notDeleting())
                .andQuery(equal("spec.targetType", type.name()))
                .andQuery(in("spec.targetKey", new ArrayList<Object>(ids))).build();
            return client.listAll(CommentNextReaction.class, options, Sort.by("metadata.name"))
                .filter(item -> !ExtensionUtil.isDeleted(item))
                .mapNotNull(CommentNextReaction::getSpec)
                .filter(spec -> type.name().equals(spec.getTargetType())
                    && targets.contains(spec.getTargetKey()))
                .collect(() -> new HashMap<String, Long>(),
                    (counts, spec) -> counts.merge(spec.getTargetKey(), 1L, Long::sum))
                .map(counts -> counts.values().stream().mapToLong(Long::longValue).max().orElse(0));
        });
    }

    private static class Stats {
        final Set<String> articles = new HashSet<>();
        final Set<String> articlesWithComments = new HashSet<>();
        final Set<String> comments = new HashSet<>();
        final Set<String> replies = new HashSet<>();
        LocalDate first;
        int featured;
        boolean night;
        boolean oldPost;

        void include(ReaderHistory.Visit visit, ZoneId zone) {
            var entry = visit.entry();
            var at = entry.at().atZone(zone);
            var day = at.toLocalDate();
            if (first == null || day.isBefore(first)) {
                first = day;
            }
            night |= at.getHour() < 5;
            if (entry.featured()) {
                featured++;
            }
            if (entry.parent() == null) {
                comments.add(entry.id());
            } else {
                replies.add(entry.id());
            }
            if (entry.post()) {
                var key = Comment.toSubjectRefKey(entry.ref());
                articles.add(key);
                if (entry.parent() == null) {
                    articlesWithComments.add(key);
                }
                if (visit.published() != null) {
                    oldPost |= !at.isBefore(visit.published().atZone(zone).plusYears(1));
                }
            }
        }

        List<Achievement> progress(LocalDate today, long seats, long responses) {
            var elapsed = first == null ? 0 : ChronoUnit.DAYS.between(first, today);
            var year = first == null ? 365 : ChronoUnit.DAYS.between(first, first.plusYears(1));
            return List.of(
                item("first-comment", "初来乍到", "第一次发表公开评论或回复",
                    first == null ? 0 : 1, 1, "条"),
                item("first-seat", "沙发收藏家", "在 10 篇文章下留下第一条公开主评论",
                    seats, SEATS, "次"),
                item("night-owl", "深夜诗人", "在凌晨 0 点至 5 点前留言", night ? 1 : 0, 1, "次"),
                item("archaeologist", "考古学家", "在发布已满一年的文章下留言",
                    oldPost ? 1 : 0, 1, "次"),
                item("resonance", "灵魂共鸣", "单条评论或回复获得 20 个表情回应",
                    responses, RESPONSES, "个"),
                item("old-friend", "老朋友", "距离首次公开留言满一年", elapsed, year, "天"),
                item("explorer", "雨露均沾", "参与 30 篇不同文章的讨论", articles.size(), 30, "篇"),
                item("favorite", "被偏爱的人", "有 5 条评论或回复被精选", featured, 5, "条")
            );
        }

        private Achievement item(String id, String label, String description,
            long progress, long target, String unit) {
            return new Achievement(id, label, description, Math.min(progress, target),
                target, unit, progress >= target);
        }
    }

    record Achievement(String id, String label, String description,
                       long progress, long target, String unit, boolean unlocked) {
    }

    record Response(boolean enabled, String readerKey, String displayName,
                    List<CommentNextBadge> badges, List<Achievement> items) {
    }
}
