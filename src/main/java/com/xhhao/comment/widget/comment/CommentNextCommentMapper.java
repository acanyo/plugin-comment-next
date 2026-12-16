package com.xhhao.comment.widget.comment;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.xhhao.comment.utils.JsonUtils;
import com.xhhao.comment.widget.SettingConfigGetter;
import com.xhhao.comment.widget.identity.CommentNextEmailHash;
import com.xhhao.comment.widget.iplocation.CommentNextIpLocationAnnotation;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.content.Comment;
import run.halo.app.core.extension.content.Reply;
import run.halo.app.extension.ListResult;
import run.halo.app.extension.MetadataOperator;

@Component
@RequiredArgsConstructor
class CommentNextCommentMapper {

    private final CommentNextAuthorService authorService;

    private final SettingConfigGetter settings;

    private final ObjectMapper objectMapper = JsonUtils.createObjectMapper();

    Mono<ObjectNode> toCommentNode(Comment comment, CommentNextBadgeContext badgeContext,
        int upvotes) {
        var spec = comment.getSpec();
        var commentNode = objectMapper.createObjectNode();
        commentNode.set("metadata", publicMetadata(comment.getMetadata()));
        commentNode.set("spec", sanitizedCommentSpec(spec));
        commentNode.set("status", objectMapper.valueToTree(comment.getStatus()));
        commentNode.set("stats", statsNode(upvotes));
        applyModerationState(commentNode, comment.getMetadata(), spec);

        return Mono.zip(
                authorService.resolve(spec.getOwner(), badgeContext),
                visibleIpLocation(comment.getMetadata())
            )
            .map(tuple -> {
                commentNode.set("owner", ownerNode(tuple.getT1()));
                applyIpLocation(commentNode, tuple.getT2());
                return commentNode;
            });
    }

    Mono<ObjectNode> toReplyNode(Reply reply, CommentNextBadgeContext badgeContext,
        int upvotes) {
        var spec = reply.getSpec();
        var replyNode = objectMapper.createObjectNode();
        replyNode.set("metadata", publicMetadata(reply.getMetadata()));
        replyNode.set("spec", sanitizedReplySpec(spec));
        replyNode.set("status", objectMapper.valueToTree(reply.getStatus()));
        replyNode.set("stats", statsNode(upvotes));
        applyModerationState(replyNode, reply.getMetadata(), spec);

        return Mono.zip(
                authorService.resolve(reply.getSpec().getOwner(), badgeContext),
                visibleIpLocation(reply.getMetadata())
            )
            .map(tuple -> {
                replyNode.set("owner", ownerNode(tuple.getT1()));
                applyIpLocation(replyNode, tuple.getT2());
                return replyNode;
            });
    }

    ObjectNode pageNode(ListResult<?> page, java.util.List<ObjectNode> items) {
        return pageNode(page, items, "");
    }

    ObjectNode commentPageNode(ListResult<?> page, java.util.List<ObjectNode> items,
        java.util.List<ObjectNode> pinnedItems, String firstCommentName) {
        var pageNode = pageNode(page, items, firstCommentName);
        var pinnedNodes = pageNode.putArray("pinnedItems");
        pinnedItems.forEach(pinnedNodes::add);
        return pageNode;
    }

    ObjectNode pageNode(ListResult<?> page, java.util.List<ObjectNode> items,
        String firstCommentName) {
        var pageNode = objectMapper.createObjectNode();
        pageNode.put("page", page.getPage());
        pageNode.put("size", page.getSize());
        pageNode.put("total", page.getTotal());
        pageNode.put("totalPages", page.getTotalPages());
        pageNode.put("hasNext", page.hasNext());
        pageNode.put("hasPrevious", page.hasPrevious());
        pageNode.put("first", page.isFirst());
        pageNode.put("last", page.isLast());
        if (StringUtils.hasText(firstCommentName)) {
            pageNode.put("firstCommentName", firstCommentName);
        }
        ArrayNode itemNodes = pageNode.putArray("items");
        items.forEach(itemNodes::add);
        return pageNode;
    }

