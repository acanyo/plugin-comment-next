package com.xhhao.comment.widget.ai;

import reactor.core.publisher.Mono;

@FunctionalInterface
interface AiReplyContentCheck {
    Mono<Void> inspect(String recordName, String text);
}
