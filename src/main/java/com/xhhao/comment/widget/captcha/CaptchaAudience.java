package com.xhhao.comment.widget.captcha;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.xhhao.comment.widget.SettingConfigGetter.CaptchaConfig;
import java.util.List;
import java.util.Map;
import org.springframework.security.core.Authentication;
import run.halo.app.infra.AnonymousUserConst;

@JsonIgnoreProperties(ignoreUnknown = true)
public record CaptchaAudience(boolean anonymousCommentCaptcha, String audience,
                              boolean includeAnonymous, List<?> roles) {

    public CaptchaAudience {
        roles = roleNames(roles);
    }

    public static List<String> roleNames(List<?> configuredRoles) {
        if (configuredRoles == null) return List.of();
        return configuredRoles.stream().map(role -> {
            if (role instanceof String name) return name;
            if (role instanceof Map<?, ?> resource
                && resource.get("metadata") instanceof Map<?, ?> metadata
                && metadata.get("name") instanceof String name) return name;
            return "";
        }).filter(name -> !name.isBlank()).distinct().toList();
    }

    public static boolean requires(CaptchaConfig config, Authentication user) {
        return matches(config.isAnonymousCommentCaptcha(), config.getAudience(),
            config.isIncludeAnonymous(), config.getRoles(), user);
    }

    public boolean requires(Authentication user) {
        return matches(anonymousCommentCaptcha, audience, includeAnonymous, roles, user);
    }

    private static boolean matches(boolean enabled, String audience, boolean includeAnonymous,
                                   List<?> roles, Authentication user) {
        if (!enabled) return false;
        var guest = user == null || !user.isAuthenticated() || AnonymousUserConst.isAnonymousUser(user.getName());
        if ("ALL".equals(audience)) return true;
        if (!"ROLES".equals(audience)) return guest;
        if (guest) return includeAnonymous;
        return user.getAuthorities().stream()
            .anyMatch(authority -> authority.getAuthority().startsWith("ROLE_")
                && roles.contains(authority.getAuthority().substring(5)));
    }
}
