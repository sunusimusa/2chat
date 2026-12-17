(function () {
    "use strict";
    const select = document.getElementById("languageSelect");
    const button = document.getElementById("saveLanguage");
    const status = document.getElementById("languageStatus");
    if (!select || !button || !status) return;

    const labels = {
        en: "English", ha: "Hausa", fr: "Français", es: "Español", ar: "العربية"
    };

    async function start() {
        if (!localStorage.getItem("token")) {
            location.href = "/login.html";
            return;
        }
        if (window.TwoChatI18n) {
            await window.TwoChatI18n.initialize();
            select.value = window.TwoChatI18n.getLanguage();
        }
    }

    button.addEventListener("click", async function () {
        const language = select.value;
        const token = localStorage.getItem("token");
        if (!token || !labels[language]) return;
        button.disabled = true;
        status.textContent = window.TwoChatI18n
            ? window.TwoChatI18n.t("language.saving")
            : "Saving...";
        try {
            const response = await fetch("/api/users/language", {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": "Bearer " + token
                },
                body: JSON.stringify({ language })
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok || !result.success) {
                throw new Error(result.message || "Unable to save language.");
            }
            await window.TwoChatI18n.setLanguage(language, { persist: false });
            status.textContent = window.TwoChatI18n.t("language.saved");
        } catch (error) {
            console.error("SAVE LANGUAGE ERROR:", error);
            status.textContent = window.TwoChatI18n
                ? window.TwoChatI18n.t("language.error")
                : "Could not save your language. Please try again.";
        } finally {
            button.disabled = false;
        }
    });

    start().catch(error => {
        console.error("LANGUAGE SETTINGS INIT ERROR:", error);
        status.textContent = "Unable to load language settings.";
    });
})();
