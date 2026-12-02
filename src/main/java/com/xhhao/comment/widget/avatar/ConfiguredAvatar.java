package com.xhhao.comment.widget.avatar;

import com.xhhao.comment.widget.SettingConfigGetter.AvatarServiceConfig;
import com.xhhao.comment.widget.identity.CommentNextEmailHash;
import java.net.URI;
import org.springframework.util.StringUtils;
import org.springframework.web.util.UriUtils;
import java.nio.charset.StandardCharsets;

public final class ConfiguredAvatar {
    private ConfiguredAvatar() { }

    public static String resolve(AvatarServiceConfig config, boolean anonymous, String email,
        String username, String original) {
        if (config == null || (!anonymous && !("all".equals(config.getAudience())
            || ("missing".equals(config.getAudience()) && !StringUtils.hasText(original))))) return original;
        var hash = CommentNextEmailHash.fromEmail(email);
        var seed = anonymous || !StringUtils.hasText(username) ? hash : username;
        if (seed == null) return original;
        try {
            var template = config.getUrlTemplate() == null ? "" : config.getUrlTemplate().strip();
            String url;
            if ("gravatar".equals(config.getService()) && hash != null) {
                url = (template.isEmpty() ? "https://gravatar.com" : template).replaceAll("/+$", "")
                    + "/avatar/" + hash + "?s=96&d=404";
            } else if ("custom".equals(config.getService()) && !template.isEmpty()) {
                var encoded = UriUtils.encode(seed, StandardCharsets.UTF_8);
                url = template.contains("{hash}") || template.contains("{seed}")
                    ? template.replace("{hash}", hash == null ? encoded : hash).replace("{seed}", encoded)
                    : template + (template.contains("?") ? "&" : "?") + "_avatar=" + encoded;
            } else return original;
            var uri = URI.create(url);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null
                && uri.getUserInfo() == null ? url : original;
        } catch (IllegalArgumentException ignored) {
            return original;
        }
    }
}
