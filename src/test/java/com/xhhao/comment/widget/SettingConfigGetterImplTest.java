package com.xhhao.comment.widget;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.Test;
import reactor.core.publisher.Mono;
import run.halo.app.plugin.ReactiveSettingFetcher;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class SettingConfigGetterImplTest {

    private final JsonMapper jackson3 = JsonMapper.builder().build();

    @Test
    void readsConsolidatedGroupsThroughHalo227Jackson3SettingFetcher() {
        var data = Map.of(
            "basic", """
                {"size":25,"allowNotificationConfigurable":true,
                 "enableTimeCapsule":true,"enableSpoiler":true,
                 "enableOnThisDay":false,"enableReaderAchievements":false,
                 "editor":{"enableEmoji":false,"placeholder":"说点什么"},
                 "interactionPlus":{"enabled":false}}
                """,
            "avatar", """
                {"service":"gravatar","audience":"all",
                 "qqProfile":{"enabled":true,"apiUrlTemplate":"https://example.com/qq/{qq}"},
                 "ipLocation":{"enabled":true,"offlineLookupEnabled":true,"onlineLookupEnabled":false}}
                """,
            "upload", """
                {"enabled":true,"emote":{"pageSize":36,"defaultPaused":false}}
                """,
            "reaction", """
                {"enabled":true,
                 "customStamps":[{"label":"好主意","image":"/upload/stamp.png"}],
                 "badge":{"enableFirstCommentBadge":false,"adminIdentifiers":[{"username":"owner"}]},
                 "ranking":{"excludedUsers":[{"username":"bot"}]}}
                """,
            "security", """
                {"captcha":{"anonymousCommentCaptcha":true},
                 "emailRestriction":{"enabled":true,"blockExampleEmails":false,"blockedDomains":[{"domain":"mail.com"}]},
                 "report":{"enabled":true,"autoPendingThreshold":5}}
                """,
            "ai", """
                {"enabled":true,"mention":{"mentionAutoReplyEnabled":true,"replySignature":"助手签名"},
                 "aiAutoReply":{"enabled":true,"publishMode":"AUTO"},
                 "aiReview":{"enabled":true,"confidenceThreshold":0.85}}
                """,
            "aiPrompts", "{}"
        );

        // Emulate Halo 2.27's ReactiveSettingFetcher backed by Jackson 3.
        var fetcher = new ReactiveSettingFetcher() {
            @Override
            public <T> Mono<T> fetch(String group, Class<T> clazz) {
                var raw = data.get(group);
                if (raw == null) {
                    return Mono.empty();
                }
                return Mono.fromCallable(() -> jackson3.readValue(raw, clazz));
            }

            @Override
            public Mono<com.fasterxml.jackson.databind.JsonNode> get(String group) {
                return Mono.empty();
            }

            @Override
            public Mono<JsonNode> getSettingValue(String group) {
                throw new AssertionError("A host Jackson node must not cross plugin class loaders");
            }

            @Override
            public Mono<Map<String, com.fasterxml.jackson.databind.JsonNode>> getValues() {
                return Mono.just(Map.of());
            }

            @Override
            public Mono<Map<String, JsonNode>> getSettingValues() {
                return Mono.just(Map.of());
            }
        };

        var getter = new SettingConfigGetterImpl(fetcher);

        assertThat(getter.getBasicConfig().block().getSize()).isEqualTo(25);
        assertThat(getter.getBasicConfig().block().isEnableTimeCapsule()).isTrue();
        assertThat(new SettingConfigGetter.BasicConfig().isEnableTimeCapsule()).isFalse();
        assertThat(new SettingConfigGetter.BasicConfig().isEnableOnThisDay()).isTrue();
        assertThat(new SettingConfigGetter.BasicConfig().isEnableReaderAchievements()).isTrue();
        assertThat(getter.getBasicConfig().block().isEnableOnThisDay()).isFalse();
        assertThat(getter.getBasicConfig().block().isEnableReaderAchievements()).isFalse();
        assertThat(getter.getInteractionPlusConfig().block().isEnabled()).isFalse();
        assertThat(getter.getAvatarServiceConfig().block().getService()).isEqualTo("gravatar");
        assertThat(getter.getQqProfileConfig().block().isEnabled()).isTrue();
        assertThat(getter.getIpLocationConfig().block().isOfflineLookupEnabled()).isTrue();
        assertThat(getter.getUploadConfig().block().isEnabled()).isTrue();
        assertThat(getter.getEmoteConfig().block().isDefaultPaused()).isFalse();
        assertThat(getter.getReactionConfig().block().isEnabled()).isTrue();
        assertThat(getter.getReactionConfig().block().getCustomStamps()).containsExactly(
            new SettingConfigGetter.ReactionConfig.CustomStamp("好主意", "/upload/stamp.png"));
        assertThat(getter.getBadgeConfig().block().isEnableFirstCommentBadge()).isFalse();
        assertThat(getter.getBadgeConfig().block().getAdminIdentifiers()).hasSize(1);
        assertThat(getter.getRankingConfig().block().getExcludedUsers()).hasSize(1);
        assertThat(getter.getSecurityConfig().block().getCaptcha().isAnonymousCommentCaptcha()).isTrue();
        assertThat(getter.getEmailRestrictionConfig().block().isBlockExampleEmails()).isFalse();
        assertThat(getter.getEmailRestrictionConfig().block().getBlockedDomains())
            .singleElement().satisfies(entry -> assertThat(entry.domain()).isEqualTo("mail.com"));
        assertThat(getter.getReportConfig().block().getAutoPendingThreshold()).isEqualTo(5);
        assertThat(getter.getAiConfig().block().isEnabled()).isTrue();
        assertThat(getter.getAiConfig().block().getMention().getReplySignature()).isEqualTo("助手签名");
        assertThat(getter.getAiAutoReplyConfig().block().getAutoReply().getEnabled()).isTrue();
        assertThat(getter.getAiModerationConfig().block().getReview().getAutoReviewEnabled()).isTrue();
    }
}
