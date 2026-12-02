package com.xhhao.comment.widget;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.xhhao.comment.utils.JsonUtils;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import reactor.core.publisher.Mono;
import run.halo.app.extension.ConfigMap;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.app.plugin.PluginContext;

/**
 * 手动一键将旧版本拆分的独立设置分组迁移到精简后的 7 个分组中，并清理旧键。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CommentNextSettingsMigrator {

    public record NestedSettingGroup(
        String parentGroup,
        String parentLabel,
        String childField,
        String legacyGroup,
        String legacyLabel
    ) {
    }

    public record PendingLegacyGroup(
        String legacyGroup,
        String label,
        String targetGroup,
        String targetLabel
    ) {
    }

    public record MigrationStatus(
        boolean pending,
        List<PendingLegacyGroup> legacyGroups
    ) {
    }

    public record MigrationResult(
        boolean migrated,
        int migratedCount,
        List<String> migratedLabels,
        boolean pending,
        List<PendingLegacyGroup> legacyGroups
    ) {
    }

    public static final List<NestedSettingGroup> NESTED_GROUPS = List.of(
        new NestedSettingGroup("basic", "基本设置", "editor", "editor", "编辑器"),
        new NestedSettingGroup("basic", "基本设置", "interactionPlus", "interactionPlus", "互动增强"),
        new NestedSettingGroup("avatar", "头像与资料", "qqProfile", "qqProfile", "QQ 资料"),
        new NestedSettingGroup("avatar", "头像与资料", "ipLocation", "ipLocation", "IP 属地"),
        new NestedSettingGroup("upload", "表情与图片", "emote", "emote", "表情与 Lottie"),
        new NestedSettingGroup("reaction", "互动与徽章", "badge", "badge", "徽章设置"),
        new NestedSettingGroup("reaction", "互动与徽章", "ranking", "ranking", "读者排行"),
        new NestedSettingGroup("security", "安全与风控", "emailRestriction", "emailRestriction", "评论邮箱"),
        new NestedSettingGroup("security", "安全与风控", "report", "report", "举报设置"),
        new NestedSettingGroup("ai", "AI 助手", "aiAutoReply", "aiAutoReply", "AI 自动回复"),
        new NestedSettingGroup("ai", "AI 助手", "aiReview", "aiReview", "AI 拦截")
    );

    private final ReactiveExtensionClient client;
    private final PluginContext context;
    private final ObjectMapper objectMapper = JsonUtils.createObjectMapper();

    public Mono<MigrationStatus> status() {
        return client.fetch(ConfigMap.class, context.getConfigMapName())
            .map(configMap -> inspect(configMap.getData(), objectMapper))
            .defaultIfEmpty(new MigrationStatus(false, List.of()));
    }

    public Mono<MigrationResult> migrate() {
        return client.fetch(ConfigMap.class, context.getConfigMapName())
            .flatMap(configMap -> {
                var data = configMap.getData();
                if (data == null || data.isEmpty()) {
                    return Mono.just(new MigrationResult(false, 0, List.of(), false, List.of()));
                }
                var updated = new HashMap<>(data);
                var migratedLabels = migrateData(updated, objectMapper);
                if (migratedLabels.isEmpty()) {
                    var remaining = inspect(updated, objectMapper);
                    return Mono.just(new MigrationResult(
                        false,
                        0,
                        List.of(),
                        remaining.pending(),
                        remaining.legacyGroups()
                    ));
                }
                configMap.setData(updated);
                return client.update(configMap)
                    .map(saved -> {
                        var remaining = inspect(saved.getData(), objectMapper);
                        log.info("Migrated {} legacy Comment Next settings groups: {}",
                            migratedLabels.size(), String.join(", ", migratedLabels));
                        return new MigrationResult(
                            true,
                            migratedLabels.size(),
                            migratedLabels,
                            remaining.pending(),
                            remaining.legacyGroups()
                        );
                    });
            })
            .defaultIfEmpty(new MigrationResult(false, 0, List.of(), false, List.of()));
    }

    static MigrationStatus inspect(Map<String, String> data, ObjectMapper mapper) {
        if (data == null || data.isEmpty()) {
            return new MigrationStatus(false, List.of());
        }
        var pending = new ArrayList<PendingLegacyGroup>();
        for (var mapping : NESTED_GROUPS) {
            var legacyNode = parseObject(data.get(mapping.legacyGroup()), mapper);
            if (legacyNode != null && !legacyNode.isEmpty()) {
                pending.add(new PendingLegacyGroup(
                    mapping.legacyGroup(),
                    mapping.legacyLabel(),
                    mapping.parentGroup(),
                    mapping.parentLabel()
                ));
            }
        }
        return new MigrationStatus(!pending.isEmpty(), List.copyOf(pending));
    }

    static List<String> migrateData(Map<String, String> data, ObjectMapper mapper) {
        var migratedLabels = new ArrayList<String>();
        var parsedParents = new HashMap<String, ObjectNode>();
        var dirtyParents = new HashMap<String, Boolean>();

        for (var mapping : NESTED_GROUPS) {
            var legacyRaw = data.get(mapping.legacyGroup());
            if (!StringUtils.hasText(legacyRaw)) {
                continue;
            }
            var legacyNode = parseObject(legacyRaw, mapper);
            data.remove(mapping.legacyGroup());
            if (legacyNode == null || legacyNode.isEmpty()) {
                continue;
            }
            var parentNode = parsedParents.computeIfAbsent(
                mapping.parentGroup(),
                key -> {
                    var existing = parseObject(data.get(key), mapper);
                    return existing != null ? existing : mapper.createObjectNode();
                }
            );
            parentNode.set(mapping.childField(), legacyNode.deepCopy());
            dirtyParents.put(mapping.parentGroup(), true);
            migratedLabels.add(mapping.legacyLabel());
        }

        for (var entry : dirtyParents.entrySet()) {
            if (!Boolean.TRUE.equals(entry.getValue())) {
                continue;
            }
            var parentGroup = entry.getKey();
            var parentNode = parsedParents.get(parentGroup);
            if (parentNode == null) {
                continue;
            }
            try {
                data.put(parentGroup, mapper.writeValueAsString(parentNode));
            } catch (Exception e) {
                throw new IllegalStateException("Failed to serialize migrated settings group: " + parentGroup, e);
            }
        }
        return List.copyOf(migratedLabels);
    }

    private static ObjectNode parseObject(String raw, ObjectMapper mapper) {
        if (!StringUtils.hasText(raw)) {
            return null;
        }
        try {
            JsonNode parsed = mapper.readTree(raw);
            return parsed instanceof ObjectNode objectNode ? objectNode : null;
        } catch (Exception ignored) {
            return null;
        }
    }
}
