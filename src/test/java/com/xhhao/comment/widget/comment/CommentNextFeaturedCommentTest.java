package com.xhhao.comment.widget.comment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.xhhao.comment.widget.SettingConfigGetter;
import com.xhhao.comment.widget.interactionplus.AuthorIdentityLoader;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Sort;
import org.springframework.mock.web.reactive.function.server.MockServerRequest;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import run.halo.app.content.comment.CommentSubject;
import run.halo.app.core.extension.content.Comment;
import run.halo.app.core.extension.content.Post;
import run.halo.app.core.extension.content.Reply;
import run.halo.app.core.extension.content.SinglePage;
import run.halo.app.extension.GroupVersionKind;
import run.halo.app.extension.ListOptions;
import run.halo.app.extension.Metadata;
import run.halo.app.extension.ReactiveExtensionClient;
import run.halo.app.extension.Ref;
import run.halo.app.plugin.extensionpoint.ExtensionGetter;

class CommentNextFeaturedCommentTest {

    private final ReactiveExtensionClient client = mock(ReactiveExtensionClient.class);
    private final CommentNextAccessService access = mock(CommentNextAccessService.class);
    private final CommentNextAuthorService authors = mock(CommentNextAuthorService.class);
    private final CommentNextCounterService counters = mock(CommentNextCounterService.class);
    private final ExtensionGetter extensionGetter = mock(ExtensionGetter.class);
    private final CommentNextFeaturedSubjectResolver resolver =
        new CommentNextFeaturedSubjectResolver(client, extensionGetter);
    private final CommentNextCommentService service = new CommentNextCommentService(
        client,
        access,
        authors,
        new CommentNextCommentMapper(authors, mock(SettingConfigGetter.class)),
        counters,
        resolver
    );

    @BeforeEach
    void setUp() {
        when(access.getCurrentAccess()).thenReturn(Mono.just(
            new CommentNextAccessContext("admin", true)));
        when(authors.badgeContext()).thenReturn(Mono.just(
            new CommentNextBadgeContext(null, AuthorIdentityLoader.disabled())));
        when(authors.resolve(any(), any())).thenReturn(Mono.just(
            new CommentNextAuthor("reader", "青栀", "/avatar.png", "Email", "anonymous", 3,
                List.of(), null)));
        when(counters.fetchUpvotes(any(), anyCollection()))
            .thenReturn(Mono.just(Map.of("c-public", 12, "r-featured", 5)));
        when(extensionGetter.getEnabledExtensions(CommentSubject.class)).thenReturn(Flux.empty());
        when(client.fetch(Post.class, "post-1")).thenReturn(Mono.empty());
        when(client.fetch(SinglePage.class, "page-1")).thenReturn(Mono.empty());
    }

    @Test
    void resolvesSubjectMetadataAndDirectCommentLinksForFeaturedItems() {
        var postRef = Ref.of("post-1", new GroupVersionKind("content.halo.run", "v1alpha1", "Post"));
        var pageRef = Ref.of("page-1", new GroupVersionKind("content.halo.run", "v1alpha1", "SinglePage"));

        var featuredComment = featuredComment("c-public", postRef, true, false,
            "2026-12-10T08:00:00Z");
        var parentComment = comment("c-parent", pageRef, true, false, false,
            "2026-12-09T08:00:00Z");
        var featuredReply = featuredReply("r-featured", "c-parent", true, false,
            "2026-12-11T08:00:00Z");

        when(client.listAll(any(Class.class), any(ListOptions.class), any(Sort.class)))
            .thenAnswer(invocation -> {
                Class<?> type = invocation.getArgument(0);
                if (type == Comment.class) {
                    return Flux.just(featuredComment, parentComment);
                }
                if (type == Reply.class) {
                    return Flux.just(featuredReply);
                }
                return Flux.empty();
            });

        var post = new Post();
        post.setMetadata(new Metadata());
        post.getMetadata().setName("post-1");
        post.setSpec(new Post.PostSpec());
        post.getSpec().setTitle("Halo 评论组件实践");
        post.setStatus(new Post.PostStatus());
        post.getStatus().setPermalink("/archives/halo-comment");
        when(client.fetch(Post.class, "post-1")).thenReturn(Mono.just(post));

        @SuppressWarnings("unchecked")
        CommentSubject<SinglePage> pageSubject = mock(CommentSubject.class);
        when(pageSubject.supports(any())).thenAnswer(inv -> {
            Ref ref = inv.getArgument(0);
            return ref != null && "SinglePage".equals(ref.getKind());
        });
        when(pageSubject.getSubjectDisplay("page-1")).thenReturn(Mono.just(
            new CommentSubject.SubjectDisplay("关于本站", "/about#top", "页面")));
        when(extensionGetter.getEnabledExtensions(CommentSubject.class))
            .thenReturn(Flux.just(pageSubject));

        var request = MockServerRequest.builder()
            .queryParam("page", "1")
            .queryParam("size", "10")
            .queryParam("publicOnly", "true")
            .build();

        var result = service.listFeatured(new CommentNextFeaturedCommentQuery(request)).block();

        assertEquals(2, result.path("total").asInt());
        var first = result.path("items").get(0);
        assertEquals("r-featured", first.path("metadata").path("name").asText());
        assertEquals("关于本站", first.path("subjectTitle").asText());
        assertEquals("/about#top", first.path("subjectUrl").asText());
        assertEquals("页面", first.path("subjectKindName").asText());
        assertEquals("/about#halo-comment=c-parent&reply=r-featured",
            first.path("commentUrl").asText());

        var second = result.path("items").get(1);
        assertEquals("c-public", second.path("metadata").path("name").asText());
        assertEquals("Halo 评论组件实践", second.path("subjectTitle").asText());
        assertEquals("/archives/halo-comment", second.path("subjectUrl").asText());
        assertEquals("文章", second.path("subjectKindName").asText());
        assertEquals("/archives/halo-comment#halo-comment=c-public",
            second.path("commentUrl").asText());
    }

