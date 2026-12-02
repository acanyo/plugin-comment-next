package com.xhhao.comment.widget.iplocation;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;

class IpLocationResolverTest {
    @Test
    void readsBothBundledDatabasesWithoutANetworkProvider() throws Exception {
        var resolver = new IpLocationResolver();
        try {
            assertFalse(resolver.resolve("8.8.8.8").isBlank());
            assertFalse(resolver.resolve("2001:4860:4860::8888").isBlank());
            assertEquals("", resolver.resolve("127.0.0.1"));
            assertEquals("", resolver.resolve("fc00::1"));
            assertEquals("", resolver.resolve("localhost"));
        } finally {
            resolver.close();
        }
    }
}
