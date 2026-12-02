package com.xhhao.comment.widget;

import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.server.RouterFunction;
import org.springframework.web.reactive.function.server.RouterFunctions;
import org.springframework.web.reactive.function.server.ServerResponse;
import run.halo.app.core.extension.endpoint.CustomEndpoint;
import run.halo.app.extension.GroupVersion;

@Component
@RequiredArgsConstructor
public class CommentNextSettingsMigrationEndpoint implements CustomEndpoint {

    private final CommentNextSettingsMigrator migrator;

    @Override
    public RouterFunction<ServerResponse> endpoint() {
        return RouterFunctions.route()
            .GET("settings-migration", request -> migrator.status().flatMap(status ->
                ServerResponse.ok().cacheControl(CacheControl.noStore()).bodyValue(status)))
            .POST("settings-migration", request -> migrator.migrate().flatMap(result ->
                ServerResponse.ok().cacheControl(CacheControl.noStore()).bodyValue(result)))
            .build();
    }

    @Override
    public GroupVersion groupVersion() {
        return new GroupVersion("console.api.commentnext.xhhao.com", "v1alpha1");
    }
}
