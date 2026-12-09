package com.xhhao.comment.widget;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.xhhao.comment.utils.JsonUtils;
import com.xhhao.comment.widget.ai.CommentNextAiAssistantProfileResolver;
import com.xhhao.comment.widget.ai.HaloAiFoundationAvailability;
import com.xhhao.comment.widget.captcha.CaptchaAudience;
import com.xhhao.comment.widget.interactionplus.InteractionPlusAvailability;
import com.xhhao.comment.widget.security.email.CommentNextEmailRestrictionConfig;
import com.xhhao.comment.widget.style.CommentNextStyleStore;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.reactive.function.server.RouterFunction;
import org.springframework.web.reactive.function.server.RouterFunctions;
import org.springframework.web.reactive.function.server.ServerRequest;
import org.springframework.web.reactive.function.server.ServerResponse;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.endpoint.CustomEndpoint;
import run.halo.app.extension.ConfigMap;
import run.halo.app.extension.GroupVersion;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.app.plugin.PluginContext;

@Component
@RequiredArgsConstructor
public class ConfigEndpoint implements CustomEndpoint {

    private static final String BADGE_GROUP = "badge";

    private static final String AVATAR_GROUP = "avatar";

    private static final String QQ_PROFILE_GROUP = "qqProfile";

    private static final String ADMIN_IDENTIFIERS = "adminIdentifiers";

    private static final String UPLOAD_GROUP = "upload";

    private static final String SECURITY_GROUP = "security";

    private static final String CAPTCHA = "captcha";

    private static final String GEE_TEST = "geeTest";

    private static final String ALTCHA = "altcha";

    private static final String CAP = "cap";

    private static final String TURNSTILE = "turnstile";

    private static final String RECAPTCHA = "recaptcha";

    private static final String TYPE = "type";

    private static final String CAPTCHA_KEY = "captchaKey";

    private static final String SECRET = "secret";

    private static final String SECRET_KEY = "secretKey";

    private static final String AI_GROUP = "ai";

    private static final String AI_REVIEW_GROUP = "aiReview";

    private static final String AI_PROMPTS_GROUP = "aiPrompts";

    private static final String AI_ASSISTANT_GROUP = "assistant";

    private static final String AI_MENTION_GROUP = "mention";

    private static final String AI_MODEL_GROUP = "model";

    private static final String AI_PROMPT_GROUP = "prompt";

    private static final String IMG_BB = "imgBb";

    private static final String API_KEY = "apiKey";

    private static final String ENABLED = "enabled";

    private static final String ALLOW_ANONYMOUS = "allowAnonymous";

    private static final String MENTION_AUTO_REPLY_ENABLED = "mentionAutoReplyEnabled";

    private static final String FOUNDATION_AVAILABLE = "foundationAvailable";

    private static final String INTERACTION_PLUS_GROUP = "interactionPlus";

    private static final String RUNTIME_AVAILABLE = "runtimeAvailable";

    private static final String RUNTIME_SCRIPT = "runtimeScript";

    private static final String ASSISTANT_NAME = "assistantName";

    private static final String ASSISTANT_USER_NAME = "assistantUserName";

    private static final String ASSISTANT_DISPLAY_NAME = "assistantDisplayName";

    private static final String ASSISTANT_MENTION_NAME = "assistantMentionName";

    private static final String BUTTON_LABEL = "buttonLabel";
    private static final String SHOW_WRITING_BUTTON = "showWritingButton";

    private static final String LANGUAGE_MODEL_NAME = "languageModelName";

    private static final String MAX_INPUT_LENGTH = "maxInputLength";

    private static final String MAX_OUTPUT_TOKENS = "maxOutputTokens";

    private static final String TEMPERATURE = "temperature";

    private static final String SYSTEM_PROMPT = "systemPrompt";

    private final ReactiveExtensionClient client;

    private final PluginContext context;

    private final HaloAiFoundationAvailability haloAiFoundationAvailability;

    private final CommentNextAiAssistantProfileResolver aiAssistantProfileResolver;

    private final InteractionPlusAvailability interactionPlusAvailability;

    private final CommentNextStyleStore styleStore;

    private final ObjectMapper objectMapper = JsonUtils.createObjectMapper();

    @Override
    public RouterFunction<ServerResponse> endpoint() {
        return RouterFunctions.route()
                .GET("config", this::getConfig)
                .build();
    }


