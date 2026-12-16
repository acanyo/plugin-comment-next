package com.xhhao.comment.widget;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.xhhao.comment.utils.JsonUtils;
import com.xhhao.comment.widget.ai.CommentNextAiAssistantProfileResolver;
import com.xhhao.comment.widget.ai.HaloAiFoundationAvailability;
import com.xhhao.comment.widget.interactionplus.InteractionPlusAvailability;
import com.xhhao.comment.widget.style.CommentNextStyle;
import com.xhhao.comment.widget.style.CommentNextStyleStore;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.reactive.server.WebTestClient;
import org.springframework.http.codec.json.Jackson2JsonEncoder;
import org.springframework.web.reactive.function.server.HandlerStrategies;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.User;
import run.halo.app.extension.Metadata;
import run.halo.app.extension.ConfigMap;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.app.plugin.PluginContext;

class ConfigEndpointTest {

    @Test
    void publishesAvatarPoolWithoutExposingLegacyPrivateAvatarSettings() {
        var client = mock(ReactiveExtensionClient.class);
        var context = mock(PluginContext.class);
        var aiAvailability = mock(HaloAiFoundationAvailability.class);
        var interactionAvailability = mock(InteractionPlusAvailability.class);
        var styleStore = mock(CommentNextStyleStore.class);
        when(styleStore.published()).thenReturn(Mono.just(
            new CommentNextStyle("#356249", null, 12, "compact", "cards")));
        var configMap = new ConfigMap();
        configMap.setData(Map.of(
            "basic", """
                {"size":20,"editor":{"enableEmoji":false,"placeholder":"写点什么"},
                 "enableSpoiler":false,"enableDrawing":false,"enableSharePoster":false,
                 "enableTimeCapsule":true,"enableOnThisDay":false,"enableReaderAchievements":false,
                 "interactionPlus":{"enabled":true}}
                """,
            "avatar", """
                {"fallbackAvatars":[{"url":"/upload/avatar.png"}],
                 "apiKey":"private-value","provider":"legacy",
                 "qqProfile":{"apiUrlTemplate":"private-qq"},
                 "ipLocation":{"apiUrlTemplate":"private-ip"}}
                """,
            "upload", """
                {"enabled":true,"emote":{"pageSize":30}}
                """,
            "reaction", """
                {"enabled":true,
                 "customStamps":[{"label":"赞","image":"/upload/stamp.png"}],
                 "badge":{"enableFirstCommentBadge":true,"adminIdentifiers":[{"username":"secret-admin"}]},
                 "ranking":{"excludedEmails":[{"email":"private-rank@example.com"}]}}
                """,
            "security", """
                {"captcha":{"anonymousCommentCaptcha":true,"type":"RECAPTCHA",
                 "turnstile":{"siteKey":"ts-site-key","secretKey":"ts-secret","apiServer":"legacy"},
                 "recaptcha":{"siteKey":"rc-site-key","secretKey":"rc-secret",
                   "version":"V3","scoreThreshold":0.6,"action":"comment",
                   "apiServer":"https://www.google.com"}},
                 "emailRestriction":{"enabled":true,"blockedEmails":[{"email":"private-admin@example.com"}]},
                 "report":{"enabled":true,"commentEnabled":true}}
                """,
            "ai", """
                {"assistant":{"assistantUserName":"bot","showWritingButton":false},
                 "mention":{"mentionAutoReplyEnabled":true,"replySignature":"签名"},
                 "aiAutoReply":{"enabled":true},
                 "aiReview":{"enabled":true}}
                """
        ));
        var assistant = new User();
        var metadata = new Metadata();
        metadata.setName("bot");
        assistant.setMetadata(metadata);
        var spec = new User.UserSpec();
        spec.setDisplayName("拾光 bot");
        spec.setAvatar(" /upload/bot.png ");
        assistant.setSpec(spec);
        when(client.fetch(User.class, "bot")).thenReturn(Mono.just(assistant));
        when(context.getConfigMapName()).thenReturn("comment-config");
        when(client.fetch(ConfigMap.class, "comment-config")).thenReturn(Mono.just(configMap));
        when(aiAvailability.isEnabled()).thenReturn(Mono.just(false));
        when(interactionAvailability.isEnabled()).thenReturn(Mono.just(false));
        var endpoint = new ConfigEndpoint(client, context, aiAvailability,
            new CommentNextAiAssistantProfileResolver(client), interactionAvailability, styleStore);

        // Match Halo's Jackson 2 codec for plugin JsonNode responses.
        var strategies = HandlerStrategies.builder()
            .codecs(codecs -> codecs.defaultCodecs()
                .jackson2JsonEncoder(new Jackson2JsonEncoder(JsonUtils.createObjectMapper())))
            .build();
        WebTestClient.bindToRouterFunction(endpoint.endpoint())
            .handlerStrategies(strategies).build()
            .get().uri("/config").exchange()
            .expectStatus().isOk()
            .expectBody()
            .jsonPath("$.appearance.lightAccent").isEqualTo("#356249")
            .jsonPath("$.appearance.radius").isEqualTo(12)
            .jsonPath("$.appearance.draft").doesNotExist()
            .jsonPath("$.basic.size").isEqualTo(20)
            .jsonPath("$.basic.enableSpoiler").isEqualTo(false)
            .jsonPath("$.basic.enableDrawing").isEqualTo(false)
            .jsonPath("$.basic.enableSharePoster").isEqualTo(false)
            .jsonPath("$.basic.enableTimeCapsule").isEqualTo(true)
            .jsonPath("$.basic.enableOnThisDay").isEqualTo(false)
            .jsonPath("$.basic.enableReaderAchievements").isEqualTo(false)
            .jsonPath("$.reaction.customStamps[0].label").isEqualTo("赞")
            .jsonPath("$.reaction.customStamps[0].image").isEqualTo("/upload/stamp.png")
            .jsonPath("$.basic.editor").doesNotExist()
            .jsonPath("$.editor.enableEmoji").isEqualTo(false)
            .jsonPath("$.editor.placeholder").isEqualTo("写点什么")
            .jsonPath("$.interactionPlus.enabled").isEqualTo(true)
            .jsonPath("$.avatar.fallbackAvatars[0].url").isEqualTo("/upload/avatar.png")
            .jsonPath("$.avatar.apiKey").doesNotExist()
            .jsonPath("$.avatar.provider").doesNotExist()
            .jsonPath("$.avatar.qqProfile").doesNotExist()
            .jsonPath("$.avatar.ipLocation").doesNotExist()
            .jsonPath("$.qqProfile").doesNotExist()
            .jsonPath("$.ipLocation").doesNotExist()
            .jsonPath("$.emote.pageSize").isEqualTo(30)
            .jsonPath("$.badge.enableFirstCommentBadge").isEqualTo(true)
            .jsonPath("$.badge.adminIdentifiers").doesNotExist()
            .jsonPath("$.ranking").doesNotExist()
            .jsonPath("$.reaction.ranking").doesNotExist()
            .jsonPath("$.report.enabled").isEqualTo(true)
            .jsonPath("$.security.captcha.required").isEqualTo(true)
            .jsonPath("$.security.captcha.type").isEqualTo("RECAPTCHA")
            .jsonPath("$.security.captcha.turnstile.siteKey").isEqualTo("ts-site-key")
            .jsonPath("$.security.captcha.turnstile.secretKey").doesNotExist()
            .jsonPath("$.security.captcha.recaptcha.siteKey").isEqualTo("rc-site-key")
            .jsonPath("$.security.captcha.recaptcha.secretKey").doesNotExist()
            .jsonPath("$.security.captcha.recaptcha.version").isEqualTo("V3")
            .jsonPath("$.security.captcha.recaptcha.action").isEqualTo("comment")
            .jsonPath("$.security.captcha.recaptcha.apiServer").isEqualTo("https://www.google.com")
            .jsonPath("$.security.emailRestriction").doesNotExist()
            .jsonPath("$.emailRestriction").doesNotExist()
            .jsonPath("$.ai.aiAutoReply").doesNotExist()
            .jsonPath("$.ai.aiReview").doesNotExist()
            .jsonPath("$.ai.showWritingButton").isEqualTo(false)
            .jsonPath("$.ai.mentionAutoReplyEnabled").isEqualTo(true)
            .jsonPath("$.ai.mention").doesNotExist()
            .jsonPath("$.ai.assistantDisplayName").isEqualTo("拾光 bot")
            .jsonPath("$.ai.assistantMentionName").isEqualTo("@拾光 bot")
            .jsonPath("$.ai.assistantAvatar").isEqualTo("/upload/bot.png");
    }
}
