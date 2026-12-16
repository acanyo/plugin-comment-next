package com.xhhao.comment.widget.comment;

import static com.xhhao.comment.widget.comment.CommentNextCommentAnnotations.CAPSULE_OPEN_AT;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import run.halo.app.core.extension.content.Comment;
import run.halo.app.extension.ExtensionClient;
import run.halo.app.extension.Metadata;
import run.halo.app.extension.controller.Reconciler;

class TimeCapsuleReconcilerTest {
    private final ExtensionClient client = mock(ExtensionClient.class);
    private final TimeCapsuleReconciler reconciler = new TimeCapsuleReconciler(client);
    private final Reconciler.Request request = new Reconciler.Request("sealed");
    private final Comment comment = new Comment();

    @BeforeEach
    void setUp() {
        comment.setMetadata(new Metadata());
        comment.getMetadata().setName(request.name());
        comment.setSpec(new Comment.CommentSpec());
        comment.getSpec().setHidden(true);
        comment.getSpec().setApproved(true);
        when(client.fetch(Comment.class, request.name())).thenReturn(Optional.of(comment));
    }

    @Test
    void neverOpensAnOrdinaryPrivateOrDeletedCommentOrAnInvalidSchedule() {
        comment.getSpec().setRaw(CAPSULE_OPEN_AT + "=" + Instant.EPOCH);
        reconciler.reconcile(request);
        comment.getMetadata().setAnnotations(Map.of(CAPSULE_OPEN_AT, "bad-date"));
        reconciler.reconcile(request);
        comment.getMetadata().setAnnotations(Map.of(CAPSULE_OPEN_AT, Instant.EPOCH.toString()));
        comment.getMetadata().setDeletionTimestamp(Instant.now());
        reconciler.reconcile(request);
        assertThat(comment.getSpec().getHidden()).isTrue();
        verify(client, never()).update(comment);
    }

    @Test
    void requeuesForTheRemainingTimeAndRespectsCancellation() {
        var due = Instant.now().plus(Duration.ofHours(2));
        comment.getMetadata().setAnnotations(Map.of(CAPSULE_OPEN_AT, due.toString()));
        var result = reconciler.reconcile(request);
        assertThat(result.reEnqueue()).isTrue();
        assertThat(result.retryAfter()).isBetween(Duration.ofMinutes(119), Duration.ofHours(2));
        comment.getMetadata().setAnnotations(Map.of());
        assertThat(reconciler.reconcile(request).reEnqueue()).isFalse();
        verify(client, never()).update(comment);
    }

    @Test
    void waitsForApprovalThenOpensOnceAndPreservesOtherAnnotations() {
        comment.getSpec().setApproved(false);
        comment.getMetadata().setAnnotations(Map.of(CAPSULE_OPEN_AT, Instant.EPOCH.toString(),
            "other", "value"));
        assertThat(reconciler.reconcile(request).reEnqueue()).isFalse();
        assertThat(comment.getSpec().getHidden()).isTrue();
        verify(client, never()).update(comment);
        comment.getSpec().setApproved(true);
        reconciler.reconcile(request);
        assertThat(comment.getSpec().getHidden()).isFalse();
        assertThat(comment.getMetadata().getAnnotations()).isEqualTo(Map.of("other", "value"));
        comment.getSpec().setHidden(true);
        reconciler.reconcile(request);
        assertThat(comment.getSpec().getHidden()).isTrue();
        verify(client).update(comment);
    }

    @Test
    void clearsTheScheduleIfOpenedManually() {
        comment.getSpec().setHidden(false);
        comment.getMetadata().setAnnotations(Map.of(CAPSULE_OPEN_AT,
            Instant.now().plusSeconds(900).toString()));
        reconciler.reconcile(request);
        assertThat(comment.getMetadata().getAnnotations()).isEmpty();
        assertThat(comment.getSpec().getHidden()).isFalse();
        verify(client).update(comment);
    }
}
