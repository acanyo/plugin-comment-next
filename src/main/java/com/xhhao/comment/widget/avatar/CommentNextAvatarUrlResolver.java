package com.xhhao.comment.widget.avatar;

import com.xhhao.comment.widget.SettingConfigGetter;
import com.xhhao.comment.widget.SettingConfigGetter.AvatarServiceConfig;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.User;
import run.halo.app.core.extension.content.Comment;
import run.halo.app.core.user.service.UserService;

@Component
@RequiredArgsConstructor
public class CommentNextAvatarUrlResolver {

    private final UserService userService;

    private final SettingConfigGetter settings;

    public Mono<String> resolve(Comment.CommentOwner owner) {
        return settings.getAvatarServiceConfig().defaultIfEmpty(new AvatarServiceConfig())
            .flatMap(config -> resolve(owner, config));
    }

    private Mono<String> resolve(Comment.CommentOwner owner, AvatarServiceConfig config) {
        if (owner == null) {
            return Mono.just(CommentNextWeAvatarUrl.defaultAvatar());
        }

        var annotatedAvatar = owner.getAnnotation(Comment.CommentOwner.AVATAR_ANNO);
        if (Comment.CommentOwner.KIND_EMAIL.equals(owner.getKind())) {
            String fallback = StringUtils.hasText(annotatedAvatar)
                ? annotatedAvatar.strip() : CommentNextWeAvatarUrl.forEmail(owner.getName());
            return Mono.just(ConfiguredAvatar.resolve(config, true, owner.getName(), null, fallback));
        }

        if (User.KIND.equals(owner.getKind()) && StringUtils.hasText(owner.getName())) {
            return userService.getUserOrGhost(owner.getName().strip())
                .flatMap(user -> Mono.justOrEmpty(user.getSpec()))
                .mapNotNull(spec -> ConfiguredAvatar.resolve(config, false, spec.getEmail(), owner.getName(),
                    StringUtils.hasText(annotatedAvatar) ? annotatedAvatar : spec.getAvatar()))
                .filter(StringUtils::hasText)
                .map(String::strip)
                .defaultIfEmpty(CommentNextWeAvatarUrl.defaultAvatar())
                .onErrorReturn(CommentNextWeAvatarUrl.defaultAvatar());
        }

        return Mono.just(StringUtils.hasText(annotatedAvatar) ? annotatedAvatar.strip() : CommentNextWeAvatarUrl.defaultAvatar());
    }
}
