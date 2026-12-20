package com.sunusimusa.twochat.nativeapp

import com.sunusimusa.twochat.BuildConfig
import java.net.URI

/**
 * Single configuration boundary for native API requests.
 *
 * Override with -PTWOCHAT_API_BASE_URL=https://your-api-host when building
 * a non-production variant. Only HTTPS endpoints are accepted.
 */
internal object NativeApiConfig {
    val baseUrl: String by lazy { validateBaseUrl(BuildConfig.API_BASE_URL) }

    internal fun validateBaseUrl(value: String): String {
        val configured = value.trim().trimEnd('/')
        val uri = runCatching { URI(configured) }.getOrNull()
            ?: throw IllegalArgumentException("Native API base URL is invalid.")
        require(uri.scheme.equals("https", ignoreCase = true) && !uri.host.isNullOrBlank()) {
            "Native API base URL must be a valid HTTPS URL."
        }
        require(uri.userInfo == null && uri.query == null && uri.fragment == null) {
            "Native API base URL must not contain credentials, query parameters, or fragments."
        }
        return configured
    }
}