    private Mono<ServerResponse> getConfig(ServerRequest request) {
        return client.fetch(ConfigMap.class, context.getConfigMapName())
            .map(this::toConfigNode)
            .defaultIfEmpty(objectMapper.createObjectNode())
            .map(this::extractNestedGroups)
            .map(this::flattenAiGroupedFields)
            .flatMap(config -> applyCaptchaAudience(config, request))
            .map(this::removeSensitiveFields)
            .map(this::applyAiDefaults)
            .flatMap(this::appendAiAssistantProfile)
            .flatMap(this::appendAiFoundationAvailability)
            .flatMap(this::appendInteractionPlusAvailability)
            .flatMap(this::appendPublishedStyle)
            .flatMap(rootNode -> ServerResponse.ok().cacheControl(org.springframework.http.CacheControl.noStore()).bodyValue(rootNode));
    }

    private ObjectNode extractNestedGroups(ObjectNode rootNode) {
        promoteChildGroup(rootNode, "basic", "editor", "editor");
        promoteChildGroup(rootNode, "basic", INTERACTION_PLUS_GROUP, INTERACTION_PLUS_GROUP);
        promoteChildGroup(rootNode, UPLOAD_GROUP, "emote", "emote");
        promoteChildGroup(rootNode, "reaction", BADGE_GROUP, BADGE_GROUP);
        promoteChildGroup(rootNode, SECURITY_GROUP, "report", "report");
        return rootNode;
    }

    private void promoteChildGroup(ObjectNode rootNode, String parentGroup, String childField, String targetGroup) {
        if (!(rootNode.get(parentGroup) instanceof ObjectNode parentNode)) {
            return;
        }
        var child = parentNode.remove(childField);
        if (child instanceof ObjectNode childObject) {
            rootNode.set(targetGroup, childObject);
        }
    }

    private Mono<ObjectNode> applyCaptchaAudience(ObjectNode root, ServerRequest request) {
        if (!(root.path("security").path("captcha") instanceof ObjectNode captcha)) return Mono.just(root);
        var audience = objectMapper.convertValue(captcha, CaptchaAudience.class);
        return request.principal().ofType(org.springframework.security.core.Authentication.class)
            .map(audience::requires)
            .defaultIfEmpty(audience.requires(null))
            .map(required -> {
                captcha.put("required", required);
                captcha.remove("roles");
                return root;
            });
    }

    private Mono<ObjectNode> appendPublishedStyle(ObjectNode config) {
        config.remove("appearance");
        return styleStore.published().map(style -> {
            config.set("appearance", objectMapper.valueToTree(style));
            return config;
        }).onErrorReturn(config);
    }

    private ObjectNode toConfigNode(ConfigMap configMap) {
        Map<String, String> data = configMap.getData();
        ObjectNode rootNode = objectMapper.createObjectNode();

        if (data == null) {
            return rootNode;
        }

        data.forEach((key, value) -> {
            try {
                JsonNode jsonNode = objectMapper.readTree(value);
                rootNode.set(key, jsonNode);
            } catch (Exception e) {
                rootNode.put(key, value);
            }
        });

        return rootNode;
    }

    private Mono<ObjectNode> appendAiFoundationAvailability(ObjectNode rootNode) {
        return haloAiFoundationAvailability.isEnabled()
            .map(available -> {
                aiNode(rootNode).put(FOUNDATION_AVAILABLE, available);
                return rootNode;
            })
            .onErrorReturn(rootNode);
    }

