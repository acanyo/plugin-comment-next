// Adapted from halo-dev/plugin-comment-widget v3.5.1 (GPL-3.0).
package com.xhhao.comment.widget.upload;

import static com.xhhao.comment.widget.upload.CommentUpload.State.*;
import static com.xhhao.comment.widget.upload.UploadLifecycleService.*;

import java.util.function.Function;
import org.springframework.data.domain.Sort;
import java.util.Optional;
import run.halo.app.extension.ExtensionUtil;
import run.halo.app.extension.ListOptions;
import run.halo.app.extension.index.query.Queries;
import run.halo.app.core.extension.content.Comment;
import run.halo.app.core.extension.content.Reply;
import run.halo.app.extension.Extension;
import run.halo.app.extension.ExtensionClient;
import run.halo.app.extension.PageRequestImpl;

/** Checks live content only when a marked temporary attachment is due for collection. */
final class UploadTargetReferences {

    private final ExtensionClient client;

    UploadTargetReferences(ExtensionClient client) {
        this.client = client;
    }

    public Optional<String> targetContent(String kind, String name) {
        if ("Comment".equals(kind)) {
            return client
                .fetch(Comment.class, name)
                .filter(c -> c.getMetadata().getDeletionTimestamp() == null)
                .map(c -> c.getSpec().getContent());
        }
        if ("Reply".equals(kind)) {
            return client
                .fetch(Reply.class, name)
                .filter(c -> c.getMetadata().getDeletionTimestamp() == null)
                .map(c -> c.getSpec().getContent());
        }
        return Optional.empty();
    }

    public boolean referencedElsewhere(String url) {
        String key = UploadMetadata.urlKey(url);
        return contains(Comment.class, key, comment -> comment.getSpec().getContent())
            || contains(Reply.class, key, reply -> reply.getSpec().getContent());
    }

    private <E extends Extension> boolean contains(Class<E> type, String key, Function<E, String> content) {
        String after = null;
        var page = PageRequestImpl.ofSize(100).withSort(Sort.by("metadata.name"));
        while (true) {
            var options = ListOptions.builder().andQuery(ExtensionUtil.notDeleting());
            if (after != null) options.andQuery(Queries.greaterThan("metadata.name", after));
            var rows = client.listBy(type, options.build(), page).getItems();
            for (var row : rows) {
                // Compare the path as Halo can render the same attachment with an absolute URL.
                if (UploadReferences.images(content.apply(row)).stream()
                    .anyMatch(url -> UploadMetadata.urlKey(url).equals(key))) return true;
                after = row.getMetadata().getName();
            }
            if (rows.size() < 100) return false;
        }
    }
}
