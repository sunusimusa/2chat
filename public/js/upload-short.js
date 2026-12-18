const user = JSON.parse(localStorage.getItem("user"));

const videoInput = document.getElementById("video");
const preview = document.getElementById("preview");

let previewObjectUrl = null;

videoInput.addEventListener("change", () => {

    const file = videoInput.files[0];

    if (!file) return;

    // Release the previous local preview before creating a new one.
    if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
    }

    previewObjectUrl = URL.createObjectURL(file);
    preview.src = previewObjectUrl;
    preview.muted = true;
    preview.playsInline = true;
    preview.autoplay = true;
    preview.loop = true;
    preview.controls = false;
    preview.style.display = "block";

    // Start the preview automatically; no center Play button or native controls.
    const playAttempt = preview.play();
    if (playAttempt && typeof playAttempt.catch === "function") {
        playAttempt.catch(error => {
            console.warn("Short preview autoplay was blocked:", error);
        });
    }

});

window.addEventListener("beforeunload", () => {
    if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
        previewObjectUrl = null;
    }
});

let shortUploadInProgress = false;

function uploadShort() {

    // Prevent duplicate requests from rapid repeated taps.
    if (shortUploadInProgress) {
        return;
    }

    const file = videoInput.files[0];
    const token = localStorage.getItem("token");
    const uploadButton = document.querySelector(".upload-btn");
    const progressContainer = document.getElementById("progressContainer");
    const progressText = document.getElementById("progressText");
    const progressFill = document.getElementById("progressFill");

    if (!token) {
        alert("Please login again.");
        return;
    }

    if (!file) {
        alert("Please select a video.");
        return;
    }

    // Lock the upload before creating/sending the request.
    shortUploadInProgress = true;

    if (uploadButton) {
        uploadButton.disabled = true;
        uploadButton.dataset.originalText = uploadButton.innerHTML;
        uploadButton.innerHTML = "⏳ Uploading...";
        uploadButton.style.opacity = "0.65";
        uploadButton.style.cursor = "not-allowed";
    }

    const restoreUploadButton = () => {
        shortUploadInProgress = false;

        if (uploadButton) {
            uploadButton.disabled = false;
            uploadButton.innerHTML =
                uploadButton.dataset.originalText || "🚀 Upload Short";
            uploadButton.style.opacity = "";
            uploadButton.style.cursor = "";
        }
    };

    const caption = document.getElementById("caption").value.trim();
    const formData = new FormData();

    formData.append("video", file);
    formData.append("caption", caption);
    formData.append(
        "category",
        document.getElementById("category").value
    );

    const xhr = new XMLHttpRequest();

    xhr.open("POST", "/api/shorts/upload", true);
    xhr.setRequestHeader("Authorization", "Bearer " + token);

    if (progressContainer) {
        progressContainer.style.display = "block";
    }

    xhr.upload.onprogress = function(e) {
        if (e.lengthComputable) {
            const percent = Math.round((e.loaded / e.total) * 100);

            if (progressFill) {
                progressFill.style.width = percent + "%";
            }

            if (progressText) {
                progressText.innerText = percent + "%";
            }
        }
    };

    xhr.onload = function() {
        let data;

        try {
            data = JSON.parse(xhr.responseText);
        } catch (error) {
            restoreUploadButton();

            // Preserve the HTTP status and a short response preview for diagnosis.
            // Express/Render may return HTML or plain text for proxy/server errors.
            const previewText = String(xhr.responseText || "")
                .replace(/\\s+/g, " ")
                .trim()
                .slice(0, 220);

            console.error("SHORT UPLOAD NON-JSON RESPONSE:", {
                status: xhr.status,
                statusText: xhr.statusText,
                response: previewText
            });

            const statusMessage = xhr.status
                ? "Upload request failed (HTTP " + xhr.status + ")."
                : "The server connection ended before a response was received.";

            alert(statusMessage + (previewText ? " " + previewText : ""));
            return;
        }

        if (xhr.status >= 200 && xhr.status < 300 && data.success) {
            if (progressText) {
                progressText.innerText = "✅ Upload Complete";
            }

            // Open the feed with this exact upload selected, not the old
            // engagement-ranked first item.
            const uploadedVideoId = data.video && data.video._id;
            const shortsUrl = uploadedVideoId
                ? "/shorts.html?video=" + encodeURIComponent(uploadedVideoId)
                : "/shorts.html";

            // Keep the button locked while redirecting after success.
            setTimeout(() => {
                location.href = shortsUrl;
            }, 1000);

        } else {
            restoreUploadButton();
            alert(data.message || "Upload failed. Please try again.");
        }
    };

    xhr.onerror = function() {
        restoreUploadButton();
        alert("Upload failed. Please check your connection and try again.");
    };

    xhr.onabort = function() {
        restoreUploadButton();
        alert("Upload was cancelled.");
    };

    xhr.send(formData);
}