    @Test
    void publicOnlyExcludesPrivateAndUnapprovedFeaturedCommentsEvenForModerators() {
        var postRef = Ref.of("post-1", new GroupVersionKind("content.halo.run", "v1alpha1", "Post"));
        var publicItem = featuredComment("c-public", postRef, true, false,
            "2026-12-10T08:00:00Z");
        var privateItem = featuredComment("c-private", postRef, true, true,
            "2026-12-11T08:00:00Z");
        var pendingItem = featuredComment("c-pending", postRef, false, false,
            "2026-12-12T08:00:00Z");

        when(client.listAll(any(Class.class), any(ListOptions.class), any(Sort.class)))
            .thenAnswer(invocation -> {
                Class<?> type = invocation.getArgument(0);
                if (type == Comment.class) {
                    return Flux.just(publicItem, privateItem, pendingItem);
                }
                return Flux.empty();
            });

        var publicRequest = MockServerRequest.builder()
            .queryParam("publicOnly", "true")
            .build();
        var publicResult = service.listFeatured(
            new CommentNextFeaturedCommentQuery(publicRequest)).block();

        assertEquals(1, publicResult.path("total").asInt());
        assertEquals("c-public",
            publicResult.path("items").get(0).path("metadata").path("name").asText());

        var adminRequest = MockServerRequest.builder().build();
        var adminResult = service.listFeatured(
            new CommentNextFeaturedCommentQuery(adminRequest)).block();
        assertEquals(3, adminResult.path("total").asInt());
    }

    @Test
    void rejectsUnsafeSubjectUrlsWhenBuildingCommentUrl() {
        assertEquals("", CommentNextFeaturedSubjectResolver.safeUrl("javascript:alert(1)"));
        assertEquals("", CommentNextFeaturedSubjectResolver.safeUrl("//evil.example/path"));
        assertEquals("/posts/hello#halo-comment=c-1",
            CommentNextFeaturedSubjectResolver.buildCommentUrl(
                "/posts/hello", "comment", "c-1", ""));
        assertFalse(CommentNextFeaturedSubjectResolver.buildCommentUrl(
            "javascript:alert(1)", "comment", "c-1", "").contains("javascript"));
    }

    private Comment featuredComment(String name, Ref ref, boolean approved, boolean hidden,
        String featuredAt) {
        return comment(name, ref, approved, hidden, true, featuredAt);
    }

    private Comment comment(String name, Ref ref, boolean approved, boolean hidden,
        boolean featured, String time) {
        var comment = new Comment();
        var metadata = new Metadata();
        metadata.setName(name);
        if (featured) {
            metadata.setAnnotations(Map.of(
                CommentNextCommentAnnotations.FEATURED, "true",
                CommentNextCommentAnnotations.FEATURED_AT, time
            ));
        }
        comment.setMetadata(metadata);

        var spec = new Comment.CommentSpec();
        spec.setSubjectRef(ref);
        spec.setApproved(approved);
        spec.setHidden(hidden);
        spec.setContent("<p>很赞的观点</p>");
        spec.setCreationTime(Instant.parse(time));
        var owner = new Comment.CommentOwner();
        owner.setKind(Comment.CommentOwner.KIND_EMAIL);
        owner.setName("reader@example.com");
        owner.setDisplayName("青栀");
        spec.setOwner(owner);
        comment.setSpec(spec);
        return comment;
    }

    private Reply featuredReply(String name, String parentName, boolean approved, boolean hidden,
        String time) {
        var reply = new Reply();
        var metadata = new Metadata();
        metadata.setName(name);
        metadata.setAnnotations(Map.of(
            CommentNextCommentAnnotations.FEATURED, "true",
            CommentNextCommentAnnotations.FEATURED_AT, time
        ));
        reply.setMetadata(metadata);

        var spec = new Reply.ReplySpec();
        spec.setCommentName(parentName);
        spec.setApproved(approved);
        spec.setHidden(hidden);
        spec.setContent("<p>这是一条精选回复</p>");
        spec.setCreationTime(Instant.parse(time));
        var owner = new Comment.CommentOwner();
        owner.setKind(Comment.CommentOwner.KIND_EMAIL);
        owner.setName("reader@example.com");
        owner.setDisplayName("青栀");
        spec.setOwner(owner);
        reply.setSpec(spec);
        return reply;
    }
}
