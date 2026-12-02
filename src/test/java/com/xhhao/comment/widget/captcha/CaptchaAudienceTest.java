package com.xhhao.comment.widget.captcha;

import static org.junit.jupiter.api.Assertions.*;
import com.xhhao.comment.widget.SettingConfigGetter.CaptchaConfig;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

class CaptchaAudienceTest {
    @Test
    void acceptsRoleNamesAndResourcesFromSettings() throws Exception {
        var config = com.xhhao.comment.utils.JsonUtils.createObjectMapper().readValue(
            """
            {"roles":["reader",{"metadata":{"name":"editor"}}]}
            """, CaptchaConfig.class);
        assertEquals(List.of("reader", "editor"), config.getRoles());
    }

    @Test
    void matchesAuthenticationAndConfiguredRoles() {
        var reader = UsernamePasswordAuthenticationToken.authenticated("reader", "",
            List.of(new SimpleGrantedAuthority("ROLE_reader")));
        var config = new CaptchaConfig();
        config.setAnonymousCommentCaptcha(true);
        assertTrue(CaptchaAudience.requires(config, null));
        assertFalse(CaptchaAudience.requires(config, reader));
        config.setAudience("ALL");
        assertTrue(CaptchaAudience.requires(config, reader));
        config.setAudience("ROLES");
        config.setRoles(List.of("editor"));
        config.setIncludeAnonymous(false);
        assertFalse(CaptchaAudience.requires(config, null));
        assertFalse(CaptchaAudience.requires(config, reader));
        config.setIncludeAnonymous(true);
        config.setRoles(List.of("reader"));
        assertTrue(CaptchaAudience.requires(config, null));
        assertTrue(CaptchaAudience.requires(config, reader));
        config.setAnonymousCommentCaptcha(false);
        assertFalse(CaptchaAudience.requires(config, reader));
    }
}
