package com.xhhao.comment.widget.ai;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.xhhao.comment.widget.SettingConfigGetter;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.dao.OptimisticLockingFailureException;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.content.Comment;
import run.halo.app.extension.Metadata;
import run.halo.app.extension.ReactiveExtensionClient;

class CommentNextAiMentionServiceTest {

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"  ", "  助手 & 编辑部\n第二行  "})
    void savesTheGeneratedMentionReplyWithItsOptionalSignature(String signature) {
        var client = mock(ReactiveExtensionClient.class);
        var settings = mock(SettingConfigGetter.class);
        var profiles = mock(CommentNextAiAssistantProfileResolver.class);
        var ai = mock(CommentNextAiService.class);
        var records = mock(CommentNextAiReplyRecordService.class);
        var service = new CommentNextAiMentionService(client, settings, profiles, ai, records);

        when(client.fetch(Comment.class, "question")).thenAnswer(call -> Mono.just(question()));
        when(client.update(any(Comment.class)))
            .thenReturn(Mono.error(new OptimisticLockingFailureException("concurrent moderation")))
            .thenAnswer(call -> Mono.just(call.<Comment>getArgument(0)));

        var config = SettingConfigGetter.AiConfig.empty()
            .setEnabled(true).setAllowAnonymous(true).setMentionAutoReplyEnabled(true);
        config.getMention().setReplySignature(signature);
        var assistant = new CommentNextAiAssistantProfile(null, "助手");
        when(settings.getAiConfig()).thenReturn(Mono.just(config));
        when(profiles.resolve(config)).thenReturn(Mono.just(assistant));
        when(ai.generateMentionReply(eq(config), any())).thenReturn(Mono.just("你好！"));
        when(records.createMentionReplyRecord(eq("question"), eq("question"), isNull(),
            any(), any(), eq(assistant))).thenReturn(Mono.just(new CommentNextAiReplyRecord()));

        service.reconcileComment("question").block();

        var expected = signature == null || signature.isBlank()
            ? "你好！" : "你好！\n\n助手 & 编辑部\n第二行";
        verify(records).createMentionReplyRecord(eq("question"), eq("question"), isNull(),
            any(), eq(expected), eq(assistant));
        verify(ai).generateMentionReply(eq(config), any());
    }

    private Comment question() {
        var comment = new Comment();
        comment.setMetadata(new Metadata());
        comment.getMetadata().setName("question");
        comment.setSpec(new Comment.CommentSpec());
        comment.getSpec().setApproved(true);
        comment.getSpec().setContent("<p>@助手 你好</p>");
        return comment;
    }
}
