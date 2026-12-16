package com.xhhao.comment.widget.comment;

import static com.xhhao.comment.widget.comment.CommentNextCommentAnnotations.CAPSULE_OPEN_AT;
import static run.halo.app.extension.index.query.Queries.equal;

import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import run.halo.app.core.extension.content.Comment;
import run.halo.app.extension.Extension;
import run.halo.app.extension.ExtensionClient;
import run.halo.app.extension.ExtensionUtil;
import run.halo.app.extension.ListOptions;
import run.halo.app.extension.controller.Controller;
import run.halo.app.extension.controller.ControllerBuilder;
import run.halo.app.extension.controller.Reconciler;

@Slf4j
@Component
@RequiredArgsConstructor
class TimeCapsuleReconciler implements Reconciler<Reconciler.Request> {
    private final ExtensionClient client;

    @Override
    public Controller setupWith(ControllerBuilder builder) {
        return builder.extension(new Comment())
            .syncAllOnStart(true)
            .syncAllListOptions(ListOptions.builder().andQuery(equal("spec.hidden", true)).build())
            .onAddMatcher(this::hasSchedule)
            .onUpdateMatcher(this::hasSchedule)
            .onDeleteMatcher(extension -> false)
            .build();
    }

    private boolean hasSchedule(Extension extension) {
        var metadata = extension.getMetadata();
        return metadata != null && metadata.getAnnotations() != null
            && metadata.getAnnotations().get(CAPSULE_OPEN_AT) != null;
    }

    @Override
    public Result reconcile(Request request) {
        var comment = client.fetch(Comment.class, request.name()).orElse(null);
        if (comment == null || !hasSchedule(comment) || ExtensionUtil.isDeleted(comment)
            || comment.getSpec() == null) {
            return Result.doNotRetry();
        }

        var annotations = new HashMap<>(comment.getMetadata().getAnnotations());
        var spec = comment.getSpec();
        if (Boolean.TRUE.equals(spec.getHidden())) {
            Instant openAt;
            try {
                openAt = Instant.parse(annotations.get(CAPSULE_OPEN_AT));
            } catch (DateTimeParseException invalid) {
                log.warn("Ignoring invalid time capsule schedule for {}", request.name());
                return Result.doNotRetry();
            }
            var remaining = Duration.between(Instant.now(), openAt);
            if (remaining.isPositive()) {
                return Result.requeue(remaining);
            }
            // Approval will trigger reconciliation again. Never approve on the author's behalf.
            if (!Boolean.TRUE.equals(spec.getApproved())) {
                return Result.doNotRetry();
            }
            spec.setHidden(false);
        }

        // A moderator may also have opened this comment manually. Clear consumed schedules
        // in the same versioned write so that hiding it again keeps it private.
        annotations.remove(CAPSULE_OPEN_AT);
        comment.getMetadata().setAnnotations(annotations);
        client.update(comment);
        return Result.doNotRetry();
    }
}
