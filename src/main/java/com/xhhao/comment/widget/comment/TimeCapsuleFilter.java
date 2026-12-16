package com.xhhao.comment.widget.comment;

import static com.xhhao.comment.widget.comment.CommentNextCommentAnnotations.CAPSULE_OPEN_AT;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.xhhao.comment.widget.SettingConfigGetter;
import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.reactivestreams.Publisher;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.core.io.buffer.DataBufferUtils;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpResponseDecorator;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.util.retry.Retry;
import run.halo.app.core.extension.content.Comment;
import run.halo.app.extension.ExtensionUtil;
import run.halo.app.extension.MetadataUtil;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.app.security.AfterSecurityWebFilter;

/** Keep Halo's normal comment creation, validation, moderation and upload handling. */
@Slf4j
@Component
@RequiredArgsConstructor
class TimeCapsuleFilter implements AfterSecurityWebFilter {
    static final String OPEN_AT_HEADER = "X-Comment-Next-Open-At";
    private static final String COMMENTS_PATH = "/apis/api.halo.run/v1alpha1/comments";
    private final SettingConfigGetter settings;
    private final ReactiveExtensionClient client;
    private final ObjectMapper mapper = new ObjectMapper();

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
        var request = exchange.getRequest();
        var values = request.getHeaders().get(OPEN_AT_HEADER);
        if (request.getMethod() != HttpMethod.POST || values == null) {
            return chain.filter(exchange);
        }
        if (values.size() != 1
            || !COMMENTS_PATH.equals(request.getPath().pathWithinApplication().value())) {
            return Mono.error(new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "只有主评论可以设置开启时间"));
        }
        Instant openAt;
        try {
            openAt = Instant.parse(values.getFirst());
        } catch (DateTimeParseException invalid) {
            return Mono.error(new ResponseStatusException(HttpStatus.BAD_REQUEST, "无效的开启时间"));
        }
        var delay = Duration.between(Instant.now(), openAt);
        if (delay.compareTo(Duration.ofMinutes(1)) < 0 || delay.compareTo(Duration.ofDays(365)) > 0) {
            return Mono.error(new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "请选择 1 分钟至 365 天内的开启时间"));
        }

        return settings.getBasicConfig().filter(SettingConfigGetter.BasicConfig::isEnableTimeCapsule)
            .switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.FORBIDDEN, "未启用时光胶囊")))
            .flatMap(config -> CommentNextRequestBody.read(exchange))
            .flatMap(bytes -> {
                if (!isHidden(bytes)) {
                    return Mono.error(new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "时光胶囊必须先以私密评论保存"));
                }
                var replay = CommentNextRequestBody.replay(exchange, bytes);
                return chain.filter(replay.mutate().response(decorate(exchange, openAt)).build());
            });
    }

    private boolean isHidden(byte[] body) {
        try {
            return mapper.readTree(body).path("hidden").booleanValue();
        } catch (IOException malformed) {
            return false;
        }
    }

    private ServerHttpResponseDecorator decorate(ServerWebExchange exchange, Instant openAt) {
        return new ServerHttpResponseDecorator(exchange.getResponse()) {
            @Override
            public Mono<Void> writeWith(Publisher<? extends DataBuffer> body) {
                if (getStatusCode() != HttpStatus.OK) {
                    return super.writeWith(body);
                }
                return DataBufferUtils.join(body, 2 * CommentNextRequestBody.MAX_BYTES)
                    .map(buffer -> {
                        try {
                            var bytes = new byte[buffer.readableByteCount()];
                            buffer.read(bytes);
                            return bytes;
                        } finally {
                            DataBufferUtils.release(buffer);
                        }
                    })
                    .flatMap(bytes -> schedule(bytes, openAt))
                    .flatMap(bytes -> {
                        getHeaders().setContentLength(bytes.length);
                        return super.writeWith(Mono.just(bufferFactory().wrap(bytes)));
                    });
            }

            @Override
            public Mono<Void> writeAndFlushWith(
                Publisher<? extends Publisher<? extends DataBuffer>> body) {
                return writeWith(Flux.from(body).concatMap(part -> part));
            }
        };
    }

    // Only the resource name returned by Halo is authoritative. Never accept a name from
    // the caller or infer a schedule from an ordinary private comment's text.
    private Mono<byte[]> schedule(byte[] body, Instant openAt) {
        return Mono.fromCallable(() -> mapper.readTree(body))
            .filter(node -> "Comment".equals(node.path("kind").asText())
                && node.path("spec").path("hidden").booleanValue())
            .filter(node -> !node.path("metadata").path("name").asText("").isBlank())
            .flatMap(node -> {
                var metadata = (ObjectNode) node.get("metadata");
                return save(metadata.get("name").asText(), openAt).map(saved -> {
                    var annotations = metadata.get("annotations") instanceof ObjectNode existing
                        ? existing : metadata.putObject("annotations");
                    annotations.put(CAPSULE_OPEN_AT, openAt.toString());
                    return node;
                });
            })
            .flatMap(node -> Mono.fromCallable(() -> mapper.writeValueAsBytes(node)))
            .switchIfEmpty(Mono.error(new IllegalStateException("Missing created comment")))
            .onErrorResume(error -> {
                // The comment already exists. Return the unconfirmed private comment so
                // the widget can warn the author without submitting it a second time.
                log.warn("Unable to confirm time capsule schedule ({})",
                    error.getClass().getSimpleName());
                return Mono.just(body);
            });
    }

    private Mono<Comment> save(String name, Instant openAt) {
        return Mono.defer(() -> client.fetch(Comment.class, name))
            .filter(comment -> !ExtensionUtil.isDeleted(comment) && comment.getSpec() != null
                && Boolean.TRUE.equals(comment.getSpec().getHidden()))
            .flatMap(comment -> {
                var annotations = new HashMap<>(MetadataUtil.nullSafeAnnotations(comment));
                if (annotations.putIfAbsent(CAPSULE_OPEN_AT, openAt.toString()) != null) {
                    return Mono.empty();
                }
                comment.getMetadata().setAnnotations(annotations);
                return client.update(comment);
            })
            .retryWhen(Retry.max(3).filter(OptimisticLockingFailureException.class::isInstance));
    }
}
