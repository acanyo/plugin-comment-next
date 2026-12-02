package com.xhhao.comment.widget.comment;

import com.xhhao.comment.widget.SettingConfigGetter;
import com.xhhao.comment.widget.interactionplus.AuthorIdentityLoader;

record CommentNextBadgeContext(
    SettingConfigGetter.BadgeConfig settings,
    AuthorIdentityLoader identityLoader,
    SettingConfigGetter.AvatarServiceConfig avatar
) {

    CommentNextBadgeContext(SettingConfigGetter.BadgeConfig settings, AuthorIdentityLoader identities) {
        this(settings, identities, new SettingConfigGetter.AvatarServiceConfig());
    }

    CommentNextBadgeContext {
        settings = settings == null ? SettingConfigGetter.BadgeConfig.empty() : settings;
        identityLoader = identityLoader == null ? AuthorIdentityLoader.disabled() : identityLoader;
    }
}
