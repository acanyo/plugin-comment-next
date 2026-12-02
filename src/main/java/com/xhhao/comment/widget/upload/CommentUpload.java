// Adapted from halo-dev/plugin-comment-widget v3.5.1 (GPL-3.0).
package com.xhhao.comment.widget.upload;

import java.time.Instant;
import lombok.Data;
import lombok.EqualsAndHashCode;
import run.halo.app.extension.AbstractExtension;
import run.halo.app.extension.GVK;

@Data
@EqualsAndHashCode(callSuper = true)
@GVK(
    group = "commentnext.xhhao.com",
    version = "v1alpha1",
    kind = "CommentUpload",
    plural = "commentuploads",
    singular = "commentupload"
)
public class CommentUpload extends AbstractExtension {

    public static final String LABEL = "commentnext.xhhao.com/upload";
    private Spec spec;

    public enum State {
        UPLOADING,
        TEMPORARY,
        RESERVED,
        BOUND,
        GC_PENDING,
        DELETING,
        DELETED,
    }

    @Data
    public static class Spec {

        private String credentialHash;
        private String owner;
        private String creatorKey;
        private String attachmentName;
        private String url;
        private State state;
        private Instant expiresAt;
        private Instant deleteAfter;
        private String submissionId;
        private String targetKind;
        private String targetName;
        private boolean retained;
        private int attempts;
        private String lastError;
    }
}
