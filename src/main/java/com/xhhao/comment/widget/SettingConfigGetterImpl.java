package com.xhhao.comment.widget;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.xhhao.comment.utils.JsonUtils;
import com.xhhao.comment.widget.ranking.CommentNextRankingConfig;
import com.xhhao.comment.widget.security.CommentNextSecurityReviewAction;
import com.xhhao.comment.widget.security.email.CommentNextEmailRestrictionConfig;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Mono;
import run.halo.app.plugin.ReactiveSettingFetcher;

@Slf4j
@Component
@RequiredArgsConstructor
public class SettingConfigGetterImpl implements SettingConfigGetter {
    private final ReactiveSettingFetcher settingFetcher;
    private final ObjectMapper objectMapper = JsonUtils.createObjectMapper()
        .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);

    @Override
    public Mono<BasicConfig> getBasicConfig() {
        return settingFetcher.fetch(BasicConfig.GROUP, BasicConfig.class)
            .defaultIfEmpty(new BasicConfig())
            .onErrorResume(error -> {
                log.warn("Unable to read basic comment settings ({})", error.getClass().getSimpleName());
                var fallback = new BasicConfig();
                fallback.setEnableOnThisDay(false);
                fallback.setEnableReaderAchievements(false);
                return Mono.just(fallback);
            });
    }

    @Override
    public Mono<AvatarServiceConfig> getAvatarServiceConfig() {
        return settingFetcher.fetch("avatar", AvatarServiceConfig.class)
            .defaultIfEmpty(new AvatarServiceConfig())
            .onErrorReturn(new AvatarServiceConfig());
    }

    @Override
    public Mono<QqProfileConfig> getQqProfileConfig() {
        return fetchNested("avatar", "qqProfile", QqProfileConfig.class)
            .defaultIfEmpty(QqProfileConfig.empty())
            .onErrorReturn(QqProfileConfig.empty());
    }

    @Override
    public Mono<IpLocationConfig> getIpLocationConfig() {
        return fetchNested("avatar", "ipLocation", IpLocationConfig.class)
            .defaultIfEmpty(IpLocationConfig.empty())
            .onErrorReturn(IpLocationConfig.empty());
    }

    @Override
    public Mono<SecurityConfig> getSecurityConfig() {
        return settingFetcher.fetch(SecurityConfig.GROUP, SecurityConfig.class)
            .defaultIfEmpty(SecurityConfig.empty())
            .onErrorReturn(SecurityConfig.empty());
    }

    @Override
    public Mono<CommentNextEmailRestrictionConfig> getEmailRestrictionConfig() {
        return fetchNested(
            SecurityConfig.GROUP,
            "emailRestriction",
            CommentNextEmailRestrictionConfig.class
        ).defaultIfEmpty(new CommentNextEmailRestrictionConfig())
            .onErrorReturn(new CommentNextEmailRestrictionConfig());
    }

    @Override
    public Mono<BadgeConfig> getBadgeConfig() {
        return fetchNested(ReactionConfig.GROUP, "badge", BadgeConfig.class)
            .defaultIfEmpty(BadgeConfig.empty())
            .onErrorReturn(BadgeConfig.empty());
    }

    @Override
    public Mono<CommentNextRankingConfig> getRankingConfig() {
        return fetchNested(
            ReactionConfig.GROUP,
            "ranking",
            CommentNextRankingConfig.class
        ).defaultIfEmpty(new CommentNextRankingConfig())
            .onErrorReturn(new CommentNextRankingConfig());
    }

    @Override
    public Mono<InteractionPlusConfig> getInteractionPlusConfig() {
        return fetchNested(
            BasicConfig.GROUP,
            "interactionPlus",
            InteractionPlusConfig.class
        ).defaultIfEmpty(InteractionPlusConfig.empty())
            .onErrorReturn(InteractionPlusConfig.empty());
    }

    @Override
    public Mono<UploadConfig> getUploadConfig() {
        return settingFetcher.fetch(UploadConfig.GROUP, UploadConfig.class)
            .defaultIfEmpty(UploadConfig.empty())
            .onErrorReturn(UploadConfig.empty());
    }

    @Override
    public Mono<EmoteConfig> getEmoteConfig() {
        return fetchNested(UploadConfig.GROUP, "emote", EmoteConfig.class)
            .defaultIfEmpty(EmoteConfig.empty())
            .onErrorReturn(EmoteConfig.empty());
    }

    @Override
    public Mono<ReactionConfig> getReactionConfig() {
        return settingFetcher.fetch(ReactionConfig.GROUP, ReactionConfig.class)
            .defaultIfEmpty(ReactionConfig.empty())
            .onErrorReturn(ReactionConfig.empty());
    }

    @Override
    public Mono<ReportConfig> getReportConfig() {
        return fetchNested(SecurityConfig.GROUP, "report", ReportConfig.class)
            .defaultIfEmpty(ReportConfig.empty())
            .onErrorReturn(ReportConfig.empty());
    }

    @Override
    public Mono<AiConfig> getAiConfig() {
        var aiConfig = settingFetcher.fetch(AiConfig.GROUP, AiConfig.class)
            .map(Optional::of)
            .defaultIfEmpty(Optional.empty());
        var aiPromptSettings = fetchAiPromptSettings();

        return Mono.zip(aiConfig, aiPromptSettings)
            .map(tuple -> applyAiPromptSettings(tuple.getT1().orElseGet(AiConfig::empty), tuple.getT2()));
    }

    @Override
    public Mono<AiConfig> getAiModerationConfig() {
        var aiConfig = settingFetcher.fetch(AiConfig.GROUP, AiConfig.class)
            .map(Optional::of)
            .defaultIfEmpty(Optional.empty());
        var aiReviewSettings = fetchNested(
            AiConfig.GROUP,
            "aiReview",
            AiReviewSettings.class
        ).map(Optional::of)
            .defaultIfEmpty(Optional.empty());
        var aiPromptSettings = fetchAiPromptSettings();

        return Mono.zip(aiConfig, aiReviewSettings, aiPromptSettings)
            .map(tuple -> {
                var baseConfig = applyAiPromptSettings(tuple.getT1().orElseGet(AiConfig::empty), tuple.getT3());
                var reviewConfig = tuple.getT2()
                    .map(settings -> applyAiReviewSettings(baseConfig, settings))
                    .orElseGet(AiConfig::empty);
                return applyAiReviewPromptSettings(reviewConfig, tuple.getT3());
            });
    }

    @Override
    public Mono<AiConfig> getAiAutoReplyConfig() {
        var aiConfig = settingFetcher.fetch(AiConfig.GROUP, AiConfig.class)
            .map(Optional::of)
            .defaultIfEmpty(Optional.empty());
        var autoReplySettings = fetchNested(
            AiConfig.GROUP,
            "aiAutoReply",
            AiAutoReplySettings.class
        ).map(Optional::of)
            .defaultIfEmpty(Optional.empty());
        var aiPromptSettings = fetchAiPromptSettings();

        return Mono.zip(aiConfig, autoReplySettings, aiPromptSettings)
            .map(tuple -> {
                var baseConfig = applyAiPromptSettings(tuple.getT1().orElseGet(AiConfig::empty), tuple.getT3());
                var autoReplyConfig = tuple.getT2()
                    .map(settings -> applyAiAutoReplySettings(baseConfig, settings))
                    .orElseGet(AiConfig::empty);
                return applyAiAutoReplyPromptSettings(autoReplyConfig, tuple.getT3());
            });
    }

    private <T> Mono<T> fetchNested(String parentGroup, String childField, Class<T> type) {
        // Only JDK types cross the Halo/plugin class loader boundary.
        return settingFetcher.fetch(parentGroup, Map.class)
            .flatMap(parent -> {
                if (!(parent.get(childField) instanceof Map<?, ?> child)) {
                    return Mono.empty();
                }
                try {
                    return Mono.just(objectMapper.convertValue(child, type));
                } catch (IllegalArgumentException e) {
                    log.warn("Failed to parse nested setting '{}.{}': {}", parentGroup, childField, e.getMessage());
                    return Mono.empty();
                }
            });
    }

    private Mono<Optional<AiPromptSettings>> fetchAiPromptSettings() {
        return settingFetcher.fetch(AiPromptSettings.GROUP, AiPromptSettings.class)
            .map(Optional::of)
            .defaultIfEmpty(Optional.empty());
    }

    private AiConfig applyAiPromptSettings(AiConfig baseConfig,
                                           Optional<AiPromptSettings> promptSettings) {
        if (promptSettings.isEmpty()) {
            return baseConfig;
        }

        var promptConfig = AiPromptConfig.empty();
        promptConfig.setSystemPrompt(firstText(
            promptSettings.get().getSystemPrompt(),
            baseConfig.getSystemPrompt(),
            AiConfig.defaultSystemPrompt()
        ));
        baseConfig.setPrompt(promptConfig);
        return baseConfig;
    }

    private AiConfig applyAiReviewPromptSettings(AiConfig baseConfig,
                                                 Optional<AiPromptSettings> promptSettings) {
        if (promptSettings.isEmpty()) {
            return baseConfig;
        }

        var reviewConfig = baseConfig.getReview();
        reviewConfig.setRolePrompt(firstText(
            promptSettings.get().getReviewRolePrompt(),
            reviewConfig.getRolePrompt(),
            AiReviewConfig.defaultRolePrompt()
        ));
        baseConfig.setReview(reviewConfig);
        return baseConfig;
    }

    private AiConfig applyAiAutoReplyPromptSettings(AiConfig baseConfig,
                                                    Optional<AiPromptSettings> promptSettings) {
        if (promptSettings.isEmpty()) {
            return baseConfig;
        }

        var autoReplyConfig = baseConfig.getAutoReply();
        autoReplyConfig.setRolePrompt(firstText(
            promptSettings.get().getAutoReplyRolePrompt(),
            autoReplyConfig.getRolePrompt(),
            AiAutoReplyConfig.defaultRolePrompt()
        ));
        baseConfig.setAutoReply(autoReplyConfig);
        return baseConfig;
    }

    private AiConfig applyAiReviewSettings(AiConfig baseConfig, AiReviewSettings settings) {
        var enabled = Boolean.TRUE.equals(settings.getEnabled());
        var reviewConfig = AiReviewConfig.empty();
        var fallbackReviewConfig = baseConfig.getReview();

        reviewConfig.setAutoReviewEnabled(enabled);
        reviewConfig.setAction(firstText(
            settings.getAction(),
            fallbackReviewConfig.getAction(),
            CommentNextSecurityReviewAction.PENDING_REVIEW.name()
        ));
        reviewConfig.setReviewComments(firstBoolean(
            settings.getReviewComments(),
            fallbackReviewConfig.getReviewComments(),
            true
        ));
        reviewConfig.setReviewReplies(firstBoolean(
            settings.getReviewReplies(),
            fallbackReviewConfig.getReviewReplies(),
            true
        ));
        reviewConfig.setInspectAuthorWebsite(firstBoolean(
            settings.getInspectAuthorWebsite(),
            fallbackReviewConfig.getInspectAuthorWebsite(),
            true
        ));
        reviewConfig.setWaybackFallbackEnabled(firstBoolean(
            settings.getWaybackFallbackEnabled(),
            fallbackReviewConfig.getWaybackFallbackEnabled(),
            false
        ));
        reviewConfig.setMaxInputLength(firstInteger(
            settings.getMaxInputLength(),
            fallbackReviewConfig.getMaxInputLength()
        ));
        reviewConfig.setConfidenceThreshold(firstDouble(
            settings.getConfidenceThreshold(),
            fallbackReviewConfig.getConfidenceThreshold()
        ));
        reviewConfig.setRolePrompt(firstText(
            settings.getRolePrompt(),
            fallbackReviewConfig.getRolePrompt(),
            AiReviewConfig.defaultRolePrompt()
        ));
        reviewConfig.setNotifyAdmins(firstBoolean(
            settings.getNotifyAdmins(),
            fallbackReviewConfig.getNotifyAdmins(),
            true
        ));
        reviewConfig.setNotifyCommenter(firstBoolean(
            settings.getNotifyCommenter(),
            fallbackReviewConfig.getNotifyCommenter(),
            true
        ));
        reviewConfig.setAdminNotifyUsers(firstNotifyUsers(
            settings.getAdminNotifyUsers(),
            fallbackReviewConfig.getAdminNotifyUsers()
        ));

        baseConfig.setEnabled(enabled);
        baseConfig.setAutoReviewEnabled(enabled);
        baseConfig.setReview(reviewConfig);
        baseConfig.setModel(mergeAiModel(settings.getModel(), baseConfig.getModel()));
        return baseConfig;
    }

    private AiConfig applyAiAutoReplySettings(AiConfig baseConfig, AiAutoReplySettings settings) {
        var enabled = Boolean.TRUE.equals(settings.getEnabled());
        var autoReplyConfig = AiAutoReplyConfig.empty();
        var fallbackAutoReplyConfig = baseConfig.getAutoReply();

        autoReplyConfig.setEnabled(enabled);
        autoReplyConfig.setReplyComments(firstBoolean(
            settings.getReplyComments(),
            fallbackAutoReplyConfig.getReplyComments(),
            true
        ));
        autoReplyConfig.setReplyReplies(firstBoolean(
            settings.getReplyReplies(),
            fallbackAutoReplyConfig.getReplyReplies(),
            false
        ));
        autoReplyConfig.setPublishMode(firstText(
            settings.getPublishMode(),
            fallbackAutoReplyConfig.getPublishMode(),
            AiAutoReplyConfig.PUBLISH_MODE_REVIEW
        ));
        autoReplyConfig.setMaxInputLength(firstInteger(
            settings.getMaxInputLength(),
            fallbackAutoReplyConfig.getMaxInputLength()
        ));
        autoReplyConfig.setRolePrompt(firstText(
            settings.getRolePrompt(),
            fallbackAutoReplyConfig.getRolePrompt(),
            AiAutoReplyConfig.defaultRolePrompt()
        ));

        baseConfig.setEnabled(enabled);
        baseConfig.setAutoReply(autoReplyConfig);
        var modelConfig = mergeAiModel(settings.getModel(), baseConfig.getModel());
        if (settings.getMaxInputLength() != null) {
            modelConfig.setMaxInputLength(settings.getMaxInputLength());
        }
        baseConfig.setModel(modelConfig);
        return baseConfig;
    }

    private AiModelConfig mergeAiModel(AiModelConfig override, AiModelConfig fallback) {
        var modelConfig = AiModelConfig.empty();
        var safeOverride = override == null ? AiModelConfig.empty() : override;
        var safeFallback = fallback == null ? AiModelConfig.empty() : fallback;

        modelConfig.setLanguageModelName(firstText(
            safeOverride.getLanguageModelName(),
            safeFallback.getLanguageModelName(),
            null
        ));
        modelConfig.setMaxInputLength(firstInteger(
            safeOverride.getMaxInputLength(),
            safeFallback.getMaxInputLength()
        ));
        modelConfig.setMaxOutputTokens(firstInteger(
            safeOverride.getMaxOutputTokens(),
            safeFallback.getMaxOutputTokens()
        ));
        modelConfig.setTemperature(firstDouble(
            safeOverride.getTemperature(),
            safeFallback.getTemperature()
        ));
        return modelConfig;
    }

    private String firstText(String first, String second, String fallback) {
        if (first != null && !first.isBlank()) {
            return first.strip();
        }
        if (second != null && !second.isBlank()) {
            return second.strip();
        }
        return fallback;
    }

    private Boolean firstBoolean(Boolean first, Boolean second, Boolean fallback) {
        if (first != null) {
            return first;
        }
        if (second != null) {
            return second;
        }
        return fallback;
    }

    private Integer firstInteger(Integer first, Integer second) {
        return first == null ? second : first;
    }

    private Double firstDouble(Double first, Double second) {
        return first == null ? second : first;
    }

    private <T> List<T> firstNotifyUsers(List<T> first, List<T> second) {
        if (first != null && !first.isEmpty()) {
            return first;
        }
        if (second != null && !second.isEmpty()) {
            return second;
        }
        return new ArrayList<>();
    }
}
