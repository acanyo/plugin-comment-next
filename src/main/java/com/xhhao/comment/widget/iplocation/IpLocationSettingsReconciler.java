package com.xhhao.comment.widget.iplocation;

import com.xhhao.comment.utils.JsonUtils;
import com.xhhao.comment.widget.SettingConfigGetter.IpLocationConfig;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import run.halo.app.extension.ConfigMap;
import run.halo.app.extension.ExtensionClient;
import run.halo.app.extension.controller.Controller;
import run.halo.app.extension.controller.ControllerBuilder;
import run.halo.app.extension.controller.Reconciler;
import run.halo.app.plugin.PluginContext;

@Component
@RequiredArgsConstructor
class IpLocationSettingsReconciler implements Reconciler<Reconciler.Request> {
    private final ExtensionClient client;
    private final PluginContext context;
    private final CommentNextIpLocationBackfill backfill;
    private String previous;

    @Override
    public Result reconcile(Request request) {
        if (!context.getConfigMapName().equals(request.name())) return Result.doNotRetry();
        var value = client.fetch(ConfigMap.class, request.name())
            .filter(map -> map.getData() != null).map(map -> map.getData().get("ipLocation")).orElse("{}");
        if (value.equals(previous)) return Result.doNotRetry();
        try {
            var config = JsonUtils.createObjectMapper().readValue(value, IpLocationConfig.class);
            if (config.isEnabled() && config.isOfflineLookupEnabled())
                backfill.startOffline().block();
            previous = value;
        } catch (com.fasterxml.jackson.core.JsonProcessingException ignored) {
            return Result.doNotRetry();
        }
        return Result.doNotRetry();
    }

    @Override
    public Controller setupWith(ControllerBuilder builder) {
        return builder.extension(new ConfigMap()).syncAllOnStart(true).build();
    }
}
