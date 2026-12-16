package com.xhhao.comment.widget.comment;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.xhhao.comment.widget.SettingConfigGetter;
import com.xhhao.comment.widget.badge.CommentNextBadgeIdentity;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.ReactiveSecurityContextHolder;
import org.springframework.test.web.reactive.server.WebTestClient;
import reactor.core.publisher.Mono;

class ReaderEndpointTest {
    private final ReaderMemories memories = mock(ReaderMemories.class);
    private final SettingConfigGetter settings = mock(SettingConfigGetter.class);
    private final ReaderAchievements achievements = mock(ReaderAchievements.class);
    private final ReaderEndpoint endpoint = new ReaderEndpoint(settings, memories, achievements);

    @Test
    void anonymousVisitorsCannotQueryAnAccountEvenWithAnExplicitName() {
        var client = WebTestClient.bindToRouterFunction(endpoint.endpoint()).build();
        client.get().uri("/reader-memories?username=someone").exchange()
            .expectStatus().isUnauthorized();
        client.get().uri("/reader-achievements?username=someone").exchange()
            .expectStatus().isUnauthorized();
        verifyNoInteractions(settings, memories, achievements);
    }

    @Test
    void readsOnlyTheAuthenticatedPrincipalAndPreventsSharedCaching() {
        var reader = CommentNextBadgeIdentity.user("reader").orElseThrow();
        when(settings.getBasicConfig()).thenReturn(Mono.just(new SettingConfigGetter.BasicConfig()));
        when(memories.list(eq(reader), any(), any())).thenReturn(Mono.just(
            new ReaderMemories.Response(true, reader.profileName(), "2026-12-15", List.of())));
        authenticated().get().uri("/reader-memories?username=someone").exchange()
            .expectStatus().isOk()
            .expectHeader().valueMatches(HttpHeaders.CACHE_CONTROL, ".*no-store.*")
            .expectBody().jsonPath("$.readerKey").isEqualTo(reader.profileName())
            .jsonPath("$.items").isArray().jsonPath("$.enabled").isEqualTo(true);
        when(achievements.list(eq(reader), any(), any())).thenReturn(Mono.just(
            new ReaderAchievements.Response(true, reader.profileName(), "读者", List.of(), List.of())));
        authenticated().get().uri("/reader-achievements?username=someone").exchange()
            .expectStatus().isOk().expectHeader().valueMatches(HttpHeaders.CACHE_CONTROL, ".*no-store.*")
            .expectBody().jsonPath("$.readerKey").isEqualTo(reader.profileName())
            .jsonPath("$.badges").isArray().jsonPath("$.displayName").isEqualTo("读者");
    }

    @Test
    void disabledFeatureDoesNotQueryReaderData() {
        var config = new SettingConfigGetter.BasicConfig();
        config.setEnableOnThisDay(false);
        config.setEnableReaderAchievements(false);
        when(settings.getBasicConfig()).thenReturn(Mono.just(config));
        authenticated().get().uri("/reader-memories").exchange().expectStatus().isOk()
            .expectBody().jsonPath("$.enabled").isEqualTo(false).jsonPath("$.items").isEmpty();
        authenticated().get().uri("/reader-achievements").exchange().expectStatus().isOk()
            .expectBody().jsonPath("$.enabled").isEqualTo(false).jsonPath("$.items").isEmpty();
        verifyNoInteractions(memories, achievements);
    }

    private WebTestClient authenticated() {
        var auth = UsernamePasswordAuthenticationToken.authenticated("reader", null, List.of());
        return WebTestClient.bindToRouterFunction(endpoint.endpoint())
            .webFilter((exchange, chain) -> chain.filter(exchange)
                .contextWrite(ReactiveSecurityContextHolder.withAuthentication(auth))).build();
    }
}
