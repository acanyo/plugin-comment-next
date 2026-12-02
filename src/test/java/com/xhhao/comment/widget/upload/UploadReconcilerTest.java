package com.xhhao.comment.widget.upload;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import run.halo.app.core.extension.attachment.Attachment;
import run.halo.app.extension.ExtensionClient;
import run.halo.app.extension.Metadata;
import run.halo.app.extension.controller.Reconciler.Request;

class UploadReconcilerTest {
    private final ExtensionClient client = mock(ExtensionClient.class);
    private final UploadLifecycleService lifecycle = mock(UploadLifecycleService.class);
    private final UploadReconciler collector = new UploadReconciler(client, lifecycle);
    private final CommentUpload upload = new CommentUpload();
    private final Attachment attachment = new Attachment();

    @BeforeEach
    void prepareExpiredUpload() {
        var metadata = new Metadata();
        metadata.setName("draft");
        upload.setMetadata(metadata);
        var spec = new CommentUpload.Spec();
        spec.setState(CommentUpload.State.GC_PENDING);
        spec.setDeleteAfter(Instant.EPOCH);
        spec.setUrl("/attachments/photo.png");
        spec.setAttachmentName("image");
        upload.setSpec(spec);
        var stored = new Metadata();
        stored.setName("image");
        stored.setLabels(Map.of(CommentUpload.LABEL, "draft"));
        attachment.setMetadata(stored);
        when(client.fetch(CommentUpload.class, "draft")).thenReturn(Optional.of(upload));
        when(client.fetch(Attachment.class, "image")).thenReturn(Optional.of(attachment));
        when(lifecycle.getUpload("draft")).thenReturn(upload);
    }

    @Test
    void reclaimsOnlyAnUnreferencedMarkedAttachment() {
        collector.reconcile(new Request("draft"));
        verify(client).delete(attachment);
    }

    @Test
    void protectsImagesAlreadyReferencedByLiveContent() {
        when(lifecycle.referencedElsewhere(anyString())).thenReturn(true);
        collector.reconcile(new Request("draft"));
        verify(client, never()).delete(any(Attachment.class));
    }

    @Test
    void protectsUnknownUrlsAndForeignAttachments() {
        upload.getSpec().setUrl(null);
        collector.reconcile(new Request("draft"));
        upload.getSpec().setUrl("/attachments/photo.png");
        attachment.getMetadata().setLabels(Map.of());
        collector.reconcile(new Request("draft"));
        verify(client, never()).delete(any(Attachment.class));
    }

    @Test
    void boundUploadCanOnlyBeCompacted() {
        upload.getSpec().setState(CommentUpload.State.BOUND);
        collector.reconcile(new Request("draft"));
        verify(lifecycle).compact(upload);
        verify(client, never()).delete(any(Attachment.class));
    }
}
