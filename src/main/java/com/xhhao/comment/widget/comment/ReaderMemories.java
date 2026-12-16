package com.xhhao.comment.widget.comment;

import com.xhhao.comment.widget.badge.CommentNextBadgeIdentity;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import reactor.core.publisher.Mono;

@Service
@RequiredArgsConstructor
class ReaderMemories {
    private static final int MAX_ITEMS = 10;
    private static final int MAX_LENGTH = 120;
    private final ReaderHistory history;

    Mono<Response> list(CommentNextBadgeIdentity reader, LocalDate today, ZoneId zone) {
        return history.visits(reader.identity(), instant -> {
                var day = instant.atZone(zone).toLocalDate();
                return day.getYear() < today.getYear() && day.getMonth() == today.getMonth()
                    && day.getDayOfMonth() == today.getDayOfMonth();
            })
            .filter(visit -> StringUtils.hasText(visit.title())
                && StringUtils.hasText(CommentNextFeaturedSubjectResolver.safeUrl(visit.permalink())))
            .sort(Comparator.comparing((ReaderHistory.Visit v) -> v.entry().at()).reversed()
                .thenComparing(v -> v.entry().id()))
            .take(MAX_ITEMS)
            .map(visit -> {
                var entry = visit.entry();
                var day = entry.at().atZone(zone).toLocalDate();
                var type = entry.parent() == null ? "comment" : "reply";
                var url = CommentNextFeaturedSubjectResolver.buildCommentUrl(visit.permalink(),
                    type, entry.id(), entry.parent());
                return new Memory(entry.id(), type, day.getYear(), today.getYear() - day.getYear(),
                    ChronoUnit.DAYS.between(day, today), excerpt(entry.content()), visit.title(), url);
            })
            .collectList().map(items -> new Response(true, reader.profileName(), today.toString(), items));
    }

    private String excerpt(String html) {
        var text = CommentPreview.text(html);
        if (!StringUtils.hasText(text)) {
            return "［图片或表情］";
        }
        return text.codePointCount(0, text.length()) > MAX_LENGTH
            ? text.substring(0, text.offsetByCodePoints(0, MAX_LENGTH)) + "…" : text;
    }

    record Response(boolean enabled, String readerKey, String today, List<Memory> items) {
    }

    record Memory(String id, String type, int year, int yearsAgo, long daysAgo,
                  String excerpt, String articleTitle, String url) {
    }
}
