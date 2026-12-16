package com.xhhao.comment.widget.comment;

import com.xhhao.comment.utils.CommonUtils;
import com.xhhao.comment.widget.SettingConfigGetter;
import com.xhhao.comment.widget.badge.CommentNextBadgeIdentity;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.function.BiFunction;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.server.RouterFunction;
import org.springframework.web.reactive.function.server.RouterFunctions;
import org.springframework.web.reactive.function.server.ServerResponse;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.endpoint.CustomEndpoint;
import run.halo.app.extension.GroupVersion;
import run.halo.app.infra.AnonymousUserConst;

@Component
@RequiredArgsConstructor
class ReaderEndpoint implements CustomEndpoint {
    private final SettingConfigGetter settings;
    private final ReaderMemories memories;
    private final ReaderAchievements achievements;

    @Override
    public RouterFunction<ServerResponse> endpoint() {
        return RouterFunctions.route()
            .GET("reader-memories", request -> currentReader(this::memories))
            .GET("reader-achievements", request -> currentReader(this::achievements))
            .build();
    }

    private Mono<ServerResponse> memories(CommentNextBadgeIdentity reader,
        SettingConfigGetter.BasicConfig config) {
        var zone = ZoneId.systemDefault();
        var today = LocalDate.now(zone);
        if (!config.isEnableOnThisDay()) {
            return respond(new ReaderMemories.Response(false, "", today.toString(), List.of()));
        }
        return memories.list(reader, today, zone).flatMap(this::respond);
    }

    private Mono<ServerResponse> achievements(CommentNextBadgeIdentity reader,
        SettingConfigGetter.BasicConfig config) {
        if (!config.isEnableReaderAchievements()) {
            return respond(new ReaderAchievements.Response(false, "", "", List.of(), List.of()));
        }
        return achievements.list(reader, Instant.now(), ZoneId.systemDefault()).flatMap(this::respond);
    }

    private Mono<ServerResponse> currentReader(BiFunction<CommentNextBadgeIdentity,
        SettingConfigGetter.BasicConfig, Mono<ServerResponse>> handler) {
        return CommonUtils.getCurrentUserName()
            .filter(name -> !AnonymousUserConst.isAnonymousUser(name))
            .flatMap(name -> Mono.justOrEmpty(CommentNextBadgeIdentity.user(name)))
            .flatMap(reader -> settings.getBasicConfig().flatMap(config -> handler.apply(reader, config)))
            .switchIfEmpty(Mono.defer(() -> ServerResponse.status(HttpStatus.UNAUTHORIZED)
                .cacheControl(CacheControl.noStore()).build()));
    }

    private Mono<ServerResponse> respond(Object body) {
        return ServerResponse.ok().cacheControl(CacheControl.noStore().cachePrivate())
            .varyBy(HttpHeaders.COOKIE, HttpHeaders.AUTHORIZATION).bodyValue(body);
    }

    @Override
    public GroupVersion groupVersion() {
        return GroupVersion.parseAPIVersion("api.commentnext.xhhao.com/v1alpha1");
    }
}