    private ObjectNode removeSensitiveFields(ObjectNode rootNode) {
        rootNode.remove(List.of(
            AI_REVIEW_GROUP,
            AI_PROMPTS_GROUP,
            "aiAutoReply",
            QQ_PROFILE_GROUP,
            "ipLocation",
            "ranking",
            CommentNextEmailRestrictionConfig.GROUP
        ));

        var avatarValue = rootNode.get(AVATAR_GROUP);
        if (avatarValue instanceof ObjectNode avatarNode) {
            avatarNode.retain("fallbackAvatars", "service", "urlTemplate", "audience");
        } else {
            rootNode.remove(AVATAR_GROUP);
        }

        var uploadValue = rootNode.get(UPLOAD_GROUP);
        if (uploadValue instanceof ObjectNode uploadNode) {
            uploadNode.remove(SECURITY_GROUP);
            var imgBbValue = uploadNode.get(IMG_BB);
            if (imgBbValue instanceof ObjectNode imgBbNode) {
                imgBbNode.remove(API_KEY);
            }
        }

        var reactionValue = rootNode.get("reaction");
        if (reactionValue instanceof ObjectNode reactionNode) {
            reactionNode.remove("ranking");
        }

        var securityValue = rootNode.get(SECURITY_GROUP);
        if (securityValue instanceof ObjectNode securityNode) {
            securityNode.remove(CommentNextEmailRestrictionConfig.GROUP);
            removeCaptchaSensitiveFields(securityNode);
        }

        var badgeValue = rootNode.get(BADGE_GROUP);
        if (badgeValue instanceof ObjectNode badgeNode) {
            badgeNode.remove(ADMIN_IDENTIFIERS);
        }

        var aiValue = rootNode.get(AI_GROUP);
        if (aiValue instanceof ObjectNode aiNode) {
            aiNode.remove(List.of(
                AI_ASSISTANT_GROUP,
                AI_MENTION_GROUP,
                AI_MODEL_GROUP,
                AI_PROMPT_GROUP,
                AI_REVIEW_GROUP,
                "aiAutoReply",
                LANGUAGE_MODEL_NAME,
                MAX_OUTPUT_TOKENS,
                TEMPERATURE,
                "reasoningEffort",
                SYSTEM_PROMPT,
                "security"
            ));
        }
        return rootNode;
    }

    private void removeCaptchaSensitiveFields(ObjectNode securityNode) {
        var captchaValue = securityNode.get(CAPTCHA);
        if (!(captchaValue instanceof ObjectNode captchaNode)) {
            return;
        }

        var captchaType = captchaNode.path(TYPE).asText();
        if (!Set.of("ALPHANUMERIC", "ARITHMETIC", "GEETEST", "ALTCHA", "CAP",
            "TURNSTILE", "RECAPTCHA").contains(captchaType)) {
            captchaNode.put(TYPE, "ALPHANUMERIC");
        }

        var geeTestValue = captchaNode.get(GEE_TEST);
        if (geeTestValue instanceof ObjectNode geeTestNode) {
            geeTestNode.remove(CAPTCHA_KEY);
        }

        var altchaValue = captchaNode.get(ALTCHA);
        if (altchaValue instanceof ObjectNode altchaNode) {
            altchaNode.remove(SECRET);
        }

        var capValue = captchaNode.get(CAP);
        if (capValue instanceof ObjectNode capNode) {
            capNode.remove(SECRET_KEY);
        }

        var turnstileValue = captchaNode.get(TURNSTILE);
        if (turnstileValue instanceof ObjectNode turnstileNode) {
            turnstileNode.remove(SECRET_KEY);
        }

        var recaptchaValue = captchaNode.get(RECAPTCHA);
        if (recaptchaValue instanceof ObjectNode recaptchaNode) {
            recaptchaNode.remove(SECRET_KEY);
        }
    }

    private ObjectNode flattenAiGroupedFields(ObjectNode rootNode) {
        var aiNode = aiNode(rootNode);
        var assistantNode = childObject(aiNode, AI_ASSISTANT_GROUP);
        var mentionNode = childObject(aiNode, AI_MENTION_GROUP);
        var modelNode = childObject(aiNode, AI_MODEL_GROUP);
        var promptNode = childObject(aiNode, AI_PROMPT_GROUP);

        copyIfPresent(assistantNode, aiNode, ASSISTANT_NAME);
        copyIfPresent(assistantNode, aiNode, ASSISTANT_USER_NAME);
        copyIfPresent(assistantNode, aiNode, BUTTON_LABEL);
        copyIfPresent(assistantNode, aiNode, SHOW_WRITING_BUTTON);
        copyIfPresent(mentionNode, aiNode, MENTION_AUTO_REPLY_ENABLED);
        copyIfPresent(modelNode, aiNode, ALLOW_ANONYMOUS);
        copyIfPresent(modelNode, aiNode, LANGUAGE_MODEL_NAME);
        copyIfPresent(modelNode, aiNode, MAX_INPUT_LENGTH);
        copyIfPresent(modelNode, aiNode, MAX_OUTPUT_TOKENS);
        copyIfPresent(modelNode, aiNode, TEMPERATURE);
        copyIfPresent(promptNode, aiNode, SYSTEM_PROMPT);

        return rootNode;
    }

