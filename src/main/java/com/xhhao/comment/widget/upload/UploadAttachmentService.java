// Adapted from halo-dev/plugin-comment-widget v3.5.1 (GPL-3.0).
package com.xhhao.comment.widget.upload;

import static com.xhhao.comment.widget.upload.CommentUpload.State.*;
import static com.xhhao.comment.widget.upload.UploadLifecycleService.*;

import java.util.function.Consumer;
import org.springframework.http.HttpStatus;
import run.halo.app.core.extension.attachment.Attachment;
import run.halo.app.extension.ExtensionClient;
import run.halo.app.extension.MetadataUtil;

/** Tracks stored attachments, compacts completed upload records. */
final class UploadAttachmentService {

    private final ExtensionClient client;

    UploadAttachmentService(ExtensionClient client) {
        this.client = client;
    }

    private CommentUpload getUpload(String id) {
        return client
            .fetch(CommentUpload.class, id)
            .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Upload not found"));
    }

    public void attached(String id, Attachment attachment) {
        UploadRetries.run(5, () -> attachOnce(id, attachment));
    }

    public void uploaded(String id, Attachment attachment, String url) {
        var upload = getUpload(id);
        if (upload.getSpec().getState() != UPLOADING && upload.getSpec().getState() != TEMPORARY) {
            return;
        }
        upload.getSpec().setAttachmentName(attachment.getMetadata().getName());
        upload.getSpec().setUrl(url);
        upload.getSpec().setState(TEMPORARY);
        client.update(upload);
        updateAttachment(attachment.getMetadata().getName(), latest -> {
            MetadataUtil.nullSafeAnnotations(latest).put(UploadMetadata.URL, url);
            MetadataUtil.nullSafeLabels(latest).put(
                UploadMetadata.URL_KEY,
                UploadMetadata.urlKey(url)
            );
        });
    }

    public void updateAttachment(String name, Consumer<Attachment> change) {
        UploadRetries.run(4, () -> {
            var attachment = client.fetch(Attachment.class, name).orElseThrow();
            change.accept(attachment);
            client.update(attachment);
        });
    }

    public void compact(CommentUpload upload) {
        var spec = upload.getSpec();
        if (spec.getSubmissionId() != null) {
            var submission = client.fetch(CommentSubmission.class, spec.getSubmissionId());
            if (
                submission.isPresent() &&
                submission.get().getSpec().getState() != CommentSubmission.State.BOUND
            ) {
                return;
            }
        }
        var found = client.fetch(Attachment.class, spec.getAttachmentName());
        if (found.isEmpty()) {
            client.delete(upload);
            return;
        }
        if (
            !upload
                .getMetadata()
                .getName()
                .equals(UploadMetadata.label(found.get(), CommentUpload.LABEL))
        ) {
            throw new IllegalStateException("Attachment ownership marker mismatch");
        }
        updateAttachment(spec.getAttachmentName(), attachment -> {
            var annotations = MetadataUtil.nullSafeAnnotations(attachment);
            annotations.put(UploadMetadata.URL, spec.getUrl());
            if (spec.isRetained() || spec.getTargetName() != null) {
                annotations.put(UploadMetadata.RETAINED, "true");
            }
            if (spec.getTargetName() != null) {
                annotations.put(UploadMetadata.TARGET_KIND, spec.getTargetKind());
                annotations.put(UploadMetadata.TARGET_NAME, spec.getTargetName());
                MetadataUtil.nullSafeLabels(attachment).put(
                    UploadMetadata.TARGET_KEY,
                    UploadMetadata.key(spec.getTargetKind() + "/" + spec.getTargetName())
                );
            }
            MetadataUtil.nullSafeLabels(attachment).put(
                UploadMetadata.URL_KEY,
                UploadMetadata.urlKey(spec.getUrl())
            );
        });
        client.delete(upload);
    }

    private void attachOnce(String id, Attachment attachment) {
        var upload = getUpload(id);
        String existingName = upload.getSpec().getAttachmentName();
        if (existingName != null) {
            if (!attachment.getMetadata().getName().equals(existingName)) {
                throw new IllegalStateException("Upload already has an attachment");
            }
            return;
        }
        upload.getSpec().setAttachmentName(attachment.getMetadata().getName());
        client.update(upload);
    }
}
