package com.xhhao.comment.widget.security.email;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import lombok.Data;

/** Private settings for email checks on anonymous comment submissions. */
@Data
@JsonIgnoreProperties(ignoreUnknown = true)
public class CommentNextEmailRestrictionConfig {

    public static final String GROUP = "emailRestriction";

    private static final Set<String> EXAMPLE_DOMAINS = Set.of(
        "example.com", "example.net", "example.org", "example", "invalid", "test", "localhost"
    );

    private boolean enabled = true;
    private boolean blockExampleEmails = true;
    private boolean protectAdminEmails = true;
    private List<BlockedEmail> blockedEmails = new ArrayList<>();
    private List<BlockedDomain> blockedDomains = new ArrayList<>();

    public void setBlockedEmails(List<BlockedEmail> blockedEmails) {
        this.blockedEmails = blockedEmails == null ? new ArrayList<>() : blockedEmails;
    }

    public void setBlockedDomains(List<BlockedDomain> blockedDomains) {
        this.blockedDomains = blockedDomains == null ? new ArrayList<>() : blockedDomains;
    }

    boolean blocks(String normalizedEmail) {
        if (blockedEmails.stream().filter(item -> item != null)
            .anyMatch(item -> normalize(item.email()).equals(normalizedEmail))) {
            return true;
        }
        var at = normalizedEmail.lastIndexOf('@');
        var domain = at < 0 ? "" : normalizedEmail.substring(at + 1);
        return (blockExampleEmails && EXAMPLE_DOMAINS.stream().anyMatch(rule -> matchesDomain(domain, rule)))
            || blockedDomains.stream().filter(Objects::nonNull)
                .map(item -> normalize(item.domain()))
                .anyMatch(rule -> matchesDomain(domain, rule));
    }

    private static boolean matchesDomain(String domain, String rule) {
        return !rule.isEmpty() && (domain.equals(rule) || domain.endsWith("." + rule));
    }

    static String normalize(String value) {
        return value == null ? "" : value.strip().toLowerCase(Locale.ROOT);
    }

    public record BlockedEmail(String email) {
    }

    public record BlockedDomain(String domain) {
    }
}
