package com.xhhao.comment.widget.comment;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import reactor.core.publisher.Mono;
import run.halo.app.content.comment.CommentSubject;
import run.halo.app.core.extension.content.Post;
import run.halo.app.core.extension.content.SinglePage;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.app.extension.Ref;
import run.halo.app.plugin.extensionpoint.ExtensionGetter;

@Component
class CommentNextFeaturedSubjectResolver {

    private static final String CONTENT_GROUP = "content.halo.run";

    private final ReactiveExtensionClient client;

    private final ExtensionGetter extensionGetter;

    @Autowired
    CommentNextFeaturedSubjectResolver(ReactiveExtensionClient client,
        ObjectProvider<ExtensionGetter> extensionGetterProvider) {
        this(client, extensionGetterProvider == null ? null
            : extensionGetterProvider.getIfAvailable());
    }

    CommentNextFeaturedSubjectResolver(ReactiveExtensionClient client,
        ExtensionGetter extensionGetter) {
        this.client = client;
        this.extensionGetter = extensionGetter;
    }

    Mono<ResolvedSubject> resolve(Ref subjectRef) {
        if (subjectRef == null || !StringUtils.hasText(subjectRef.getName())) {
            return Mono.empty();
        }

        Mono<ResolvedSubject> fromExtension = extensionGetter == null
            ? Mono.empty()
            : resolveFromCommentSubject(subjectRef);

        return fromExtension
            .flatMap(resolved -> resolved.isComplete()
                ? Mono.just(resolved)
                : resolveFallback(subjectRef)
                    .map(fallback -> resolved.mergeWith(fallback))
                    .defaultIfEmpty(resolved))
            .switchIfEmpty(Mono.defer(() -> resolveFallback(subjectRef)))
            .filter(ResolvedSubject::hasAnyValue);
    }

    static String buildCommentUrl(String subjectUrl, String targetType, String name,
        String parentName) {
        var safeSubjectUrl = safeUrl(subjectUrl);
        if (!StringUtils.hasText(safeSubjectUrl) || !StringUtils.hasText(name)) {
            return safeSubjectUrl;
        }

        var hashIndex = safeSubjectUrl.indexOf('#');
        var baseUrl = hashIndex >= 0 ? safeSubjectUrl.substring(0, hashIndex) : safeSubjectUrl;
        if (!StringUtils.hasText(baseUrl)) {
            return "";
        }

        if ("reply".equalsIgnoreCase(targetType) && StringUtils.hasText(parentName)) {
            return baseUrl + "#halo-comment=" + encodeQueryComponent(parentName)
                + "&reply=" + encodeQueryComponent(name);
        }
        return baseUrl + "#halo-comment=" + encodeQueryComponent(name);
    }

    static String safeUrl(String rawUrl) {
        if (!StringUtils.hasText(rawUrl)) {
            return "";
        }
        var url = rawUrl.strip();
        if (url.startsWith("/") && !url.startsWith("//")) {
            return url;
        }
        try {
            var uri = URI.create(url);
            var scheme = uri.getScheme();
            if (scheme != null) {
                var normalized = scheme.toLowerCase(Locale.ROOT);
                if ("http".equals(normalized) || "https".equals(normalized)) {
                    return url;
                }
            }
        } catch (IllegalArgumentException ignored) {
            return "";
        }
        return "";
    }

    private Mono<ResolvedSubject> resolveFromCommentSubject(Ref subjectRef) {
        return extensionGetter.getEnabledExtensions(CommentSubject.class)
            .map(subject -> (CommentSubject<?>) subject)
            .filter(subject -> {
                try {
                    return subject.supports(subjectRef);
                } catch (RuntimeException ignored) {
                    return false;
                }
            })
            .next()
            .flatMap(subject -> subject.getSubjectDisplay(subjectRef.getName()))
            .map(display -> new ResolvedSubject(
                safeText(display.title()),
                safeUrl(display.url()),
                safeText(display.kindName())
            ))
            .filter(ResolvedSubject::hasAnyValue)
            .onErrorResume(ignored -> Mono.empty());
    }

    private Mono<ResolvedSubject> resolveFallback(Ref subjectRef) {
        if (!CONTENT_GROUP.equals(subjectRef.getGroup())) {
            return Mono.empty();
        }
        if ("Post".equalsIgnoreCase(subjectRef.getKind())) {
            return client.fetch(Post.class, subjectRef.getName())
                .map(post -> new ResolvedSubject(
                    safeText(post.getSpec() == null ? null : post.getSpec().getTitle()),
                    safeUrl(post.getStatus() == null ? null : post.getStatus().getPermalink()),
                    "文章"
                ))
                .onErrorResume(ignored -> Mono.empty());
        }
        if ("SinglePage".equalsIgnoreCase(subjectRef.getKind())) {
            return client.fetch(SinglePage.class, subjectRef.getName())
                .map(page -> new ResolvedSubject(
                    safeText(page.getSpec() == null ? null : page.getSpec().getTitle()),
                    safeUrl(page.getStatus() == null ? null : page.getStatus().getPermalink()),
                    "页面"
                ))
                .onErrorResume(ignored -> Mono.empty());
        }
        return Mono.empty();
    }

    private static String encodeQueryComponent(String value) {
        return URLEncoder.encode(value.strip(), StandardCharsets.UTF_8).replace("+", "%20");
    }

    private static String safeText(String value) {
        return StringUtils.hasText(value) ? value.strip() : "";
    }

    record ResolvedSubject(String title, String url, String kindName) {

        boolean hasAnyValue() {
            return StringUtils.hasText(title) || StringUtils.hasText(url);
        }

        boolean isComplete() {
            return StringUtils.hasText(title) && StringUtils.hasText(url);
        }

        ResolvedSubject mergeWith(ResolvedSubject fallback) {
            return new ResolvedSubject(
                StringUtils.hasText(title) ? title : fallback.title(),
                StringUtils.hasText(url) ? url : fallback.url(),
                StringUtils.hasText(kindName) ? kindName : fallback.kindName()
            );
        }
    }
}
