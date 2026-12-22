/* ==========================================================
   2CHAT MESSENGER
   OPTIMIZED CHAT.JS
========================================================== */

const user = JSON.parse(localStorage.getItem("user"));

if (!user) {
    location.href = "/login.html";
    throw new Error("User not logged in");
}

const socket = io({
    auth: {
        token: localStorage.getItem("token")
    }
});

function getChatQueryParam(name) {
    var query = (window.location.search || "").replace(/^\?/, "");
    var pairs = query ? query.split("&") : [];

    for (var i = 0; i < pairs.length; i++) {
        var parts = pairs[i].split("=");
        var key = parts.shift();

        try {
            key = decodeURIComponent(key.replace(/\+/g, " "));
        } catch (error) {
            continue;
        }

        if (key === name) {
            try {
                return decodeURIComponent(parts.join("=").replace(/\+/g, " "));
            } catch (error) {
                return parts.join("=");
            }
        }
    }

    return null;
}

const receiver = getChatQueryParam("user");

// Voice-call controls are bound once by call.js.

let receiverUserId = null;
let receiverAvatar = "/images/default.png";
let receiverVerifiedBadgeActive = false;
function setChatAvatarVerifiedMark(wrapper, active) {
    if (!wrapper) return;
    let mark = wrapper.querySelector(".verified-avatar-mark");
    if (active && !mark) {
        mark = document.createElement("span");
        mark.className = "verified-avatar-mark";
        mark.title = "Verified account";
        mark.setAttribute("aria-label", "Verified account");
        mark.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i>';
        wrapper.appendChild(mark);
    } else if (!active && mark) mark.remove();
}

if (!receiver) {
    console.error("Receiver not found");
}


/* ==========================================================
   GLOBAL STATE
========================================================== */

let selectedMessage = null;
let selectedMsg = null;

let replyMessage = null;

let currentBubble = null;
let swipeMessage = null;
let startX = 0;

let mediaRecorder = null;
let mediaStream = null;
let usingNativeVoiceRecorder = false;

let audioChunks = [];
let audioBlob = null;
let audioUrl = null;

let recording = false;
let isStartingRecording = false;
let recordSeconds = 0;
let recordTimer = null;

let loadingMessages = false;
let selectedChatImages = [];
let imagePreparing = false;
let loadingOlderMessages = false;
let hasOlderMessages = false;
let oldestMessageCursor = null;
let chatLoaded = false;


/* ==========================================================
   DOM
========================================================== */

const chat = document.getElementById("chat");
const messageInput = document.getElementById("message");
const imageInput = document.getElementById("image");

const sendBtn = document.getElementById("sendBtn");
const sendIcon = document.getElementById("sendIcon");

const recordingBox = document.getElementById("recordingBox");
const recordTime = document.getElementById("recordTime");
const recordText = document.getElementById("recordText");
const recordDot = document.getElementById("recordDot");

const voicePreviewBox =
    document.getElementById("voicePreviewBox");

const voicePreview =
    document.getElementById("voicePreview");

const voicePlayIcon =
    document.getElementById("voicePlayIcon");

const voiceActionBtn =
    document.getElementById("voiceActionBtn");

const voiceActionIcon =
    document.getElementById("voiceActionIcon");


/* ==========================================================
   HELPERS
========================================================== */

async function copyMessageLink(button) {
    const value = button && button.getAttribute("data-copy");
    if (!value) return;

    const showCopied = () => {
        const original = button.innerHTML;
        button.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i> Copied';
        button.classList.add("copied");
        window.setTimeout(() => {
            button.innerHTML = original;
            button.classList.remove("copied");
        }, 1600);
    };

    try {
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(value);
        } else {
            const field = document.createElement("textarea");
            field.value = value;
            field.setAttribute("readonly", "");
            field.style.position = "fixed";
            field.style.opacity = "0";
            document.body.appendChild(field);
            field.select();
            const copied = document.execCommand("copy");
            field.remove();
            if (!copied) throw new Error("Copy command was not available");
        }
        showCopied();
    } catch (error) {
        console.error("Could not copy chat link:", error);
        button.innerHTML = '<i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> Copy failed';
        window.setTimeout(() => {
            button.innerHTML = '<i class="fa-regular fa-copy" aria-hidden="true"></i> Copy link';
        }, 1600);
    }
}