    private ObjectNode childObject(ObjectNode parent, String fieldName) {
        var value = parent.get(fieldName);
        return value instanceof ObjectNode objectNode ? objectNode : objectMapper.createObjectNode();
    }

    private void copyIfPresent(ObjectNode source, ObjectNode target, String fieldName) {
        var value = source.get(fieldName);
        if (value != null && !value.isNull()) {
            target.set(fieldName, value.deepCopy());
        }
    }

    private Mono<ObjectNode> appendAiAssistantProfile(ObjectNode rootNode) {
        var aiNode = aiNode(rootNode);
        var assistantUserName = aiNode.path(ASSISTANT_USER_NAME).asText();
        var fallbackDisplayName = aiNode.path(ASSISTANT_NAME).asText();

        return aiAssistantProfileResolver.resolve(assistantUserName, fallbackDisplayName)
            .map(profile -> {
                if (profile.hasUser()) {
                    aiNode.put(ASSISTANT_USER_NAME, profile.username());
                }
                aiNode.put(ASSISTANT_NAME, profile.displayName());
                aiNode.put(ASSISTANT_DISPLAY_NAME, profile.displayName());
                aiNode.put(ASSISTANT_MENTION_NAME, profile.mentionName());
                aiNode.put("assistantAvatar", profile.avatar());
                return rootNode;
            })
            .onErrorReturn(rootNode);
    }

    private Mono<ObjectNode> appendInteractionPlusAvailability(ObjectNode rootNode) {
        return interactionPlusAvailability.isEnabled()
            .map(available -> {
                var interactionPlusNode = interactionPlusNode(rootNode);
                if (!interactionPlusNode.has(ENABLED)) {
                    interactionPlusNode.put(ENABLED, true);
                }
                interactionPlusNode.put(RUNTIME_AVAILABLE, available);
                if (available) {
                    interactionPlusNode.put(
                        RUNTIME_SCRIPT,
                        InteractionPlusAvailability.RUNTIME_SCRIPT
                    );
                }
                return rootNode;
            })
            .onErrorReturn(rootNode);
    }

    private ObjectNode interactionPlusNode(ObjectNode rootNode) {
        var value = rootNode.get(INTERACTION_PLUS_GROUP);
        if (value instanceof ObjectNode existingNode) {
            return existingNode;
        }
        var node = objectMapper.createObjectNode();
        rootNode.set(INTERACTION_PLUS_GROUP, node);
        return node;
    }

    private ObjectNode applyAiDefaults(ObjectNode rootNode) {
        var aiNode = aiNode(rootNode);
        if (!aiNode.has(ENABLED)) {
            aiNode.put(ENABLED, false);
        }
        if (!aiNode.has(ALLOW_ANONYMOUS)) {
            aiNode.put(ALLOW_ANONYMOUS, false);
        }
        if (!aiNode.has(MENTION_AUTO_REPLY_ENABLED)) {
            aiNode.put(MENTION_AUTO_REPLY_ENABLED, false);
        }
        if (!aiNode.has(SHOW_WRITING_BUTTON)) {
            aiNode.put(SHOW_WRITING_BUTTON, true);
        }
        putTextIfBlank(aiNode, ASSISTANT_NAME, SettingConfigGetter.AiConfig.DEFAULT_ASSISTANT_NAME);
        putTextIfBlank(aiNode, BUTTON_LABEL, SettingConfigGetter.AiConfig.DEFAULT_BUTTON_LABEL);
        return rootNode;
    }

    private void putTextIfBlank(ObjectNode node, String fieldName, String value) {
        if (!StringUtils.hasText(node.path(fieldName).asText())) {
            node.put(fieldName, value);
        }
    }

    private ObjectNode aiNode(ObjectNode rootNode) {
        var aiValue = rootNode.get(AI_GROUP);
        if (aiValue instanceof ObjectNode existingAiNode) {
            return existingAiNode;
        }

        var aiNode = objectMapper.createObjectNode();
        rootNode.set(AI_GROUP, aiNode);
        return aiNode;
    }

    @Override
    public GroupVersion groupVersion() {
        return GroupVersion.parseAPIVersion("api.commentnext.xhhao.com/v1alpha1");
    }
}
