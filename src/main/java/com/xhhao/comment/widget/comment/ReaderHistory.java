package com.xhhao.comment.widget.comment;

import static run.halo.app.core.extension.content.Comment.CommentOwner.ownerIdentity;
import static run.halo.app.extension.index.query.Queries.equal;
import static run.halo.app.extension.index.query.Queries.in;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.User;
import run.halo.app.core.extension.content.Comment;
import run.halo.app.core.extension.content.Post;
import run.halo.app.core.extension.content.Reply;
import run.halo.app.core.extension.content.SinglePage;
import run.halo.app.extension.AbstractExtension;
import run.halo.app.extension.ExtensionUtil;
import run.halo.app.extension.ListOptions;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.app.extension.Ref;

/** Only indexed, reader-owned activity. Resolve parents and subjects in bounded batches. */
@Component
@RequiredArgsConstructor
class ReaderHistory {
    static final int BATCH = 100;
    private static final Sort BY_NAME = Sort.by("metadata.name");
    private final ReactiveExtensionClient client;

    Flux<Visit> visits(String username, Predicate<Instant> include) {
        var options = ListOptions.builder()
            .andQuery(ExtensionUtil.notDeleting())
            .andQuery(equal("spec.owner", ownerIdentity(User.KIND, username)))
            .andQuery(equal("spec.approved", true))
            .andQuery(equal("spec.hidden", false)).build();
        var comments = client.listAll(Comment.class, options, BY_NAME)
            .filter(c -> owned(c, c.getSpec(), username, include))
            .map(c -> entry(c, c.getSpec(), c.getSpec().getSubjectRef(), null));
        var replies = client.listAll(Reply.class, options, BY_NAME)
            .filter(r -> owned(r, r.getSpec(), username, include))
            .filter(r -> StringUtils.hasText(r.getSpec().getCommentName()))
            .buffer(BATCH).concatMap(this::withParents);
        return Flux.concat(comments, replies)
            .filter(e -> e.ref() != null && "content.halo.run".equals(e.ref().getGroup())
                && StringUtils.hasText(e.ref().getName()))
            .buffer(BATCH).concatMap(this::withPublicSubjects);
    }

    private Flux<Entry> withParents(List<Reply> replies) {
        var names = replies.stream().map(r -> r.getSpec().getCommentName()).distinct().toList();
        return lookup(Comment.class, names).flatMapMany(parents ->
            Flux.fromIterable(replies).handle((reply, sink) -> {
                var name = reply.getSpec().getCommentName();
                var parent = parents.get(name);
                if (parent != null && visible(parent, parent.getSpec())) {
                    sink.next(entry(reply, reply.getSpec(), parent.getSpec().getSubjectRef(), name));
                }
            }));
    }

    private Flux<Visit> withPublicSubjects(List<Entry> entries) {
        var posts = lookup(Post.class, names(entries, "Post"));
        var pages = lookup(SinglePage.class, names(entries, "SinglePage"));
        return Mono.zip(posts, pages).flatMapMany(found ->
            Flux.fromIterable(entries).handle((entry, sink) -> {
                var ref = entry.ref();
                if (entry.post()) {
                    var post = found.getT1().get(ref.getName());
                    if (post != null && post.getSpec() != null && post.isPublished()
                        && Boolean.FALSE.equals(post.getSpec().getDeleted())
                        && Post.VisibleEnum.PUBLIC.equals(post.getSpec().getVisible())) {
                        sink.next(new Visit(entry, post.getSpec().getTitle(),
                            post.getStatus() == null ? null : post.getStatus().getPermalink(),
                            post.getSpec().getPublishTime()));
                    }
                } else if ("SinglePage".equals(ref.getKind())) {
                    var page = found.getT2().get(ref.getName());
                    if (page != null && page.getSpec() != null && page.isPublished()
                        && Boolean.FALSE.equals(page.getSpec().getDeleted())
                        && Post.VisibleEnum.PUBLIC.equals(page.getSpec().getVisible())) {
                        sink.next(new Visit(entry, page.getSpec().getTitle(),
                            page.getStatus() == null ? null : page.getStatus().getPermalink(),
                            page.getSpec().getPublishTime()));
                    }
                }
            }));
    }

    private List<String> names(List<Entry> entries, String kind) {
        return entries.stream().map(Entry::ref).filter(ref -> kind.equals(ref.getKind()))
            .map(Ref::getName).distinct().toList();
    }

    private <T extends AbstractExtension> Mono<Map<String, T>> lookup(Class<T> type,
        List<String> names) {
        if (names.isEmpty()) {
            return Mono.just(Map.of());
        }
        var options = ListOptions.builder().andQuery(ExtensionUtil.notDeleting())
            .andQuery(in("metadata.name", new ArrayList<Object>(names))).build();
        return client.listAll(type, options, BY_NAME)
            .filter(item -> !ExtensionUtil.isDeleted(item))
            .collectMap(item -> item.getMetadata().getName());
    }

    private boolean owned(AbstractExtension item, Comment.BaseCommentSpec spec,
        String username, Predicate<Instant> include) {
        if (!visible(item, spec) || spec.getOwner() == null
            || !User.KIND.equals(spec.getOwner().getKind())
            || !username.equals(spec.getOwner().getName())) {
            return false;
        }
        var at = time(item, spec);
        return at != null && include.test(at);
    }

    private boolean visible(AbstractExtension item, Comment.BaseCommentSpec spec) {
        return item.getMetadata() != null && !ExtensionUtil.isDeleted(item) && spec != null
            && Boolean.TRUE.equals(spec.getApproved()) && !Boolean.TRUE.equals(spec.getHidden());
    }

    private Instant time(AbstractExtension item, Comment.BaseCommentSpec spec) {
        return spec.getCreationTime() == null
            ? item.getMetadata().getCreationTimestamp() : spec.getCreationTime();
    }

    private Entry entry(AbstractExtension item, Comment.BaseCommentSpec spec, Ref ref, String parent) {
        var annotations = item.getMetadata().getAnnotations();
        var featured = annotations != null
            && Boolean.parseBoolean(annotations.get(CommentNextCommentAnnotations.FEATURED));
        return new Entry(item.getMetadata().getName(), parent, ref, time(item, spec),
            spec.getContent(), featured);
    }

    record Entry(String id, String parent, Ref ref, Instant at, String content, boolean featured) {
        boolean post() {
            return "Post".equals(ref.getKind());
        }
    }

    record Visit(Entry entry, String title, String permalink, Instant published) {
    }
}