function formatMessageText(raw) {
    const escaped = escapeHTML(raw || "");
    const linked = escaped.replace(
        /(https?:\/\/[^\s<]+)/g,
        (url) => `<span class="message-link-row"><a href="${url}" target="_blank" rel="noopener noreferrer" class="message-link">${url}</a><button type="button" class="copy-message-link" data-copy="${url}" onclick="copyMessageLink(this)" aria-label="Copy link" title="Copy link"><i class="fa-regular fa-copy" aria-hidden="true"></i><span>Copy link</span></button></span>`
    );

    function inlineFormat(line) {
        return line
            .replace(/`([^`]+)`/g, '<code class="chat-inline-code">$1</code>')
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    }

    const lines = linked.split(/\r?\n/);
    const output = [];
    let listType = "";

    function closeList() {
        if (listType) {
            output.push(`</${listType}>`);
            listType = "";
        }
    }

    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
            closeList();
            continue;
        }

        const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
        const bullet = trimmed.match(/^[-*]\s+(.+)$/);
        const numbered = trimmed.match(/^\d+[.)]\s+(.+)$/);
        const quote = trimmed.match(/^>\s?(.+)$/);

        if (heading) {
            closeList();
            const level = heading[1].length;
            output.push(`<h${level} class="chat-md-heading">${inlineFormat(heading[2])}</h${level}>`);
        } else if (bullet || numbered) {
            const type = bullet ? "ul" : "ol";
            if (listType !== type) {
                closeList();
                output.push(`<${type} class="chat-md-list">`);
                listType = type;
            }
            output.push(`<li>${inlineFormat((bullet || numbered)[1])}</li>`);
        } else if (quote) {
            closeList();
            output.push(`<blockquote class="chat-md-quote">${inlineFormat(quote[1])}</blockquote>`);
        } else {
            closeList();
            output.push(`<p class="chat-md-paragraph">${inlineFormat(line)}</p>`);
        }
    }

    closeList();
    return output.join("");
}

function escapeHTML(value) {

    if (value === null || value === undefined) {
        return "";
    }

    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}


function isNearBottom() {

    if (!chat) return true;

    return (
        chat.scrollHeight -
        chat.scrollTop -
        chat.clientHeight
    ) < 120;
}


function scrollToBottom(smooth = false) {

    if (!chat) return;

    requestAnimationFrame(() => {
        var targetTop = chat.scrollHeight;

        try {
            if (typeof chat.scrollTo === "function") {
                chat.scrollTo({
                    top: targetTop,
                    behavior: smooth ? "smooth" : "auto"
                });
            } else {
                chat.scrollTop = targetTop;
            }
        } catch (error) {
            chat.scrollTop = targetTop;
        }
    });
}


function findMessageBubble(messageId) {

    if (!messageId || !chat) {
        return null;
    }

    var targetId = String(messageId);
    var bubbles = chat.querySelectorAll("[data-message-id]");

    for (var i = 0; i < bubbles.length; i++) {
        if (bubbles[i].getAttribute("data-message-id") === targetId) {
            return bubbles[i];
        }
    }

    return null;
}


function messageExists(messageId) {
    return !!findMessageBubble(messageId);
}


/* ==========================================================
   RENDER MESSAGE
========================================================== */

function renderMessage(msg) {

    const mine =
        msg.sender === user.username;

    const messageId =
        escapeHTML(msg._id || "");

    const voicePlayed = msg.voice && (mine
        ? !!msg.voicePlayed
        : !!(msg._id && localStorage.getItem("2chat-voice-played-" + msg._id)));

    const formattedMessage = formatMessageText(msg.text || "");
   
    const replyText =
        escapeHTML(msg.replyText || "Message");

    const replyUser =
        escapeHTML(msg.replyUser || "");

    const image =
        escapeHTML(msg.image || "");

    const voice =
        escapeHTML(msg.voice || "");

    const senderAvatar = escapeHTML(
        mine
            ? (user.avatar || user.profilePicture || "/images/default.png")
            : (receiverAvatar || "/images/default.png")
    );

    let time = "";

    if (msg.createdAt) {

        time =
            new Date(msg.createdAt)
                .toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit"
                });

    }


    let content = "";

    const waveformHeights = [12,18,24,15,27,20,11,23,16,29,18,12,25,17,21,10,26,15,22,13,28,17,11,24,19,14,27,16,20,12];

    /* IMAGE */

    const messageImages = Array.isArray(msg.images) && msg.images.length
        ? msg.images
        : (msg.image ? [msg.image] : []);
    if (messageImages.length) {
        content += `
            <div class="message-image message-image-grid">
                ${messageImages.map(url => `<img src="${escapeHTML(url)}" alt="Image" loading="lazy" onclick="openImage(this.src)">`).join("")}
            </div>
        `;
    }


    /* REPLY */

    if (msg.replyTo || msg.replyType === "status") {

        content += `
            <div class="reply-bubble">
                <div class="reply-user">
                    ↩ ${replyUser}
                </div>

                <div class="reply-message">
                    ${replyText}
                </div>
            </div>
        `;

    }


    /* DELETED */

    if (msg.deletedForEveryone) {

        content += `
            <div class="deleted-message">
                <i class="fa-solid fa-ban"></i>
                This message was deleted
            </div>
        `;

    }

    /* VOICE */

    else if (msg.voice) {

        content += `
            <div class="voice-player${voicePlayed ? " voice-played" : ""}" data-voice-message-id="${messageId}">

                <span class="voice-avatar-wrap"><img class="voice-sender-avatar" src="${senderAvatar}" alt="Sender avatar" loading="lazy"><i class="voice-avatar-mic fa-solid fa-microphone" aria-hidden="true"></i></span>

                <button
                    class="voice-play"
                    type="button"
                    onclick="toggleMessageVoice(this)"
                >
                    <i class="fa-solid fa-play"></i>
                </button>

                <div class="voice-wave" aria-hidden="true">
                    ${waveformHeights.map(height => `<span style="height:${height}px"></span>`).join("")}
                    <div class="voice-progress"></div>
                </div>

                <span class="voice-time">
                    0:00
                </span>

                <audio
                    class="voice-audio"
                    preload="metadata"
                    src="${voice}"
                    playsinline
                ></audio>

            </div>
        `;

    }

    /* TEXT */

    else if (msg.text) {

    content += `
        <div class="message-text">
            ${formattedMessage}
        </div>
    `;

    }


    /* REACTIONS */

    if (
        Array.isArray(msg.reactions) &&
        msg.reactions.length
    ) {

        content += `
            <div class="message-reactions">
                ${msg.reactions.map(r => `
                    <span class="reaction">
                        ${escapeHTML(r.emoji)}
                    </span>
                `).join("")}
            </div>
        `;

    }


    /* STATUS */

    let status = "";

    if (mine) {

        if (msg.voice) {
            status = msg.voicePlayed
                ? '<i class="fa-solid fa-check-double voice-listened-status"></i>'
                : (msg.delivered
                    ? '<i class="fa-solid fa-check-double"></i>'
                    : '<i class="fa-solid fa-check"></i>');
        } else if (msg.seen) {

            status =
                '<i class="fa-solid fa-check-double seen-status"></i>';

        }

        else if (msg.delivered) {

            // A normal message gets the double blue ticks only after it is seen.
            status =
                '<i class="fa-solid fa-check"></i>';

        }

        else {

            status =
                '<i class="fa-solid fa-check"></i>';

        }

    }


    return `
        <div
            class="${mine ? "me" : "other"}"
            data-message-row="${messageId}"
        >

            <div
                class="${mine ? "bubble-me" : "bubble-other"} ${msg.voice ? "voice-message-bubble" : ""} ${voicePlayed ? "voice-played" : ""}"
                data-id="${messageId}"
                data-message-id="${messageId}"
                data-sender="${escapeHTML(msg.sender || "")}"
                data-message='${escapeHTML(JSON.stringify(msg))}'
                oncontextmenu="showMessageMenu(event, this)"
                ontouchstart="touchStart(event, this)"
                ontouchmove="touchMove(event)"
                ontouchend="touchEnd(event)"
            >

                <!-- Text-message mini avatar removed for a cleaner WhatsApp-style bubble. -->

                ${content}

                <div class="message-meta">

                    <span class="message-time">
                        ${time}
                    </span>

                    ${
                        mine
                            ? `
                                <small class="message-status">
                                    ${status}
                                </small>
                            `
                            : ""
                    }

                </div>

            </div>

        </div>
    `;
}


/* ==========================================================
   APPEND MESSAGE
========================================================== */

function appendMessage(msg, scroll = true) {

    if (!msg || !chat) {
        return;
    }

    if (
        msg._id &&
        messageExists(msg._id)
    ) {
        return;
    }

    const shouldScroll =
        scroll &&
        (
            isNearBottom() ||
            msg.sender === user.username
        );


    chat.insertAdjacentHTML(
        "beforeend",
        renderMessage(msg)
    );


    if (shouldScroll) {
        scrollToBottom(false);
    }


    markIncomingMessageSeen(msg);
}


/* ==========================================================
   LOAD CHAT USER
========================================================== */

async function loadChatUser() {

    if (!receiver) return;

    try {

        const res = await fetch(
    `/api/users/profile/${encodeURIComponent(receiver)}`,
    {
        method: "GET",
        headers: {
            "Authorization": "Bearer " + localStorage.getItem("token")
        }
    }
);

        if (!res.ok) {
    console.error(
        "PROFILE API ERROR:",
        res.status,
        await res.text()
    );
    return;
        }

        const data =
            await res.json();

        if (!data.success || !data.user) {
            return;
        }

        const chatUser = data.user;
        receiverVerifiedBadgeActive = chatUser.verifiedBadgeActive === true;
        setChatAvatarVerifiedMark(document.getElementById("chatAvatarWrap"), receiverVerifiedBadgeActive);

       receiverUserId = chatUser._id;
       receiverAvatar = chatUser.avatar || chatUser.profilePicture || "/images/default.png";

        const name =
            document.getElementById("chatName");

        const avatar =
            document.getElementById("chatAvatar");

        const status =
            document.getElementById("status");


        if (name) {

            name.textContent =
                chatUser.username || receiver;

        }


        if (avatar) {

            avatar.src =
                chatUser.avatar ||
                "/images/default.png";

        }


        if (status) {

    if (chatUser.online) {

        status.innerHTML =
            '<i class="fa-solid fa-circle online-dot"></i> Online';

    } else if (chatUser.lastSeen) {

        const lastSeenDate = new Date(chatUser.lastSeen);

        const now = new Date();

        const diffSeconds = Math.floor(
            (now - lastSeenDate) / 1000
        );

        let lastSeenText = "";

        if (diffSeconds < 60) {

            lastSeenText = "just now";

        } else if (diffSeconds < 3600) {

            const minutes = Math.floor(diffSeconds / 60);

            lastSeenText = `${minutes} minutes ago`;

        } else if (diffSeconds < 86400) {

            const hours = Math.floor(diffSeconds / 3600);

            lastSeenText = `${hours} hours ago`;

        } else {

            lastSeenText = lastSeenDate.toLocaleString([], {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit"
            });

        }

        status.innerHTML =
            `<i class="fa-regular fa-clock"></i> Last seen ${lastSeenText}`;

    } else {

        status.innerHTML =
            '<i class="fa-regular fa-clock"></i> Offline';

    }

       }
    }catch (err) {
        console.error(
            "Load Chat User Error:",
            err
        );

    }

}


/* ==========================================================
   LOAD MESSAGES
   FULL LOAD ONLY WHEN CHAT OPENS
========================================================== */

async function loadMessages(autoScroll = true) {
    if (!receiver || loadingMessages || !chat) return;
    loadingMessages = true;

    try {
        const res = await fetch(
            `/api/messages/chat?receiver=${encodeURIComponent(receiver)}&limit=30`,
            { headers: { "Authorization": "Bearer " + localStorage.getItem("token") } }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data = await res.json();
        if (!data.success) throw new Error(data.message || "Failed to load messages.");

        const messages = Array.isArray(data.messages) ? data.messages : [];
        chat.innerHTML = messages.map(renderMessage).join("");
        hasOlderMessages = Boolean(data.hasMore);
        oldestMessageCursor = data.nextCursor || (messages[0] && messages[0]._id) || null;
        chatLoaded = true;

        if (autoScroll) scrollToBottom(false);

        if (document.visibilityState === "visible" && document.hasFocus()) {
            messages.forEach(msg => {
                if (msg.receiver === user.username && !msg.seen) {
                    socket.emit("messageSeen", { sender: msg.sender, messageId: msg._id });
                }
            });
        }
    } catch (err) {
        console.error("Load Messages Error:", err);
    } finally {
        loadingMessages = false;
    }
}

// Automatically check for new messages without requiring pull-to-refresh.
let refreshingLatestMessages = false;

async function refreshLatestMessages() {
    if (
        !receiver ||
        !chat ||
        !chatLoaded ||
        refreshingLatestMessages ||
        document.visibilityState !== "visible"
    ) return;

    refreshingLatestMessages = true;
    try {
        const res = await fetch(
            `/api/messages/chat?receiver=${encodeURIComponent(receiver)}&limit=30`,
            { headers: { "Authorization": "Bearer " + localStorage.getItem("token") } }
        );

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!data.success || !Array.isArray(data.messages)) return;

        // Append only messages not already displayed; never replace the chat DOM.
        data.messages.forEach(msg => {
            if (msg && msg._id && !messageExists(msg._id)) {
                appendMessage(msg, true);
            }
        });
    } catch (err) {
        console.warn("AUTO CHAT REFRESH:", err.message);
    } finally {
        refreshingLatestMessages = false;
    }
}

async function loadOlderMessages() {
    if (!chat || loadingMessages || loadingOlderMessages || !chatLoaded || !hasOlderMessages || !oldestMessageCursor) return;

    loadingOlderMessages = true;
    const previousHeight = chat.scrollHeight;
    const previousTop = chat.scrollTop;

    try {
        const res = await fetch(
            `/api/messages/chat?receiver=${encodeURIComponent(receiver)}&limit=30&before=${encodeURIComponent(oldestMessageCursor)}`,
            { headers: { "Authorization": "Bearer " + localStorage.getItem("token") } }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data = await res.json();
        if (!data.success) throw new Error(data.message || "Failed to load older messages.");

        const olderMessages = Array.isArray(data.messages) ? data.messages : [];
        if (!olderMessages.length) {
            hasOlderMessages = false;
            return;
        }

        chat.insertAdjacentHTML("afterbegin", olderMessages.map(renderMessage).join(""));
        oldestMessageCursor = data.nextCursor || olderMessages[0]._id || null;
        hasOlderMessages = Boolean(data.hasMore);

        requestAnimationFrame(() => {
            chat.scrollTop = previousTop + (chat.scrollHeight - previousHeight);
        });
    } catch (err) {
        console.error("Load Older Messages Error:", err);
    } finally {
        loadingOlderMessages = false;
    }
}

if (chat) {
    chat.addEventListener("scroll", () => {
        if (chat.scrollTop <= 100) loadOlderMessages();
    }, { passive: true });
}


/* ==========================================================
   MARK INCOMING MESSAGE SEEN
========================================================== */

function markIncomingMessageSeen(msg) {

    if (!msg) return;

    if (
        msg.receiver === user.username &&
        !msg.seen
    ) {

        socket.emit(
            "messageSeen",
            {
                sender: msg.sender,
                messageId: msg._id
            }
        );

    }

}


/* ==========================================================
   UPDATE MESSAGE STATUS
========================================================== */

function updateMessageStatus(
    messageId,
    type
) {

    if (!messageId || !chat) {
        return;
    }


    const bubble =
        findMessageBubble(messageId);


    if (!bubble) {
        return;
    }


    const status =
        bubble.querySelector(
            ".message-status"
        );


    if (!status) {
        return;
    }


    if (type === "seen") {

        status.innerHTML =
            '<i class="fa-solid fa-check-double seen-status"></i>';

    }

    else if (type === "delivered") {

        // One gray tick means sent/delivered; double blue ticks mean seen.
        status.innerHTML =
            '<i class="fa-solid fa-check"></i>';

    }

}


/* ==========================================================
   SEND TEXT / IMAGE
========================================================== */

async function sendMessage() {

    if (!receiver) return;

    const text =
        messageInput.value.trim();

    const images = selectedChatImages.length ? selectedChatImages : Array.from(imageInput.files || []).slice(0, 5);


    if (
        text === "" &&
        images.length === 0 &&
        !replyMessage
    ) {
        return;
    }


    const formData =
        new FormData();


    formData.append(
        "receiver",
        receiver
    );

    formData.append(
        "text",
        text
    );


    images.forEach(image => formData.append("file", image));


    if (replyMessage) {

        formData.append(
            "replyTo",
            replyMessage._id || ""
        );

        formData.append(
            "replyUser",
            replyMessage.sender || ""
        );

        formData.append(
            "replyText",
            replyMessage.text || ""
        );

        formData.append(
            "replyImage",
            replyMessage.image || ""
        );

        formData.append(
            "replyVoice",
            replyMessage.voice || ""
        );

    }


    try {

        sendBtn.disabled = true;


        const res =
            await fetch(
                "/api/messages/send",
            {
    method: "POST",
    headers: {
        "Authorization": "Bearer " + localStorage.getItem("token")
    },
    body: formData
            }
               
            );


        const data =
            await res.json();


        if (!res.ok || !data.success) {

            alert(
                data.message ||
                "Failed to send message"
            );

            return;

        }


        /*
           Append locally.
           receiveMessage zai duba duplicate.
        */

        appendMessage(
            data.message,
            true
        );


        socket.emit(
            "newMessage",
            data.message
        );


        messageInput.value = "";

        imageInput.value = "";
        selectedChatImages = [];
        imagePreparing = false;


        replyMessage = null;


        hideElement("replyPreview");
        hideElement("previewBox");


        updateSendButton();

    }

    catch (err) {

        console.error(
            "Send Message Error:",
            err
        );

        alert(
            "Network Error"
        );

    }

    finally {

        sendBtn.disabled = false;

    }

}


/* ==========================================================
   SEND ACTION
========================================================== */

function handleSendAction() {

    const text =
        messageInput.value.trim();

    const image =
        imageInput.files &&
        imageInput.files.length
            ? imageInput.files[0]
            : null;


    if (imagePreparing) return;

    if (text || image) {

        sendMessage();

        return;

    }


    startRecording();

}


/* ==========================================================
   UPDATE SEND BUTTON
========================================================== */

function updateSendButton() {

    if (!sendIcon) return;


    const hasText =
        messageInput.value.trim() !== "";

    const hasImage = selectedChatImages.length > 0 || !!(
        imageInput.files && imageInput.files.length > 0
    );

    if (imagePreparing) {
        sendIcon.className = "fa-solid fa-spinner fa-spin";
        if (sendBtn) sendBtn.disabled = true;
        return;
    }

    if (sendBtn) sendBtn.disabled = false;
    sendIcon.className =
        hasText || hasImage
            ? "fa-solid fa-paper-plane"
            : "fa-solid fa-microphone";

}


/* ==========================================================
   TEXT INPUT
========================================================== */

messageInput && messageInput.addEventListener(
    "input",
    function() {

        updateSendButton();


        socket.emit(
            "typing",
            {
                sender: user.username,
                receiver
            }
        );


        clearTimeout(
            window.typingTimeout
        );


        window.typingTimeout =
            setTimeout(() => {

                socket.emit(
                    "stopTyping",
                    {
                        sender: user.username,
                        receiver
                    }
                );

            }, 900);

    }
);


messageInput && messageInput.addEventListener(
    "keydown",
    function(e) {

        if (
            e.key === "Enter" &&
            !e.shiftKey
        ) {

            e.preventDefault();

            handleSendAction();

        }

    }
);


/* ==========================================================
   IMAGE INPUT
========================================================== */

async function compressChatImage(file) {
    if (!file || !file.type || !file.type.startsWith("image/")) return file;
    if (file.size <= 450 * 1024) return file;

    let bitmap;
    let objectUrl;
    try {
        if (typeof createImageBitmap === "function") {
            bitmap = await createImageBitmap(file);
        } else {
            objectUrl = URL.createObjectURL(file);
            bitmap = await new Promise((resolve, reject) => {
                const image = new Image();
                image.onload = () => resolve(image);
                image.onerror = reject;
                image.src = objectUrl;
            });
        }

        const maxSide = 1600;
        const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        if (!context) return file;
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

        const blob = await new Promise(resolve =>
            canvas.toBlob(resolve, "image/webp", 0.82)
        );
        if (!blob || blob.size >= file.size) return file;

        const baseName = file.name.replace(/\.[^.]+$/, "") || "chat-image";
        return new File([blob], baseName + ".webp", {
            type: "image/webp",
            lastModified: Date.now()
        });
    } catch (error) {
        console.warn("Chat image compression skipped:", error);
        return file;
    } finally {
        if (bitmap && typeof bitmap.close === "function") bitmap.close();
        if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
}

imageInput && imageInput.addEventListener("change", async function() {
    const files = Array.from(imageInput.files || []);
    selectedChatImages = [];
    if (files.length > 5) {
        alert("Choose no more than 5 photos.");
        imageInput.value = "";
        imagePreparing = false;
        updateSendButton();
        return;
    }
    if (!files.length) {
        imagePreparing = false;
        updateSendButton();
        return;
    }
    imagePreparing = true;
    updateSendButton();
    try {
        selectedChatImages = await Promise.all(files.map(file => compressChatImage(file)));
        const img = document.getElementById("previewImage");
        const box = document.getElementById("previewBox");
        if (img) img.src = URL.createObjectURL(files[0]);
        if (box) {
            box.style.display = "block";
            let count = box.querySelector(".multi-photo-count");
            if (!count) {
                count = document.createElement("small");
                count.className = "multi-photo-count";
                box.appendChild(count);
            }
            count.textContent = files.length > 1 ? files.length + " photos selected" : "";
        }
    } catch (error) {
        selectedChatImages = [];
        alert("Could not prepare the selected photos.");
        console.error("Chat photo preparation failed:", error);
    } finally {
        imagePreparing = false;
        updateSendButton();
    }
});


/* ==========================================================
   REMOVE IMAGE
========================================================== */

function removeImage() {
    if (imageInput) imageInput.value = "";
    selectedChatImage = null;
    imagePreparing = false;
    hideElement("previewBox");

    const img = document.getElementById("previewImage");
    if (img) img.removeAttribute("src");

    updateSendButton();
}


/* ==========================================================
   NATIVE ANDROID VOICE CALLBACKS
========================================================== */

window.onNativeVoiceRecordingStarted = function () {

    isStartingRecording = false;
    usingNativeVoiceRecorder = true;

    recording = true;
    audioChunks = [];
    audioBlob = null;
    recordSeconds = 0;

    if (recordingBox) {
        recordingBox.style.display = "flex";
    }

    if (voicePreviewBox) {
        voicePreviewBox.style.display = "none";
    }

    if (recordDot) {
        recordDot.style.display = "inline-block";
    }

    if (recordText) {
        recordText.textContent = "Recording...";
    }

    if (voiceActionIcon) {
        voiceActionIcon.className = "fa-solid fa-stop";
    }

    updateRecordTime();
    startTimer();
};


window.onNativeVoiceRecordingStopped = function (base64Audio) {

    try {

        const binary = atob(base64Audio);
        const bytes = new Uint8Array(binary.length);

        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }

        audioBlob = new Blob(
            [bytes],
            { type: "audio/mp4" }
        );

        audioUrl = URL.createObjectURL(audioBlob);

        if (voicePreview) {
            voicePreview.src = audioUrl;
            voicePreview.load();
        }

        recording = false;
        isStartingRecording = false;

        stopTimer();

        if (recordingBox) {
            recordingBox.style.display = "flex";
        }

        if (recordDot) {
            recordDot.style.display = "none";
        }

        if (recordText) {
            recordText.textContent = "Voice message";
        }

        if (voicePreviewBox) {
            voicePreviewBox.style.display = "flex";
        }

        if (voiceActionIcon) {
            voiceActionIcon.className = "fa-solid fa-paper-plane";
        }

    } catch (error) {

        console.error("Native Voice Conversion Error:", error);

        cleanupRecording();

        alert("Could not prepare voice preview.");

    }
};


window.onNativeVoiceRecordingCancelled = function () {

    usingNativeVoiceRecorder = false;
    isStartingRecording = false;
    recording = false;

};


window.onNativeVoiceRecordingError = function (message) {

    usingNativeVoiceRecorder = false;
    isStartingRecording = false;

    cleanupRecording();

    if (recordingBox) {
        recordingBox.style.display = "none";
    }

    if (voicePreviewBox) {
        voicePreviewBox.style.display = "none";
    }

    alert("Native Voice Error:\n" + message);

};


/* ==========================================================
   VOICE RECORDING
========================================================== */
async function startRecording() {

    if (recording || isStartingRecording) {
        return;
    }

    /* ANDROID NATIVE RECORDER */

    if (
        window.AndroidVoiceRecorder &&
        typeof window.AndroidVoiceRecorder.startRecording === "function"
    ) {

        isStartingRecording = true;
        usingNativeVoiceRecorder = true;

        audioChunks = [];
        audioBlob = null;

        try {

            window.AndroidVoiceRecorder.startRecording();

        } catch (error) {

            usingNativeVoiceRecorder = false;
            isStartingRecording = false;

            console.error("Native Recorder Start Error:", error);

            alert("Could not start native voice recorder.");

        }

        return;
    }


    /* EXISTING BROWSER RECORDER */

    if (
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
    ) {

        alert("Microphone is not supported on this device.");

        return;
    }

    isStartingRecording = true;

    try {

        mediaStream = await navigator.mediaDevices.getUserMedia({
            audio: true
        });

        let mimeType = "";

        if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
            mimeType = "audio/webm;codecs=opus";
        } else if (MediaRecorder.isTypeSupported("audio/webm")) {
            mimeType = "audio/webm";
        }

        mediaRecorder = mimeType
            ? new MediaRecorder(mediaStream, { mimeType })
            : new MediaRecorder(mediaStream);

        audioChunks = [];
        audioBlob = null;

        mediaRecorder.ondataavailable = function(event) {

    console.log("VOICE DATA:", (event.data && event.data.size));

    if (event.data && event.data.size > 0) {
        audioChunks.push(event.data);
    }

    console.log("TOTAL AUDIO CHUNKS:", audioChunks.length);

};

        mediaRecorder.onstop = function() {

            console.log("RECORDING STOPPED");
console.log("AUDIO CHUNKS:", audioChunks.length);

if (!audioChunks.length) {
    alert("Voice recording is empty. No audio data was received.");
    cleanupRecording();
    return;
}

            audioBlob = new Blob(audioChunks, {
                type: mediaRecorder.mimeType || "audio/webm"
            });

            audioUrl = URL.createObjectURL(audioBlob);

            if (voicePreview) {
                voicePreview.src = audioUrl;
                voicePreview.load();
            }

            recording = false;

            stopTimer();

            if (recordingBox) {
                recordingBox.style.display = "flex";
            }
           
            if (recordDot) {
                recordDot.style.display = "none";
            }

            if (recordText) {
                recordText.textContent = "Voice message";
            }

            if (voicePreviewBox) {
                voicePreviewBox.style.display = "flex";
            }

            if (voiceActionIcon) {
                voiceActionIcon.className = "fa-solid fa-paper-plane";
            }

            stopMediaStream();

        };

        mediaRecorder.onerror = function(error) {

            console.error("MediaRecorder Error:", error);

            cleanupRecording();

        };

        mediaRecorder.start();

        recording = true;
        isStartingRecording = false;

        recordSeconds = 0;

        if (recordingBox) {
            recordingBox.style.display = "flex";
        }

        if (voicePreviewBox) {
            voicePreviewBox.style.display = "none";
        }

        if (recordDot) {
            recordDot.style.display = "inline-block";
        }

        if (recordText) {
            recordText.textContent = "Recording...";
        }

        if (voiceActionIcon) {
            voiceActionIcon.className = "fa-solid fa-stop";
        }

        updateRecordTime();
        startTimer();

    } catch (err) {

        isStartingRecording = false;

        console.error("MICROPHONE ERROR:", err);

        stopMediaStream();

        alert(
            "Voice Error\n\n" +
            "Name: " + ((err && err.name) || "Unknown") +
            "\nMessage: " + ((err && err.message) || "Unknown")
        );

    }

}

/* ==========================================================
   STOP MEDIA STREAM
========================================================== */

function stopMediaStream() {

    if (!mediaStream) {
        return;
    }


    mediaStream
        .getTracks()
        .forEach(track => {

            try {
                track.stop();
            }
            catch (error) {}

        });


    mediaStream = null;

}


/* ==========================================================
   TIMER
========================================================== */

function startTimer() {

    stopTimer();


    recordTimer =
        setInterval(() => {

            recordSeconds++;

            updateRecordTime();

        }, 1000);

}


function stopTimer() {

    if (recordTimer) {

        clearInterval(
            recordTimer
        );

        recordTimer = null;

    }

}


function updateRecordTime() {

    if (!recordTime) return;


    const minutes =
        Math.floor(
            recordSeconds / 60
        );

    const seconds =
        recordSeconds % 60;


    recordTime.textContent =
        ("0" + minutes).slice(-2) +
        ":" +
        ("0" + seconds).slice(-2);

}


/* ==========================================================
   VOICE ACTION
========================================================== */

function handleVoiceAction() {

    if (recording) {

        stopRecording();

        return;

    }


    if (audioBlob) {

        sendVoice();

    }

}


/* ==========================================================
   STOP RECORDING
========================================================== */

function stopRecording() {

    if (usingNativeVoiceRecorder) {

        if (
            window.AndroidVoiceRecorder &&
            typeof window.AndroidVoiceRecorder.stopRecording === "function"
        ) {

            stopTimer();

            window.AndroidVoiceRecorder.stopRecording();

        }

        return;
    }


    /* EXISTING BROWSER RECORDER */

    if (
        !mediaRecorder ||
        mediaRecorder.state !== "recording"
    ) {
        return;
    }

    stopTimer();

    mediaRecorder.stop();

}


/* ==========================================================
   CANCEL RECORDING
========================================================== */

function cancelRecording() {

    stopTimer();

    if (usingNativeVoiceRecorder) {

        try {

            if (
                window.AndroidVoiceRecorder &&
                typeof window.AndroidVoiceRecorder.cancelRecording === "function"
            ) {
                window.AndroidVoiceRecorder.cancelRecording();
            }

        } catch (error) {

            console.error("Native Cancel Error:", error);

        }

    } else if (
        mediaRecorder &&
        mediaRecorder.state === "recording"
    ) {

        try {
            mediaRecorder.stop();
        } catch (error) {}

    }

    usingNativeVoiceRecorder = false;
    isStartingRecording = false;

    stopMediaStream();

    recording = false;

    audioChunks = [];
    audioBlob = null;

    if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        audioUrl = null;
    }

    if (voicePreview) {
        voicePreview.pause();
        voicePreview.removeAttribute("src");
        voicePreview.load();
    }

    if (recordingBox) {
        recordingBox.style.display = "none";
    }

    if (voicePreviewBox) {
        voicePreviewBox.style.display = "none";
    }

    if (recordTime) {
        recordTime.textContent = "00:00";
    }

    if (recordText) {
        recordText.textContent = "Recording...";
    }

    if (recordDot) {
        recordDot.style.display = "inline-block";
    }

    if (voiceActionIcon) {
        voiceActionIcon.className = "fa-solid fa-stop";
    }

}


/* ==========================================================
   CLEANUP RECORDING
========================================================== */

function cleanupRecording() {

    stopTimer();
    stopMediaStream();

    recording = false;

    audioChunks = [];
    audioBlob = null;

}


/* ==========================================================
   VOICE PREVIEW
========================================================== */

function toggleVoicePreview() {

    if (!voicePreview) {
        return;
    }


    if (voicePreview.paused) {

        voicePreview
            .play()
            .then(() => {

                if (voicePlayIcon) {

                    voicePlayIcon.className =
                        "fa-solid fa-pause";

                }

            })
            .catch(err => {

                console.error(
                    "Voice Preview Error:",
                    err
                );

            });

    }

    else {

        voicePreview.pause();

        if (voicePlayIcon) {

            voicePlayIcon.className =
                "fa-solid fa-play";

        }

    }

}


voicePreview && voicePreview.addEventListener(
    "ended",
    function() {

        if (voicePlayIcon) {

            voicePlayIcon.className =
                "fa-solid fa-play";

        }

    }
);


voicePreview && voicePreview.addEventListener(
    "pause",
    function() {

        if (voicePlayIcon) {

            voicePlayIcon.className =
                "fa-solid fa-play";

        }

    }
);


/* ==========================================================
   MESSAGE VOICE
   ONLY ONE VOICE CAN PLAY
========================================================== */

function stopAllMessageVoices(except = null) {

    if (!chat) return;


    Array.prototype.forEach.call(
        chat.querySelectorAll(".voice-audio"),
        player => {

            if (player !== except) {

                player.pause();

                player.currentTime = 0;


                const playerBox =
                    player.closest(
                        ".voice-player"
                    );


                if (!playerBox) {
                    return;
                }


                const icon =
                    playerBox.querySelector(
                        ".voice-play i"
                    );

                const progress =
                    playerBox.querySelector(
                        ".voice-progress"
                    );


                if (icon) {

                    icon.className =
                        "fa-solid fa-play";

                }


                if (progress) {

                    progress.style.width =
                        "0%";

                }

            }

        });

}


function toggleMessageVoice(button) {

    if (!button) return;


    const box =
        button.closest(
            ".voice-player"
        );


    if (!box) return;


    const player =
        box.querySelector(
            ".voice-audio"
        );


    const icon =
        box.querySelector(
            ".voice-play i"
        );


    if (!player) return;


    if (!player.paused) {

        player.pause();

        return;

    }


    stopAllMessageVoices(
        player
    );


    player.volume = 1;


    player
        .play()
        .catch(err => {

            console.error(
                "Voice Play Error:",
                err
            );

        });

}


/* Load voice duration as soon as audio metadata is available. */
document.addEventListener("loadedmetadata", function(e) {
    const player = e.target;
    if (!player || !player.classList || !player.classList.contains("voice-audio")) return;
    const box = player.closest(".voice-player");
    const time = box && box.querySelector(".voice-time");
    if (!time || !Number.isFinite(player.duration)) return;
    const seconds = Math.floor(player.duration);
    time.textContent = Math.floor(seconds / 60) + ":" + ("0" + (seconds % 60)).slice(-2);
}, true);

document.addEventListener("error", function(e) {
    const player = e.target;
    if (!player || !player.classList || !player.classList.contains("voice-audio")) return;
    const box = player.closest(".voice-player");
    const time = box && box.querySelector(".voice-time");
    if (time) time.textContent = "Unavailable";
    console.error("VOICE AUDIO LOAD ERROR:", player.error || player.src);
}, true);

/* ==========================================================
   VOICE EVENTS
========================================================== */

document.addEventListener(
    "timeupdate",
    function(e) {

        const player =
            (e.target && e.target.closest ? e.target.closest(".voice-audio") : null);

        if (!player) return;


        const box =
            player.closest(
                ".voice-player"
            );

        if (!box) return;


        const progress =
            box.querySelector(
                ".voice-progress"
            );

        const time =
            box.querySelector(
                ".voice-time"
            );


        if (
            progress &&
            Number.isFinite(player.duration) &&
            player.duration > 0
        ) {

            const percent =
                (
                    player.currentTime /
                    player.duration
                ) * 100;

            progress.style.width =
                percent + "%";

        }


        if (time) {

            const totalSeconds =
                Math.floor(
                    player.currentTime
                );

            const minutes =
                Math.floor(
                    totalSeconds / 60
                );

            const seconds =
                totalSeconds % 60;

            time.textContent =
                minutes +
                ":" +
                ("0" + seconds).slice(-2);

        }

    },
    true
);


document.addEventListener(
    "play",
    function(e) {

        const player =
            (e.target && e.target.closest ? e.target.closest(".voice-audio") : null);

        if (!player) return;


        const box =
            player.closest(
                ".voice-player"
            );


        const icon =
            (box ? box.querySelector(".voice-play i") : null);


        if (icon) {

            icon.className =
                "fa-solid fa-pause";

        }

        if (box) {
            box.classList.add("voice-listening");
        }

    },
    true
);


document.addEventListener(
    "pause",
    function(e) {

        const player =
            (e.target && e.target.closest ? e.target.closest(".voice-audio") : null);

        if (!player) return;


        const box =
            player.closest(
                ".voice-player"
            );


        const icon =
            (box ? box.querySelector(".voice-play i") : null);


        if (icon) {

            icon.className =
                "fa-solid fa-play";

        }

    },
    true
);


document.addEventListener(
    "ended",
    function(e) {

        const player =
            (e.target && e.target.closest ? e.target.closest(".voice-audio") : null);

        if (!player) return;


        const box =
            player.closest(
                ".voice-player"
            );


        const icon =
            (box ? box.querySelector(".voice-play i") : null);

        const progress =
            (box ? box.querySelector(".voice-progress") : null);


        if (icon) {

            icon.className =
                "fa-solid fa-play";

        }


        if (progress) {

            progress.style.width =
                "100%";

        }

        box.classList.remove("voice-listening");
        box.classList.add("voice-played");

        const messageBubble = box.closest(".voice-message-bubble");
        if (messageBubble) messageBubble.classList.add("voice-played");

        const messageId = box.getAttribute("data-voice-message-id");
        if (messageId) {
            try {
                localStorage.setItem("2chat-voice-played-" + messageId, "1");
            } catch (storageError) {
                console.warn("Could not save voice played state.");
            }
        }

        const messageBubbleForReceipt = box.closest("[data-message-id]");
        const voiceSender = messageBubbleForReceipt && messageBubbleForReceipt.getAttribute("data-sender");
        if (messageId && voiceSender && voiceSender !== user.username && !box.dataset.voicePlayedReported) {
            box.dataset.voicePlayedReported = "1";
            socket.emit("voicePlayed", { messageId });
        }

    },
    true
);

/* ==========================================================
   SEND VOICE
========================================================== */

async function sendVoice() {

    if (
        !audioBlob ||
        !receiver
    ) {
        return;
    }

    try {

        if (voiceActionBtn) {
            voiceActionBtn.disabled = true;
        }

        const formData = new FormData();

        formData.append("receiver", receiver);
        formData.append("text", "");

        // Detect native M4A or browser WebM
        const isNativeM4A =
            audioBlob.type === "audio/mp4";

        const voiceFile = new File(
            [audioBlob],
            isNativeM4A
                ? "voice-message.m4a"
                : "voice-message.webm",
            {
                type: isNativeM4A
                    ? "audio/mp4"
                    : (audioBlob.type || "audio/webm")
            }
        );

        formData.append("voice", voiceFile);

        // Send recording duration
        formData.append(
            "duration",
            String(recordSeconds || 0)
        );

        if (replyMessage) {

            formData.append("replyTo", replyMessage._id || "");
            formData.append("replyUser", replyMessage.sender || "");
            formData.append("replyText", replyMessage.text || "");
            formData.append("replyImage", replyMessage.image || "");
            formData.append("replyVoice", replyMessage.voice || "");

        }

        const res = await fetch(
    "/api/messages/voice",
    {
        method: "POST",
        headers: {
            "Authorization": "Bearer " + localStorage.getItem("token")
        },
        body: formData
    }
);

        const data = await res.json();

        if (!res.ok || !data.success) {

            alert(
                data.message ||
                "Failed to send voice message"
            );

            return;
        }

        appendMessage(data.message, true);

        socket.emit("newMessage", data.message);

        replyMessage = null;

        hideElement("replyPreview");

        resetVoiceComposer();

    }

    catch (err) {

        console.error("Send Voice Error:", err);

        alert("Voice message failed to send");

    }

    finally {

        if (voiceActionBtn) {
            voiceActionBtn.disabled = false;
        }

    }

   }
           
/* ==========================================================
   RESET VOICE
========================================================== */


function resetVoiceComposer() {

    stopTimer();
    stopMediaStream();

    // Reset native and browser recording states
    usingNativeVoiceRecorder = false;
    isStartingRecording = false;
    recording = false;

    audioChunks = [];
    audioBlob = null;

    if (audioUrl) {

        URL.revokeObjectURL(audioUrl);
        audioUrl = null;

    }

    if (voicePreview) {

        voicePreview.pause();
        voicePreview.removeAttribute("src");
        voicePreview.load();

    }

    if (recordingBox) {
        recordingBox.style.display = "none";
    }

    if (voicePreviewBox) {
        voicePreviewBox.style.display = "none";
    }

    if (recordTime) {
        recordTime.textContent = "00:00";
    }

    if (recordText) {
        recordText.textContent = "Recording...";
    }

    if (recordDot) {
        recordDot.style.display = "inline-block";
    }

    if (voiceActionIcon) {
        voiceActionIcon.className = "fa-solid fa-stop";
    }

    if (voicePlayIcon) {
        voicePlayIcon.className = "fa-solid fa-play";
    }

}

/* ==========================================================
   REPLY
========================================================== */

function startReply(msg) {

    if (!msg) return;


    replyMessage = msg;


    const preview =
        document.getElementById(
            "replyPreview"
        );

    const replyText =
        document.getElementById(
            "replyText"
        );


    if (!preview || !replyText) {
        return;
    }


    let text = "Message";


    if (msg.text) {

        text =
            msg.text;

    }

    else if (msg.image) {

        text =
            "📷 Photo";

    }

    else if (msg.voice) {

        text =
            "🎤 Voice message";

    }


    replyText.textContent =
        text;


    preview.style.display =
        "flex";


    if (messageInput) messageInput.focus();

}


function cancelReply() {

    replyMessage = null;

    hideElement(
        "replyPreview"
    );

}


/* ==========================================================
   SWIPE REPLY
========================================================== */

function touchStart(e, bubble) {

    if (!(e.touches && e.touches.length)) {
        return;
    }


    startX =
        e.touches[0].clientX;


    currentBubble =
        bubble;


    const raw =
        (bubble && bubble.dataset && bubble.dataset.message);


    if (raw) {

        try {

            swipeMessage =
                JSON.parse(
                    raw
                );

        }

        catch (error) {

            swipeMessage =
                null;

        }

    }


    if (currentBubble) {

        currentBubble.style.transition =
            "none";

    }

}


function touchMove(e) {

    if (
        !currentBubble ||
        !(e.touches && e.touches.length)
    ) {
        return;
    }


    const moveX =
        e.touches[0].clientX;


    let diff =
        moveX - startX;


    diff =
        Math.max(
            0,
            Math.min(
                diff,
                60
            )
        );


    currentBubble.style.transform =
        `translate3d(${diff}px,0,0)`;

}


function touchEnd() {

    if (!currentBubble) {
        return;
    }


    const transform =
        currentBubble.style.transform;


    const match =
        transform.match(
            /translate3d\(([\d.]+)px/
        );


    const moved =
        match
            ? parseFloat(match[1])
            : 0;


    currentBubble.style.transition =
        "transform .18s ease";

    currentBubble.style.transform =
        "translate3d(0,0,0)";


    if (
        moved >= 35 &&
        swipeMessage
    ) {

        if (navigator.vibrate) navigator.vibrate(30);

        startReply(
            swipeMessage
        );

    }


    setTimeout(() => {

        if (currentBubble) {

            currentBubble.style.transition =
                "";

        }

    }, 180);


    currentBubble = null;
    swipeMessage = null;

}


/* ==========================================================
   MESSAGE MENU
========================================================== */

function showMessageMenu(e, bubble) {

    e.preventDefault();

    selectedMsg = null;


    if ((bubble && bubble.dataset && bubble.dataset.message)) {

        try {

            selectedMsg =
                JSON.parse(
                    bubble.dataset.message
                );

        }

        catch (error) {}

    }


    if (!selectedMsg) {
        return;
    }


    const menu =
        document.getElementById(
            "messageMenu"
        );


    if (!menu) return;


    menu.style.display =
        "block";


    const x =
        e.pageX ||
        e.clientX ||
        0;

    const y =
        e.pageY ||
        e.clientY ||
        0;


    const menuWidth =
        menu.offsetWidth || 210;

    const menuHeight =
        menu.offsetHeight || 200;


    const left =
        Math.min(
            x,
            window.innerWidth -
            menuWidth -
            10
        );


    const top =
        Math.min(
            y,
            window.innerHeight -
            menuHeight -
            10
        );


    menu.style.left =
        Math.max(10, left) + "px";

    menu.style.top =
        Math.max(10, top) + "px";


    const deleteMe =
        document.getElementById(
            "deleteMeOption"
        );

    const deleteAll =
        document.getElementById(
            "deleteAllOption"
        );


    const mine =
        selectedMsg.sender ===
        user.username;


    // Every participant can hide a message from their own chat.
    if (deleteMe) {
        deleteMe.style.display = "flex";
    }

    // Only the original sender can delete a message for everyone.
    if (deleteAll) {
        deleteAll.style.display = mine ? "flex" : "none";
    }

}


function replySelected() {

    if (!selectedMsg) return;

    startReply(
        selectedMsg
    );

    hideElement(
        "messageMenu"
    );

}


function reactSelected() {

    if (!selectedMsg) return;


    hideElement(
        "messageMenu"
    );


    selectedMessage =
        selectedMsg._id;


    const popup =
        document.getElementById(
            "reactionPopup"
        );


    if (!popup) return;


    popup.style.display =
        "flex";

    popup.style.left =
        "50%";

    popup.style.top =
        "50%";

    popup.style.transform =
        "translate(-50%,-50%)";

}


function deleteSelected() {

    hideElement(
        "messageMenu"
    );


    if (!selectedMsg) return;


    deleteMessage(
        selectedMsg._id
    );

}


function deleteEveryoneSelected() {

    hideElement(
        "messageMenu"
    );


    if (!selectedMsg) return;


    deleteForEveryone(
        selectedMsg._id
    );

   }



/* ==========================================================
   CHAT MENU
========================================================== */

function toggleChatMenu() {

    const menu =
        document.getElementById(
            "chatMenu"
        );


    if (!menu) return;


    menu.style.display =
        menu.style.display === "block"
            ? "none"
            : "block";

}


async function clearChat() {

    if (
        !confirm(
            "Delete all messages?"
        )
    ) {
        return;
    }

    try {

        const res = await fetch(
            `/api/messages/clear/${encodeURIComponent(user.username)}/${encodeURIComponent(receiver)}`,
            {
                method: "DELETE",

                headers: {
                    "Authorization": "Bearer " + localStorage.getItem("token")
                }
            }
        );

        const data = await res.json();

        if (data.success) {
            chat.innerHTML = "";
        } else {
            alert(
                data.message ||
                "Failed to clear chat"
            );
        }

    } catch (err) {

        console.error(
            "Clear Chat Error:",
            err
        );

    }

   }

/* ==========================================================
   DELETE FOR ME
========================================================== */

async function deleteMessage(messageId) {

    if (
        !confirm(
            "Delete this message for yourself?"
        )
    ) {
        return;
    }

    try {

        const res = await fetch(
            `/api/messages/delete/${encodeURIComponent(messageId)}`,
            {
                method: "DELETE",

                headers: {
                    "Authorization": "Bearer " + localStorage.getItem("token")
                }
            }
        );

        const data = await res.json();

        if (!res.ok || !data.success) {

            alert(
                data.message ||
                "Delete failed"
            );

            return;
        }

        removeMessageFromDOM(messageId);

    } catch (err) {

        console.error(
            "Delete Error:",
            err
        );

    }

}


/* ==========================================================
   DELETE EVERYONE
========================================================== */

async function deleteForEveryone(messageId) {

    if (
        !confirm(
            "Delete this message for everyone?"
        )
    ) {
        return;
    }

    try {

        const res = await fetch(
            `/api/messages/delete-everyone/${encodeURIComponent(messageId)}`,
            {
                method: "PUT",

                headers: {
                    "Authorization": "Bearer " + localStorage.getItem("token")
                }
            }
        );

        const data = await res.json();

        if (!res.ok || !data.success) {

            alert(
                data.message ||
                "Delete failed"
            );

            return;
        }

        updateDeletedMessage(messageId);

        socket.emit(
            "messageDeleted",
            {
                messageId
            }
        );

    } catch (err) {

        console.error(
            "Delete Everyone Error:",
            err
        );

    }

}


/* ==========================================================
   REMOVE MESSAGE DOM
========================================================== */

function removeMessageFromDOM(
    messageId
) {

    if (!chat) return;


    const bubble =
        findMessageBubble(messageId);


    const row =
        (bubble ? bubble.closest("[data-message-row]") : null);


    if (row) {

        row.remove();

    }

}


/* ==========================================================
   UPDATE DELETED MESSAGE
========================================================== */

function updateDeletedMessage(
    messageId
) {

    if (!chat) return;


    const bubble =
        findMessageBubble(messageId);


    if (!bubble) return;


    const voice =
        bubble.querySelector(
            ".voice-player"
        );

    const image =
        bubble.querySelector(
            ".message-image"
        );

    const text =
        bubble.querySelector(
            ".message-text"
        );


    if (voice) {
        voice.remove();
    }

    if (image) {
        image.remove();
    }

    if (text) {
        text.remove();
    }


    const deleted =
        bubble.querySelector(
            ".deleted-message"
        );


    if (!deleted) {

        bubble.insertAdjacentHTML(
            "afterbegin",
            `
            <div class="deleted-message">
                <i class="fa-solid fa-ban"></i>
                This message was deleted
            </div>
            `
        );

    }

}


/* ==========================================================
   REACTION
========================================================== */

async function selectReaction(
    emoji
) {

    if (!selectedMessage) {
        return;
    }


    hideElement(
        "reactionPopup"
    );


    try {

       const res = await fetch(
    "/api/messages/react",
    {
        method: "PUT",

        headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + localStorage.getItem("token")
        },

        body: JSON.stringify({
            messageId: selectedMessage,
            emoji
        })
    }
);


        const data =
            await res.json();


        if (!res.ok || !data.success) {

            alert(
                data.message ||
                "Reaction failed"
            );

            return;

        }


        /*
           Update only this message.
        */

        updateMessageReaction(
            selectedMessage,
            data.message ||
            data.updatedMessage ||
            data.data
        );

    }

    catch (err) {

        console.error(
            "Reaction Error:",
            err
        );

    }

}


/* ==========================================================
   UPDATE REACTION
========================================================== */

function updateMessageReaction(
    messageId,
    updatedMessage
) {

    if (
        !updatedMessage ||
        !chat
    ) {
        /*
           API ba dawo da message ba.
           A wannan yanayin ba za mu
           reload duk chat ba.
        */
        return;
    }


    const bubble =
        findMessageBubble(messageId);


    if (!bubble) return;


    const old =
        bubble.querySelector(
            ".message-reactions"
        );


    const reactions =
        Array.isArray(
            updatedMessage.reactions
        )
            ? updatedMessage.reactions
            : [];


    const html =
        reactions.length
            ? `
                <div class="message-reactions">
                    ${reactions.map(r => `
                        <span class="reaction">
                            ${escapeHTML(r.emoji)}
                        </span>
                    `).join("")}
                </div>
            `
            : "";


    if (old) {

        old.outerHTML =
            html;

    }

    else if (html) {

        bubble.insertAdjacentHTML(
            "beforeend",
            html
        );

    }

}


/* ==========================================================
   IMAGE VIEWER
========================================================== */

function openImage(src) {

    const viewer =
        document.getElementById(
            "imageViewer"
        );

    const img =
        document.getElementById(
            "fullImage"
        );


    if (!viewer || !img) {
        return;
    }


    img.src =
        src;


    viewer.style.display =
        "flex";

}


function closeImage() {

    hideElement(
        "imageViewer"
    );

}


/* ==========================================================
   SOCKET CONNECT
========================================================== */

socket.on(
    "connect",
    function() {

        console.log(
            "2Chat Socket Connected"
        );


        socket.emit(
            "join",
            user.username
        );

    }
);


socket.on(
    "disconnect",
    function() {

        console.log(
            "2Chat Socket Disconnected"
        );

    }
);


/* ==========================================================
   RECEIVE MESSAGE
========================================================== */

socket.on(
    "receiveMessage",
    function(msg) {

        if (!msg) return;


        const isThisChat =
            (
                msg.sender === receiver &&
                msg.receiver === user.username
            )
            ||
            (
                msg.sender === user.username &&
                msg.receiver === receiver
            );


        if (!isThisChat) {
            return;
        }


        /*
           Duplicate protection.
        */

        if (
            msg._id &&
            messageExists(msg._id)
        ) {
            return;
        }


        appendMessage(
            msg,
            true
        );

    }
);


/* ==========================================================
   DELIVERED
========================================================== */

socket.on(
    "messageDelivered",
    function(data) {

        if (!data) return;


        const messageId =
            data.messageId ||
            data._id ||
            data.id;


        if (messageId) {

            updateMessageStatus(
                messageId,
                "delivered"
            );

        }

    }
);


/* ==========================================================
   SEEN
========================================================== */

socket.on(
    "messageSeen",
    function(data) {

        if (!data) return;


        const messageId =
            data.messageId ||
            data._id ||
            data.id;


        if (messageId) {

            updateMessageStatus(
                messageId,
                "seen"
            );

        }

    }
);


/* ==========================================================
   VOICE PLAYED RECEIPT
========================================================== */

socket.on("voicePlayed", function(data) {
    const messageId = data && (data.messageId || data._id || data.id);
    if (!messageId) return;
    const bubble = findMessageBubble(messageId);
    if (!bubble) return;
    const player = bubble.querySelector(".voice-player");
    if (player) {
        player.classList.remove("voice-listening");
        player.classList.add("voice-played");
    }
    bubble.classList.add("voice-played");
    const status = bubble.querySelector(".message-status");
    if (status) status.innerHTML = '<i class="fa-solid fa-check-double voice-listened-status"></i>';
});

/* ==========================================================
   MESSAGE DELETED
========================================================== */

socket.on(
    "messageDeleted",
    function(data) {

        if (!data) return;


        const messageId =
            data.messageId ||
            data._id ||
            data.id;


        if (!messageId) {
            return;
        }


        updateDeletedMessage(
            messageId
        );

    }
);


/* ==========================================================
   TYPING
========================================================== */

socket.on(
    "typing",
    function(data) {

        if (
            !data ||
            data.sender !== receiver
        ) {
            return;
        }


        const status =
            document.getElementById(
                "status"
            );


        if (status) {

            status.innerHTML =
                '<i class="fa-solid fa-pen"></i> Typing...';

        }

    }
);


socket.on(
    "stopTyping",
    function(data) {

        if (
            data &&
            data.sender &&
            data.sender !== receiver
        ) {
            return;
        }

        // Do not change online status here.
    }
);

/* ==========================================================
   ONLINE
========================================================== */

socket.on(
    "userOnline",
    function(username) {

        if (
            username !== receiver
        ) {
            return;
        }


        const status =
            document.getElementById(
                "status"
            );


        if (status) {

            status.innerHTML =
                '<i class="fa-solid fa-circle online-dot"></i> Online';

        }

    }
);


/* ==========================================================
   OFFLINE
========================================================== */

socket.on(
    "userOffline",
    function(username) {

        if (
            username !== receiver
        ) {
            return;
        }


        const status =
            document.getElementById(
                "status"
            );


        if (status) {

            status.innerHTML =
                '<i class="fa-regular fa-clock"></i> Offline';

        }

    }
);


/* ==========================================================
   CLICK OUTSIDE
========================================================== */

document.addEventListener(
    "click",
    function(e) {

        const messageMenu =
            document.getElementById(
                "messageMenu"
            );


        if (
            messageMenu &&
            !e.target.closest(
                "#messageMenu"
            )
        ) {

            messageMenu.style.display =
                "none";

        }


        const chatMenu =
            document.getElementById(
                "chatMenu"
            );


        if (
            chatMenu &&
            !e.target.closest(
                "#chatMenu"
            ) &&
            !e.target.closest(
                ".header-btn"
            )
        ) {

            chatMenu.style.display =
                "none";

        }


        const popup =
            document.getElementById(
                "reactionPopup"
            );


        if (
            popup &&
            !e.target.closest(
                "#reactionPopup"
            )
        ) {

            popup.style.display =
                "none";

            popup.style.transform =
                "";

        }

    }
);


/* ==========================================================
   ESCAPE
========================================================== */

document.addEventListener(
    "keydown",
    function(e) {

        if (
            e.key !== "Escape"
        ) {
            return;
        }


        hideElement("messageMenu");
        hideElement("chatMenu");
        hideElement("reactionPopup");
        hideElement("imageViewer");

    }
);


/* ==========================================================
   IMAGE VIEWER CLICK
========================================================== */

(document.getElementById("imageViewer")) && document.getElementById("imageViewer").addEventListener(
        "click",
        function(e) {

            if (
                e.target.id ===
                "imageViewer"
            ) {

                closeImage();

            }

        }
    );


/* ==========================================================
   ONLINE / OFFLINE
========================================================== */

window.addEventListener("focus", refreshLatestMessages);
document.addEventListener("visibilitychange", refreshLatestMessages);

window.addEventListener(
    "online",
    function() {

        console.log(
            "2Chat Online"
        );

        if (chatLoaded) {
            loadMessages(false);
        }

    }
);


window.addEventListener(
    "offline",
    function() {

        console.log(
            "2Chat Offline"
        );

    }
);


/* ==========================================================
   UTILITY
========================================================== */

function hideElement(id) {

    const element =
        document.getElementById(id);


    if (element) {

        element.style.display =
            "none";

    }

}


/* ==========================================================
   INITIAL LOAD
========================================================== */

function initializeChat() {

    loadChatUser();

    loadMessages(true);

    updateSendButton();

    // Start periodic refresh after the initial message load.
    setTimeout(() => {
        refreshLatestMessages();
        setInterval(refreshLatestMessages, 5000);
    }, 1200);

}

if (document.readyState === "loading") {

    document.addEventListener(
        "DOMContentLoaded",
        initializeChat
    );

} else {

    initializeChat();

}

// =========================================
// BLOCK CURRENT CHAT USER
// =========================================

async function blockCurrentUser() {

    if (!receiverUserId) {
        alert("User information is not ready.");
        return;
    }

    const confirmed = confirm(
        `Are you sure you want to block ${receiver}?`
    );

    if (!confirmed) return;

    try {

        const res = await fetch(
            `/api/users/block/${encodeURIComponent(receiverUserId)}`,
            {
                method: "POST",
                headers: {
                    "Authorization": "Bearer " + localStorage.getItem("token")
                }
            }
        );

        const data = await res.json();

        if (!res.ok || !data.success) {
            alert(data.message || "Failed to block user.");
            return;
        }

        alert("User blocked successfully.");

        hideElement("chatMenu");

        history.back();

    } catch (err) {

        console.error("BLOCK USER ERROR:", err);

        alert("Network error. Could not block user.");

    }
}

               
function openChatUserProfile() {
    if (!receiver) {
        alert("User profile not found.");
        return;
    }

    window.location.href =
        "/profile.html?username=" + encodeURIComponent(receiver);
}

/* ==========================================================
   FINISHED
========================================================== */

console.log(
    "2Chat Optimized Messenger Loaded Successfully"
);
                   
