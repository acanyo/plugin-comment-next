package com.xhhao.comment.widget.comment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.xhhao.comment.widget.SettingConfigGetter;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.content.Comment;
import run.halo.app.core.extension.content.Reply;
import run.halo.app.extension.Metadata;
import run.halo.app.extension.ReactiveExtensionClient;

class CommentNextModerationServiceTest {
    private final ReactiveExtensionClient client = mock(ReactiveExtensionClient.class);
    private final SettingConfigGetter settings = mock(SettingConfigGetter.class);
    private final CommentNextModerationService service =
        new CommentNextModerationService(client, settings);

    @Test
    void stampAndModerationAreIndependentAndAnEmptyStampClearsIt() {
        var comment = new Comment();
        comment.setMetadata(new Metadata());
        comment.getMetadata().setName("comment");
        var schedule = "2027-01-01T00:00:00Z";
        comment.getMetadata().setAnnotations(Map.of(
            CommentNextCommentAnnotations.CAPSULE_OPEN_AT, schedule));
        comment.setSpec(new Comment.CommentSpec());
        when(client.fetch(Comment.class, "comment")).thenReturn(Mono.just(comment));
        when(client.update(comment)).thenReturn(Mono.just(comment));

        var stamp = new CommentNextModerationRequest(null, null, null, "神评认证");
        assertThat(service.updateComment("comment", stamp).block().stamp()).isEqualTo("神评认证");
        var pin = new CommentNextModerationRequest(true, true, 3, null);
        assertThat(service.updateComment("comment", pin).block().stamp()).isEqualTo("神评认证");
        var clear = new CommentNextModerationRequest(null, null, null, "");
        assertThat(service.updateComment("comment", clear).block())
            .isEqualTo(new CommentNextModerationState("comment", true, true, 3, ""));
        assertThat(comment.getMetadata().getAnnotations())
            .containsEntry(CommentNextCommentAnnotations.CAPSULE_OPEN_AT, schedule)
            .doesNotContainKey(CommentNextCommentAnnotations.STAMP);
    }

    @Test
    void repliesOnlyAcceptConfiguredCustomStampsAndStoreTheirLabels() {
        var reply = new Reply();
        reply.setMetadata(new Metadata());
        reply.getMetadata().setName("reply");
        reply.setSpec(new Reply.ReplySpec());
        when(client.fetch(Reply.class, "reply")).thenReturn(Mono.just(reply));
        when(client.update(reply)).thenReturn(Mono.just(reply));
        var config = SettingConfigGetter.ReactionConfig.empty().setCustomStamps(List.of(
            new SettingConfigGetter.ReactionConfig.CustomStamp("妙啊", "/stamp.png")));
        when(settings.getReactionConfig()).thenReturn(Mono.just(config));
        var invalid = new CommentNextModerationRequest(true, true, null, "未配置");
        assertThatThrownBy(() -> service.updateReply("reply", invalid).block())
            .isInstanceOf(ResponseStatusException.class).hasMessageContaining("400");
        verify(client, never()).update(reply);
        var request = new CommentNextModerationRequest(null, null, null, " 妙啊 ");
        assertThat(service.updateReply("reply", request).block().stamp()).isEqualTo("妙啊");
        assertThat(reply.getMetadata().getAnnotations())
            .containsEntry(CommentNextCommentAnnotations.STAMP, "妙啊");
    }
}
