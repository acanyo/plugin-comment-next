package com.xhhao.comment.widget.ai;

import java.util.List;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Mono;
import run.halo.app.plugin.extensionpoint.ExtensionGetter;
import run.halo.contentsafety.api.ContentSafetyService;
import run.halo.contentsafety.api.InspectionInput;
import run.halo.contentsafety.api.InspectionRejectedException;
import run.halo.contentsafety.api.InspectionReport;
import run.halo.contentsafety.api.InspectionRequest;

@Configuration(proxyBeanMethods = false)
@ConditionalOnClass(name = "run.halo.contentsafety.api.ContentSafetyService")
class ContentSafetyConfiguration {
    private static final String COMMENT_SCENE = "content-safety:comment";

    @Bean
    AiReplyContentCheck aiReplyContentCheck(ExtensionGetter extensions) {
        return (recordName, text) -> extensions.getEnabledExtension(ContentSafetyService.class)
            .flatMap(service -> service.inspect(new InspectionRequest(COMMENT_SCENE,
                    "PluginCommentNext:ai", null, recordName,
                    List.of(new InspectionInput("content", text, null, null))))
                .switchIfEmpty(Mono.error(new IllegalStateException("Missing content safety report")))
                .doOnNext(InspectionReport::requireAllowed))
            .onErrorMap(ContentSafetyConfiguration::inspectionFailure)
            .then();
    }

    private static ResponseStatusException inspectionFailure(Throwable error) {
        if (error instanceof InspectionRejectedException rejected
            && rejected.report().outcome() == InspectionReport.Outcome.BLOCK) {
            return new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT,
                "AI 回复未通过内容安全检查。", error);
        }
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
            "内容安全检查未完成，请稍后重试。", error);
    }
}
