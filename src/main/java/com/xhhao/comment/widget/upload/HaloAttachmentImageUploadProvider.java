package com.xhhao.comment.widget.upload;

import com.xhhao.comment.widget.SettingConfigGetter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Mono;
import run.halo.app.core.extension.attachment.Attachment;
import run.halo.app.core.extension.service.AttachmentService;

@Component
@RequiredArgsConstructor
public class HaloAttachmentImageUploadProvider implements ImageUploadProvider {
    private final AttachmentService attachmentService;
    private final UploadLifecycleService lifecycle;

    @Override
    public ImageUploadProviderType type() {
        return ImageUploadProviderType.HALO_ATTACHMENT;
    }

    @Override
    public Mono<ImageUploadResult> upload(ImageUploadRequest request) {
        var haloConfig = request.config().getHaloAttachment();
        if (!StringUtils.hasText(haloConfig.getPolicyName())) {
            return Mono.error(new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "请先配置 Halo 附件存储策略"
            ));
        }

        if (request.credential() == null) return store(request, null);
        var actor = request.actor();
        return Mono.fromCallable(() -> lifecycle.begin(request.credential(), actor.username(),
                UploadIdentity.creatorKey(actor.username(), actor.clientIp())))
            .subscribeOn(reactor.core.scheduler.Schedulers.boundedElastic())
            .flatMap(record -> store(request, record.getMetadata().getName()));
    }

    private Mono<ImageUploadResult> store(ImageUploadRequest request, String uploadId) {
        var haloConfig = request.config().getHaloAttachment();
        return attachmentService.upload(
                request.actor().username(),
                haloConfig.getPolicyName(),
                normalizeGroupName(haloConfig),
                request.file(),
                attachment -> {
                    if (uploadId != null) run.halo.app.extension.MetadataUtil.nullSafeLabels(attachment).put(CommentUpload.LABEL, uploadId);
                }
            )
            .flatMap(this::ensurePermalink)
            .flatMap(attachment -> {
                var result = toResult(request, attachment, uploadId);
                if (uploadId == null) return Mono.just(result);
                return Mono.fromCallable(() -> {
                    lifecycle.attached(uploadId, attachment);
                    lifecycle.uploaded(uploadId, attachment, result.url());
                    return result;
                }).subscribeOn(reactor.core.scheduler.Schedulers.boundedElastic());
            });
    }

    private String normalizeGroupName(SettingConfigGetter.HaloAttachmentUploadConfig haloConfig) {
        return StringUtils.hasText(haloConfig.getGroupName()) ? haloConfig.getGroupName() : null;
    }

    private Mono<Attachment> ensurePermalink(Attachment attachment) {
        var status = attachment.getStatus();
        if (status != null && StringUtils.hasText(status.getPermalink())) {
            return Mono.just(attachment);
        }

        return attachmentService.getPermalink(attachment)
            .doOnNext(permalink -> {
                var currentStatus = attachment.getStatus();
                if (currentStatus == null) {
                    currentStatus = new Attachment.AttachmentStatus();
                    attachment.setStatus(currentStatus);
                }
                currentStatus.setPermalink(permalink.toString());
            })
            .thenReturn(attachment);
    }

    private ImageUploadResult toResult(ImageUploadRequest request, Attachment attachment, String uploadId) {
        var status = attachment.getStatus();
        var spec = attachment.getSpec();
        var url = status == null ? "" : status.getPermalink();
        if (!StringUtils.hasText(url)) {
            throw new ResponseStatusException(
                HttpStatus.BAD_GATEWAY,
                "Halo 附件上传成功但未返回访问地址"
            );
        }

        return new ImageUploadResult(
            url,
            type(),
            spec == null || !StringUtils.hasText(spec.getDisplayName())
                ? request.file().filename()
                : spec.getDisplayName(),
            spec == null ? request.file().headers().getContentLength() : spec.getSize(),
            spec == null ? contentType(request) : spec.getMediaType(),
            attachment.getMetadata() == null ? null : attachment.getMetadata().getName(), uploadId
        );
    }

    private String contentType(ImageUploadRequest request) {
        var contentType = request.file().headers().getContentType();
        return contentType == null ? null : contentType.toString();
    }
}
