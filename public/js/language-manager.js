/* 2Chat internationalization foundation.
 * English is the fallback. Device language is suggested only when no saved
 * preference exists; an explicit user selection is persisted to the account.
 */
(function (window, document) {
    "use strict";

    const SUPPORTED = ["en", "ha", "fr", "es", "ar"];
    const STORAGE_KEY = "2chat.interfaceLanguage";
    const DICTIONARY_CACHE = new Map();
    let currentLanguage = "en";
    let dictionary = {};
    let initialized = false;
    let dictionaryReady = false;
    let initializationPromise = null;

    function normalizeLanguage(value) {
        const base = String(value || "").trim().toLowerCase().split(/[-_]/)[0];
        return SUPPORTED.includes(base) ? base : null;
    }

    function detectDeviceLanguage() {
        const candidates = Array.isArray(navigator.languages) && navigator.languages.length
            ? navigator.languages
            : [navigator.language || "en"];
        for (const candidate of candidates) {
            const match = normalizeLanguage(candidate);
            if (match) return match;
        }
        return "en";
    }

    function token() {
        return localStorage.getItem("token") || "";
    }

    async function loadDictionary(language) {
        if (DICTIONARY_CACHE.has(language)) return DICTIONARY_CACHE.get(language);
        const response = await fetch("/i18n/" + language + ".json", { cache: "no-cache" });
        if (!response.ok) throw new Error("Translation file unavailable: " + language);
        const data = await response.json();
        DICTIONARY_CACHE.set(language, data);
        return data;
    }

    function translate(key, fallback) {
        if (Object.prototype.hasOwnProperty.call(dictionary, key)) return dictionary[key];
        const english = DICTIONARY_CACHE.get("en") || {};
        if (Object.prototype.hasOwnProperty.call(english, key)) return english[key];
        return fallback == null ? key : fallback;
    }

    function applyTranslations(root) {
        // The MutationObserver can fire while the async dictionary is still loading.
        // Never replace readable fallback labels with raw translation keys.
        if (!dictionaryReady) return;
        const scope = root && root.querySelectorAll ? root : document;
        if (scope.nodeType === 1 && scope.hasAttribute("data-i18n")) {
            const value = translate(scope.getAttribute("data-i18n"));
            if (scope.textContent !== value) scope.textContent = value;
        }
        scope.querySelectorAll("[data-i18n]").forEach(element => {
            const value = translate(element.getAttribute("data-i18n"));
            if (element.textContent !== value) element.textContent = value;
        });
        const attrs = ["placeholder", "title", "aria-label", "value"];
        attrs.forEach(attribute => {
            const selector = "[data-i18n-" + attribute + "]";
            if (scope.nodeType === 1 && scope.matches && scope.matches(selector)) {
                const value = translate(scope.getAttribute("data-i18n-" + attribute));
                if (scope.getAttribute(attribute) !== value) scope.setAttribute(attribute, value);
            }
            scope.querySelectorAll(selector).forEach(element => {
                const value = translate(element.getAttribute("data-i18n-" + attribute));
                if (element.getAttribute(attribute) !== value) element.setAttribute(attribute, value);
            });
        });
    }

    async function setLanguage(language, options) {
        const normalized = normalizeLanguage(language) || "en";
        const settings = options || {};
        const authToken = token();
        let nextDictionary;
        try {
            nextDictionary = await loadDictionary(normalized);
        } catch (error) {
            console.error("2Chat language load failed:", error);
            if (normalized !== "en") {
                return setLanguage("en", { persist: false });
            }
            throw error;
        }

        // Persist the account preference before changing the visible UI or local
        // preference. A failed request must not leave the screen claiming that
        // an unsaved language was selected.
        if (settings.persist === true && authToken) {
            const response = await fetch("/api/users/language", {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": "Bearer " + authToken
                },
                body: JSON.stringify({ language: normalized })
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok || !result.success) {
                throw new Error(result.message || "Unable to save language preference.");
            }
        }

        currentLanguage = normalized;
        dictionary = nextDictionary;
        dictionaryReady = true;
        document.documentElement.lang = normalized;
        document.documentElement.dir = normalized === "ar" ? "rtl" : "ltr";
        localStorage.setItem(STORAGE_KEY, normalized);
        applyTranslations(document);
        window.dispatchEvent(new CustomEvent("2chat:languagechange", {
            detail: { language: normalized, direction: normalized === "ar" ? "rtl" : "ltr" }
        }));
        return normalized;
    }

    async function initialize() {
        if (initialized) return currentLanguage;
        if (initializationPromise) return initializationPromise;

        initializationPromise = (async function () {
            // Paint the saved/device language first. Do not wait for the account
            // API: a slow request must never leave navigation showing i18n keys.
            const saved = normalizeLanguage(localStorage.getItem(STORAGE_KEY));
            const initialLanguage = saved || detectDeviceLanguage();
            await setLanguage(initialLanguage, { persist: false });
            initialized = true;

            // Resolve the account preference in the background and update only
            // when it differs from the immediately rendered local preference.
            const authToken = token();
            if (authToken) {
                fetch("/api/users/language", {
                    headers: { "Authorization": "Bearer " + authToken },
                    cache: "no-store"
                }).then(async response => {
                    if (!response.ok) return;
                    const result = await response.json();
                    const accountLanguage = normalizeLanguage(result.language);
                    if (accountLanguage && accountLanguage !== currentLanguage) {
                        await setLanguage(accountLanguage, { persist: false });
                    }
                }).catch(error => {
                    console.warn("2Chat account language unavailable; keeping local preference.", error);
                });
            }

            return currentLanguage;
        })();

        try {
            return await initializationPromise;
        } catch (error) {
            initialized = false;
            throw error;
        } finally {
            initializationPromise = null;
        }
    }

    async function refreshFromAccount() {
        const authToken = token();
        if (!authToken) return initialize();

        const response = await fetch("/api/users/language", {
            headers: { "Authorization": "Bearer " + authToken },
            cache: "no-store"
        });
        if (!response.ok) throw new Error("Unable to refresh account language.");
        const result = await response.json();
        const accountLanguage = normalizeLanguage(result.language);
        if (accountLanguage) {
            await setLanguage(accountLanguage, { persist: false });
            initialized = true;
        }
        return currentLanguage;
    }

    // When the browser restores a previous page from its back/forward cache,
    // re-read the account preference so the new language appears without logout.
    window.addEventListener("pageshow", event => {
        if (event.persisted) {
            refreshFromAccount().catch(error => {
                console.warn("2Chat language refresh failed:", error);
            });
        }
    });

    window.TwoChatI18n = {
        supportedLanguages: SUPPORTED.slice(),
        getLanguage: () => currentLanguage,
        t: translate,
        setLanguage,
        initialize,
        refresh: refreshFromAccount,
        apply: applyTranslations,
        detectDeviceLanguage
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initialize, { once: true });
    } else {
        initialize();
    }

    const observer = new MutationObserver(records => {
        records.forEach(record => {
            // Re-translate an updated subtree as well as newly inserted nodes.
            // This covers UI text rendered asynchronously by page scripts.
            if (record.target && record.target.nodeType === 1) {
                applyTranslations(record.target);
            }
            record.addedNodes.forEach(node => {
                if (node.nodeType === 1) applyTranslations(node);
            });
        });
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
})(window, document);
