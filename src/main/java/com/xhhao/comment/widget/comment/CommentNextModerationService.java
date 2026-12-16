package com.xhhao.comment.widget.comment;

import com.xhhao.comment.widget.SettingConfigGetter;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.content.Comment;
import run.halo.app.core.extension.content.Reply;
import run.halo.app.extension.AbstractExtension;
import run.halo.app.extension.MetadataUtil;
import run.halo.app.extension.ReactiveExtensionClient;

@Service
@RequiredArgsConstructor
class CommentNextModerationService {

    private static final int DEFAULT_PRIORITY = 0;

    private static final Set<String> STAMPS =
        Set.of("朕已阅", "说到心坎了", "感谢投喂", "神评认证", "已采纳");

    private final ReactiveExtensionClient client;

    private final SettingConfigGetter settings;

    Mono<CommentNextModerationState> updateComment(String name,
        CommentNextModerationRequest request) {
        return client.fetch(Comment.class, name)
            .switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.NOT_FOUND)))
            .flatMap(comment -> applyModeration(comment, comment.getSpec(), request))
            .map(CommentNextModerationState::from);
    }

    Mono<CommentNextModerationState> updateReply(String name,
        CommentNextModerationRequest request) {
        return client.fetch(Reply.class, name)
            .switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.NOT_FOUND)))
            .flatMap(reply -> applyModeration(reply, reply.getSpec(), request))
            .map(CommentNextModerationState::from);
    }

    private <T extends AbstractExtension> Mono<T> applyModeration(T target,
        Comment.BaseCommentSpec spec, CommentNextModerationRequest request) {
        var stamp = request.stamp() == null ? null : request.stamp().strip();
        return validateStamp(stamp).then(Mono.defer(() -> {
            applySpec(spec, request);
            if (request.featured() != null || stamp != null) {
                var annotations = new HashMap<>(MetadataUtil.nullSafeAnnotations(target));
                applyFeatured(annotations, request.featured());
                if ("".equals(stamp)) {
                    annotations.remove(CommentNextCommentAnnotations.STAMP);
                } else if (stamp != null) {
                    annotations.put(CommentNextCommentAnnotations.STAMP, stamp);
                }
                target.getMetadata().setAnnotations(annotations);
            }
            return client.update(target);
        }));
    }

    private Mono<Void> validateStamp(String stamp) {
        if (stamp == null || stamp.isEmpty() || STAMPS.contains(stamp)) {
            return Mono.empty();
        }
        if (stamp.codePointCount(0, stamp.length()) > 12
            || stamp.codePoints().anyMatch(Character::isISOControl)) {
            return Mono.error(new ResponseStatusException(HttpStatus.BAD_REQUEST, "印章名称无效"));
        }
        return settings.getReactionConfig()
            .filter(config -> config.getCustomStamps() != null
                && config.getCustomStamps().stream().anyMatch(item -> item != null
                    && item.label() != null && stamp.equals(item.label().strip())))
            .switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "请选择已有印章")))
            .then();
    }

    private void applySpec(Comment.BaseCommentSpec spec,
        CommentNextModerationRequest request) {
        if (spec == null) {
            return;
        }

        if (spec.getTop() == null) {
            spec.setTop(false);
        }
        if (spec.getPriority() == null) {
            spec.setPriority(DEFAULT_PRIORITY);
        }

        if (request.top() != null) {
            spec.setTop(request.top());
        }
        if (request.priority() != null) {
            spec.setPriority(request.priority());
        }
    }

    private void applyFeatured(Map<String, String> annotations, Boolean featured) {
        if (featured == null) {
            return;
        }

        if (Boolean.TRUE.equals(featured)) {
            annotations.put(CommentNextCommentAnnotations.FEATURED, "true");
            annotations.put(CommentNextCommentAnnotations.FEATURED_AT, Instant.now().toString());
            return;
        }

        annotations.remove(CommentNextCommentAnnotations.FEATURED);
        annotations.remove(CommentNextCommentAnnotations.FEATURED_AT);
    }
}
