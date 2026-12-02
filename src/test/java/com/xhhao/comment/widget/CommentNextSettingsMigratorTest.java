package com.xhhao.comment.widget;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.xhhao.comment.utils.JsonUtils;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;
import reactor.core.publisher.Mono;
import run.halo.app.extension.ConfigMap;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.app.plugin.PluginContext;

class CommentNextSettingsMigratorTest {

    @Test
    @SuppressWarnings("unchecked")
    void settingsYamlHasSevenConsolidatedGroupsAndNoDuplicateIds() throws Exception {
        try (InputStream stream = getClass().getResourceAsStream("/extensions/settings.yaml")) {
            assertThat(stream).isNotNull();
            var doc = (Map<String, Object>) new Yaml().load(stream);
            var spec = (Map<String, Object>) doc.get("spec");
            var forms = (List<Map<String, Object>>) spec.get("forms");

            var groupNames = forms.stream().map(form -> (String) form.get("group")).toList();
            assertThat(groupNames).containsExactly(
                "basic", "avatar", "security", "upload", "reaction", "ai", "aiPrompts"
            );

            for (var form : forms) {
                var ids = new ArrayList<String>();
                collectIds((List<Object>) form.get("formSchema"), ids);
                assertThat(ids)
                    .as("Unique FormKit ids in group %s", form.get("group"))
                    .hasSameSizeAs(new HashSet<>(ids));
            }
        }
    }

    @Test
    void migratesLegacyGroupsIntoParentGroupsAndRemovesLegacyKeys() throws Exception {
        var client = mock(ReactiveExtensionClient.class);
        var context = mock(PluginContext.class);
        when(context.getConfigMapName()).thenReturn("plugin-comment-next-configmap");

        var configMap = new ConfigMap();
        var data = new HashMap<String, String>();
        data.put("basic", "{\"size\":25}");
        data.put("editor", "{\"enableEmoji\":false,\"placeholder\":\"说点什么\"}");
        data.put("interactionPlus", "{\"enabled\":false}");
        data.put("avatar", "{\"service\":\"gravatar\"}");
        data.put("qqProfile", "{\"enabled\":true,\"apiUrlTemplate\":\"https://example.com/qq/{qq}\"}");
        data.put("ipLocation", "{\"enabled\":true,\"offlineLookupEnabled\":true}");
        data.put("upload", "{\"enabled\":true}");
        data.put("emote", "{\"pageSize\":32}");
        data.put("reaction", "{\"enabled\":true}");
        data.put("badge", "{\"enableFirstCommentBadge\":false}");
        data.put("ranking", "{\"excludedUsers\":[{\"username\":\"admin\"}]}");
        data.put("security", "{\"captcha\":{\"anonymousCommentCaptcha\":true}}");
        data.put("emailRestriction", "{\"enabled\":true,\"blockExampleEmails\":false}");
        data.put("report", "{\"enabled\":true,\"autoPendingThreshold\":5}");
        data.put("ai", "{\"enabled\":true}");
        data.put("aiAutoReply", "{\"enabled\":true,\"publishMode\":\"AUTO\"}");
        data.put("aiReview", "{\"enabled\":true,\"confidenceThreshold\":0.85}");
        configMap.setData(data);

        when(client.fetch(ConfigMap.class, "plugin-comment-next-configmap"))
            .thenReturn(Mono.just(configMap));
        when(client.update(any(ConfigMap.class)))
            .thenAnswer(invocation -> Mono.just(invocation.getArgument(0)));

        var migrator = new CommentNextSettingsMigrator(client, context);

        var before = migrator.status().block();
        assertThat(before).isNotNull();
        assertThat(before.pending()).isTrue();
        assertThat(before.legacyGroups()).hasSize(11);

        var result = migrator.migrate().block();
        assertThat(result).isNotNull();
        assertThat(result.migrated()).isTrue();
        assertThat(result.migratedCount()).isEqualTo(11);
        assertThat(result.pending()).isFalse();
        assertThat(result.legacyGroups()).isEmpty();

        var mapper = JsonUtils.createObjectMapper();
        var saved = configMap.getData();
        assertThat(saved).containsOnlyKeys("basic", "avatar", "upload", "reaction", "security", "ai");
        assertThat(mapper.readTree(saved.get("basic")).path("size").asInt()).isEqualTo(25);
        assertThat(mapper.readTree(saved.get("basic")).path("editor").path("placeholder").asText())
            .isEqualTo("说点什么");
        assertThat(mapper.readTree(saved.get("basic")).path("interactionPlus").path("enabled").asBoolean())
            .isFalse();
        assertThat(mapper.readTree(saved.get("avatar")).path("qqProfile").path("enabled").asBoolean())
            .isTrue();
        assertThat(mapper.readTree(saved.get("avatar")).path("ipLocation").path("offlineLookupEnabled").asBoolean())
            .isTrue();
        assertThat(mapper.readTree(saved.get("upload")).path("emote").path("pageSize").asInt())
            .isEqualTo(32);
        assertThat(mapper.readTree(saved.get("reaction")).path("badge").path("enableFirstCommentBadge").asBoolean())
            .isFalse();
        assertThat(mapper.readTree(saved.get("reaction")).path("ranking").path("excludedUsers").get(0)
            .path("username").asText()).isEqualTo("admin");
        assertThat(mapper.readTree(saved.get("security")).path("emailRestriction")
            .path("blockExampleEmails").asBoolean()).isFalse();
        assertThat(mapper.readTree(saved.get("security")).path("report").path("autoPendingThreshold").asInt())
            .isEqualTo(5);
        assertThat(mapper.readTree(saved.get("ai")).path("aiAutoReply").path("publishMode").asText())
            .isEqualTo("AUTO");
        assertThat(mapper.readTree(saved.get("ai")).path("aiReview").path("confidenceThreshold").asDouble())
            .isEqualTo(0.85);
    }

    @SuppressWarnings("unchecked")
    private static void collectIds(List<Object> nodes, List<String> ids) {
        if (nodes == null) {
            return;
        }
        for (var node : nodes) {
            if (node instanceof Map<?, ?> map) {
                var id = map.get("id");
                if (id instanceof String value) {
                    ids.add(value);
                }
                if (map.get("children") instanceof List<?> children) {
                    collectIds((List<Object>) children, ids);
                }
            }
        }
    }
}
