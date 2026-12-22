package com.sunusimusa.twochat;

import java.net.URI;
import java.net.URISyntaxException;

/**
 * Admission policy for messages received from the WebView JavaScript bridge.
 *
 * A message is accepted only from the exact trusted HTTPS origin and only
 * when WebView identifies its sender as the main frame.
 */
public final class NativeBridgeMessagePolicy {
    private static final String TRUSTED_HOST = "twochat-vg3s.onrender.com";

    private NativeBridgeMessagePolicy() {}

    public static boolean isAllowedMessage(String sourceOrigin, boolean isMainFrame) {
        if (!isMainFrame || sourceOrigin == null || sourceOrigin.trim().isEmpty()) {
            return false;
        }

        try {
            URI origin = new URI(sourceOrigin.trim());
            String scheme = origin.getScheme();
            String host = origin.getHost();
            int port = origin.getPort();

            return scheme != null
                    && "https".equalsIgnoreCase(scheme)
                    && host != null
                    && TRUSTED_HOST.equalsIgnoreCase(host)
                    && origin.getRawUserInfo() == null
                    && (port == -1 || port == 443)
                    && (origin.getRawPath() == null || origin.getRawPath().isEmpty()
                        || "/".equals(origin.getRawPath()))
                    && origin.getRawQuery() == null
                    && origin.getRawFragment() == null;
        } catch (URISyntaxException | IllegalArgumentException ignored) {
            return false;
        }
    }
}
