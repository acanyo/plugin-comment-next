package com.xhhao.comment.widget.avatar;

import static org.junit.jupiter.api.Assertions.*;
import com.xhhao.comment.widget.SettingConfigGetter.AvatarServiceConfig;
import org.junit.jupiter.api.Test;

class ConfiguredAvatarTest {
    @Test
    void appliesTemplateAndAudienceWithoutExposingEmail() {
        var config = new AvatarServiceConfig();
        config.setService("custom");
        config.setUrlTemplate("https://avatar.example/{seed}?id={hash}");
        String url = ConfiguredAvatar.resolve(config, true, "a@example.org", null, "");
        assertTrue(url.matches("https://avatar.example/[0-9a-f]{64}\\?id=[0-9a-f]{64}"));
        config.setAudience("missing");
        assertEquals("/original", ConfiguredAvatar.resolve(config, false, "a@example.org", "reader", "/original"));
        assertTrue(ConfiguredAvatar.resolve(config, false, "a@example.org", "reader", "").contains("/reader?"));
        config.setUrlTemplate("http://example.org/{seed}");
        assertEquals("", ConfiguredAvatar.resolve(config, true, "a@example.org", null, ""));
    }
}
