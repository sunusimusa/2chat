package com.sunusimusa.twochat;

import android.net.Uri;

/**
 * Exact origin policy for the production WebView and its permission requests.
 */
public final class TrustedWebOriginPolicy {
    private static final String TRUSTED_HOST = "twochat-vg3s.onrender.com";

    private TrustedWebOriginPolicy() {}

    public static boolean isTrustedOrigin(Uri uri) {
        if (uri == null
                || !"https".equalsIgnoreCase(uri.getScheme())
                || !TRUSTED_HOST.equalsIgnoreCase(uri.getHost())
                || uri.getUserInfo() != null) {
            return false;
        }

        int port = uri.getPort();
        return port == -1 || port == 443;
    }

    public static boolean isTrustedUrl(String value) {
        if (value == null || value.trim().isEmpty()) return false;
        try {
            return isTrustedOrigin(Uri.parse(value));
        } catch (RuntimeException ignored) {
            return false;
        }
    }
}
