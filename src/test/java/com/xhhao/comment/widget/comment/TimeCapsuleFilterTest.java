package com.xhhao.comment.widget.comment;

import static com.xhhao.comment.widget.comment.CommentNextCommentAnnotations.CAPSULE_OPEN_AT;
import static com.xhhao.comment.widget.comment.TimeCapsuleFilter.OPEN_AT_HEADER;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.xhhao.comment.widget.SettingConfigGetter;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.test.web.reactive.server.WebTestClient;
import org.springframework.web.reactive.function.server.RouterFunctions;
import org.springframework.web.reactive.function.server.ServerResponse;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.content.Comment;
import run.halo.app.extension.Metadata;
import run.halo.app.extension.ReactiveExtensionClient;

class TimeCapsuleFilterTest {
    private static final String PATH = "/apis/api.halo.run/v1alpha1/comments";
    private static final String REQUEST = "{\"hidden\":true,\"raw\":\"hello\",\"content\":\"hello\"}";
    private static final String CREATED = """
        {"kind":"Comment","metadata":{"name":"created","annotations":{"other":"ok"}},
         "spec":{"hidden":true,"content":"hello"}}
        """;
    private final String due = Instant.now().plusSeconds(3600).toString();
    private final SettingConfigGetter settings = mock(SettingConfigGetter.class);
    private final ReactiveExtensionClient client = mock(ReactiveExtensionClient.class);
    private final TimeCapsuleFilter filter = new TimeCapsuleFilter(settings, client);
    private final SettingConfigGetter.BasicConfig basic = new SettingConfigGetter.BasicConfig();
    private final Comment saved = new Comment();

    @BeforeEach
    void setUp() {
        basic.setEnableTimeCapsule(true);
        when(settings.getBasicConfig()).thenReturn(Mono.just(basic));
        saved.setMetadata(new Metadata());
        saved.getMetadata().setName("created");
        saved.getMetadata().setAnnotations(Map.of("other", "ok"));
        saved.setSpec(new Comment.CommentSpec());
        saved.getSpec().setHidden(true);
        when(client.fetch(Comment.class, "created")).thenReturn(Mono.just(saved));
        when(client.update(saved)).thenReturn(Mono.just(saved));
    }

    private MockServerWebExchange request(String path, String time, String body) {
        return MockServerWebExchange.from(MockServerHttpRequest.post(path)
            .header(OPEN_AT_HEADER, time).body(body));
    }

    private WebFilterChain respond(HttpStatus status, String body) {
        return exchange -> CommentNextRequestBody.read(exchange).flatMap(bytes -> {
            assertThat(new String(bytes, StandardCharsets.UTF_8)).isEqualTo(REQUEST);
            var response = exchange.getResponse();
            response.setStatusCode(status);
            var data = body.getBytes(StandardCharsets.UTF_8);
            response.getHeaders().setContentLength(data.length);
            return response.writeWith(Mono.just(response.bufferFactory().wrap(data)));
        });
    }

    @Test
    void schedulesOnlyTheNewlyCreatedHiddenCommentAndConfirmsItToTheAuthor() throws Exception {
        var exchange = request(PATH, due, REQUEST);
        filter.filter(exchange, respond(HttpStatus.OK, CREATED)).block();
        verify(client).update(saved);
        assertThat(saved.getSpec().getHidden()).isTrue();
        assertThat(saved.getMetadata().getAnnotations())
            .containsEntry(CAPSULE_OPEN_AT, due).containsEntry("other", "ok");
        var response = exchange.getResponse();
        var body = response.getBodyAsString().block();
        assertThat(response.getHeaders().getContentLength())
            .isEqualTo(body.getBytes(StandardCharsets.UTF_8).length);
        var annotations = new ObjectMapper().readTree(body).path("metadata").path("annotations");
        assertThat(annotations.path(CAPSULE_OPEN_AT).asText()).isEqualTo(due);
        assertThat(annotations.path("other").asText()).isEqualTo("ok");
    }

    @Test
    void confirmsSerializedHaloCommentsThroughTheWebFluxResponseWriter() {
        var router = RouterFunctions.route().POST(PATH, request -> request.bodyToMono(String.class)
            .filter(REQUEST::equals)
            .flatMap(body -> ServerResponse.ok().bodyValue(saved))
            .switchIfEmpty(ServerResponse.badRequest().build())).build();
        WebTestClient.bindToRouterFunction(router)
            .webFilter(filter::filter)
            .build()
            .post().uri(PATH).header(OPEN_AT_HEADER, due)
            .bodyValue(REQUEST)
            .exchange()
            .expectStatus().isOk()
            .expectBody()
            .jsonPath("$.spec.hidden").isEqualTo(true)
            .jsonPath("$.metadata.annotations['" + CAPSULE_OPEN_AT + "']").isEqualTo(due);
        verify(client).update(saved);
    }

    @Test
    void leavesOrdinaryCommentsAndRejectedSubmissionsUntouched() {
        var ordinary = MockServerWebExchange.from(MockServerHttpRequest.post(PATH).body(REQUEST));
        filter.filter(ordinary, respond(HttpStatus.OK, CREATED)).block();
        assertThat(ordinary.getResponse().getBodyAsString().block()).isEqualTo(CREATED);
        var denied = request(PATH, due, REQUEST);
        filter.filter(denied, respond(HttpStatus.FORBIDDEN, "denied")).block();
        assertThat(denied.getResponse().getBodyAsString().block()).isEqualTo("denied");
        verifyNoInteractions(client);
    }

    @Test
    void rejectsRepliesDisabledFeaturePublicPayloadAndOutOfRangeDatesBeforeCreation() {
        var chain = mock(WebFilterChain.class);
        for (var exchange : java.util.List.of(
            request(PATH + "/comment/reply", due, REQUEST),
            request(PATH, due, "{\"hidden\":false}"),
            request(PATH, due, "{}"),
            request(PATH, "invalid", REQUEST),
            request(PATH, Instant.now().plusSeconds(20).toString(), REQUEST),
            request(PATH, Instant.now().plus(Duration.ofDays(366)).toString(), REQUEST)
        )) {
            assertThatThrownBy(() -> filter.filter(exchange, chain).block())
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("400");
        }
        basic.setEnableTimeCapsule(false);
        assertThatThrownBy(() -> filter.filter(request(PATH, due, REQUEST), chain).block())
            .isInstanceOf(ResponseStatusException.class).hasMessageContaining("403");
        verifyNoInteractions(client, chain);
    }

    @Test
    void doesNotConfirmOrResubmitWhenSavingTheScheduleFails() {
        when(client.update(saved)).thenReturn(Mono.error(new IllegalStateException("storage")));
        var exchange = request(PATH, due, REQUEST);
        filter.filter(exchange, respond(HttpStatus.OK, CREATED)).block();
        assertThat(exchange.getResponse().getBodyAsString().block()).isEqualTo(CREATED);
        verify(client).update(saved);
    }
}
