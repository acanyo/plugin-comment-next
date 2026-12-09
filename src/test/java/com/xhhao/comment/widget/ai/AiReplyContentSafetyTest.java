package com.xhhao.comment.widget.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.ArgumentCaptor;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.content.Reply;
import run.halo.app.extension.Metadata;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.app.plugin.extensionpoint.ExtensionGetter;
import run.halo.contentsafety.api.ContentSafetyService;
import run.halo.contentsafety.api.InspectionReport;
import run.halo.contentsafety.api.InspectionRequest;

class AiReplyContentSafetyTest {
    private final ReactiveExtensionClient client = mock(ReactiveExtensionClient.class);
    private final ExtensionGetter extensions = mock(ExtensionGetter.class);
    private final ContentSafetyService safety = mock(ContentSafetyService.class);
    private final CommentNextAiAssistantProfileResolver profiles = mock(CommentNextAiAssistantProfileResolver.class);
    private final CommentNextAiReplyRecord record = new CommentNextAiReplyRecord();
    private final CommentNextAiReplyRecordService replies = new CommentNextAiReplyRecordService(
        client, null, profiles, null, Optional.of(new ContentSafetyConfiguration().aiReplyContentCheck(extensions)));

    @BeforeEach
    void prepareDraft() {
        var metadata = new Metadata();
        metadata.setName("draft");
        record.setMetadata(metadata);
        record.getSpec().setReplyContent("  茶 & 咖啡\n第二行  ");
        record.getSpec().setCommentName("parent");
        when(profiles.resolve(null, null)).thenReturn(Mono.just(new CommentNextAiAssistantProfile(null, "助手")));
        when(client.fetch(CommentNextAiReplyRecord.class, "draft")).thenReturn(Mono.just(record));
        when(client.update(record)).thenReturn(Mono.just(record));
        when(extensions.getEnabledExtension(ContentSafetyService.class)).thenReturn(Mono.just(safety));
        when(client.create(any(Reply.class))).thenAnswer(call -> {
            Reply reply = call.getArgument(0);
            reply.getMetadata().setName("saved-reply");
            return Mono.just(reply);
        });
    }

    @ParameterizedTest
    @EnumSource(value = InspectionReport.Outcome.class, names = {"PASS", "SKIPPED"})
    void publishesTheInspectedText(InspectionReport.Outcome outcome) {
        when(safety.inspect(any())).thenReturn(report(outcome));
        replies.publish("draft", null).block();

        var request = ArgumentCaptor.forClass(InspectionRequest.class);
        verify(safety).inspect(request.capture());
        assertThat(request.getValue().scene()).isEqualTo("content-safety:comment");
        assertThat(request.getValue().correlationId()).isEqualTo("draft");
        assertThat(request.getValue().inputs()).singleElement()
            .satisfies(input -> assertThat(input.text()).isEqualTo("茶 & 咖啡\n第二行"));
        var saved = ArgumentCaptor.forClass(Reply.class);
        verify(client).create(saved.capture());
        assertThat(saved.getValue().getSpec().getContent()).isEqualTo("茶 &amp; 咖啡<br>第二行");
        assertThat(record.getSpec().getReplyName()).isEqualTo("saved-reply");
    }

    @ParameterizedTest
    @EnumSource(value = InspectionReport.Outcome.class, names = {"BLOCK", "ERROR"})
    void recordsFailureWithoutPublishing(InspectionReport.Outcome outcome) {
        when(safety.inspect(any())).thenReturn(report(outcome));
        assertRejected(outcome == InspectionReport.Outcome.BLOCK ? 422 : 503);
    }

    @Test
    void failsClosedWhenTheServiceReturnsNoReport() {
        when(safety.inspect(any())).thenReturn(Mono.empty());
        assertRejected(503);
    }

    @Test
    void failsClosedWhenTheServiceIsUnavailable() {
        when(safety.inspect(any())).thenReturn(Mono.error(new IllegalStateException("offline")));
        assertRejected(503);
    }

    @Test
    void publishesWhenNoContentSafetyExtensionIsEnabled() {
        when(extensions.getEnabledExtension(ContentSafetyService.class)).thenReturn(Mono.empty());
        replies.publish("draft", null).block();
        verify(client).create(any(Reply.class));
    }

    private void assertRejected(int status) {
        assertThatThrownBy(() -> replies.publish("draft", null).block())
            .isInstanceOfSatisfying(ResponseStatusException.class,
                error -> assertThat(error.getStatusCode().value()).isEqualTo(status));
        verify(client, never()).create(any(Reply.class));
        assertThat(record.getSpec().getStatus()).isEqualTo("FAILED");
    }

    private Mono<InspectionReport> report(InspectionReport.Outcome outcome) {
        return Mono.just(new InspectionReport(outcome, "record", "1", "reason", null, List.of()));
    }
}
