package com.sunusimusa.twochat;

import java.net.URI;
import java.net.URISyntaxException;

/**
 * Exact origin policy for the production WebView and its permission requests.
 */
public final class TrustedWebOriginPolicy {
    private static final String TRUSTED_HOST = "twochat-vg3s.onrender.com";

    private TrustedWebOriginPolicy() {}

    public static boolean isTrustedUrl(String value) {
        if (value == null || value.trim().isEmpty()) return false;
        try {
            URI uri = new URI(value.trim());
            String scheme = uri.getScheme();
            String host = uri.getHost();
            int port = uri.getPort();
            return scheme != null
                    && "https".equalsIgnoreCase(scheme)
                    && host != null
                    && TRUSTED_HOST.equalsIgnoreCase(host)
                    && uri.getRawUserInfo() == null
                    && (port == -1 || port == 443);
        } catch (URISyntaxException | IllegalArgumentException ignored) {
            return false;
        }
    }
}