    private ObjectNode ownerNode(CommentNextAuthor author) {
        var ownerNode = objectMapper.createObjectNode();
        ownerNode.put("displayName", author.displayName());
        if (StringUtils.hasText(author.avatar())) {
            ownerNode.put("avatar", author.avatar());
        }
        if (StringUtils.hasText(author.kind())) {
            ownerNode.put("kind", author.kind());
        }
        if (StringUtils.hasText(author.role())) {
            ownerNode.put("role", author.role());
        }
        ownerNode.put("activeCommentCount", author.activeCommentCount());
        var badges = ownerNode.putArray("badges");
        author.badges().forEach(badge -> badges.add(objectMapper.valueToTree(badge)));
        if (author.identity() != null && !author.identity().isEmpty()) {
            ownerNode.set("identity", author.identity());
        }
        return ownerNode;
    }

    private ObjectNode sanitizedCommentSpec(Comment.CommentSpec spec) {
        var specNode = objectMapper.<ObjectNode>valueToTree(spec);
        specNode.remove("ipAddress");
        specNode.remove("location");
        specNode.set("owner", sanitizedOwnerRef(spec.getOwner()));
        return specNode;
    }

    private JsonNode publicMetadata(MetadataOperator metadata) {
        JsonNode node = objectMapper.valueToTree(metadata);
        if (node.get("annotations") instanceof ObjectNode annotations) {
            annotations.remove(CommentNextIpLocationAnnotation.NAME);
        }
        return node;
    }

    private Mono<String> visibleIpLocation(MetadataOperator metadata) {
        var location = CommentNextIpLocationAnnotation.read(metadata);
        if (location.isEmpty()) {
            return Mono.just("");
        }
        return settings.getIpLocationConfig().map(config -> config.isEnabled() ? location : "");
    }

    private ObjectNode sanitizedReplySpec(Reply.ReplySpec spec) {
        var specNode = objectMapper.<ObjectNode>valueToTree(spec);
        specNode.remove("ipAddress");
        specNode.remove("location");
        specNode.set("owner", sanitizedOwnerRef(spec.getOwner()));
        return specNode;
    }

    private ObjectNode sanitizedOwnerRef(Comment.CommentOwner owner) {
        var ownerNode = objectMapper.createObjectNode();
        if (owner == null) {
            ownerNode.put("name", "");
            ownerNode.put("kind", Comment.CommentOwner.KIND_EMAIL);
            return ownerNode;
        }

        ownerNode.put("name", "");
        ownerNode.put("displayName", owner.getDisplayName());
        ownerNode.put("kind", owner.getKind());

        var annotations = objectMapper.createObjectNode();
        var website = owner.getAnnotation(Comment.CommentOwner.WEBSITE_ANNO);
        if (StringUtils.hasText(website)) {
            annotations.put(Comment.CommentOwner.WEBSITE_ANNO, website);
        }
        if (Comment.CommentOwner.KIND_EMAIL.equals(owner.getKind())) {
            var emailHash = CommentNextEmailHash.fromEmail(owner.getName());
            if (emailHash != null) {
                annotations.put(Comment.CommentOwner.EMAIL_HASH_ANNO, emailHash);
            }
        }
        ownerNode.set("annotations", annotations);
        return ownerNode;
    }

    private ObjectNode statsNode(int upvotes) {
        var statsNode = objectMapper.createObjectNode();
        statsNode.put("upvote", Math.max(upvotes, 0));
        return statsNode;
    }

    private void applyModerationState(ObjectNode node, MetadataOperator metadata,
        Comment.BaseCommentSpec spec) {
        node.put("top", spec != null && Boolean.TRUE.equals(spec.getTop()));
        node.put("priority", spec == null || spec.getPriority() == null ? 0 : spec.getPriority());
        node.put("featured", isFeatured(metadata));
        if (metadata != null) {
            var stamp = CommentNextModerationState.stampOf(metadata.getAnnotations());
            if (StringUtils.hasText(stamp)) {
                node.put("stamp", stamp);
            }
        }
    }

    /**
     * 属地是解析后的聚合信息，原始 IP 仍然不会返回给前台。
     */
    private void applyIpLocation(ObjectNode node, String ipLocation) {
        if (!StringUtils.hasText(ipLocation)) {
            return;
        }

        if (node.get("spec") instanceof ObjectNode specNode) {
            specNode.put("ipLocation", ipLocation);
        }
    }

    private boolean isFeatured(MetadataOperator metadata) {
        var annotations = metadata == null ? null : metadata.getAnnotations();
        return annotations != null
            && Boolean.parseBoolean(annotations.get(CommentNextCommentAnnotations.FEATURED));
    }
}
