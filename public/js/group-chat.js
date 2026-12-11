const socket = io({
    auth: {
        token: localStorage.getItem("token")
    }
});

const user =
JSON.parse(localStorage.getItem("user"));

if(!user){

location.href="/login.html";

}

const params =
new URLSearchParams(window.location.search);

const groupId =
params.get("id");

// ==========================
// JOIN GROUP SOCKET ROOM
// ==========================

if(groupId){

    socket.emit(
        "joinGroup",
        groupId
    );

}

const chat =
document.getElementById("groupChat");

const messageInput =
document.getElementById("message");

const sendBtn =
document.getElementById("sendBtn");
const recordBtn =
document.getElementById("recordBtn");

let mediaRecorder;

let audioChunks = [];

let recordedVoice = null;

// ==========================
// NATIVE GROUP VOICE
// ==========================

let usingNativeGroupVoice = false;

let groupVoiceTimer = null;

/* ==========================
   NATIVE GROUP VOICE CALLBACKS
========================== */

// Android ya fara recording
window.onNativeVoiceRecordingStarted = function(){

    isRecording = true;

    recordTime = 0;

    if(groupVoiceTimer){
        clearInterval(groupVoiceTimer);
    }

    groupVoiceTimer = setInterval(()=>{

        recordTime++;

    },1000);

    recordBtn.style.background = "red";

};


// Android ya gama recording
window.onNativeVoiceRecordingStopped = function(base64Audio){

    try{

        if(groupVoiceTimer){
            clearInterval(groupVoiceTimer);
            groupVoiceTimer = null;
        }

        const binary = atob(base64Audio);

        const bytes = new Uint8Array(binary.length);

        for(let i = 0; i < binary.length; i++){

            bytes[i] = binary.charCodeAt(i);

        }

        recordedVoice = new Blob(
            [bytes],
            {type:"audio/mp4"}
        );

        voicePlayer.src =
            URL.createObjectURL(recordedVoice);

        voicePlayer.load();

        voicePreview.style.display = "flex";

        isRecording = false;

        usingNativeGroupVoice = false;

        recordBtn.style.background = "";

    }catch(err){

        console.error(
            "NATIVE GROUP VOICE PREVIEW ERROR:",
            err
        );

        isRecording = false;

        usingNativeGroupVoice = false;

        recordBtn.style.background = "";

        alert("Could not prepare voice preview.");

    }

};


// Android ya samu kuskuren recording
window.onNativeVoiceRecordingError = function(message){

    if(groupVoiceTimer){

        clearInterval(groupVoiceTimer);

        groupVoiceTimer = null;

    }

    isRecording = false;

    usingNativeGroupVoice = false;

    recordBtn.style.background = "";

    console.error("NATIVE GROUP VOICE ERROR:",message);

    alert("Voice Recording Error:\n" + message);

};

const voicePreview =
document.getElementById("voicePreview");

const voicePlayer =
document.getElementById("voicePlayer");

const deleteVoice =
document.getElementById("deleteVoice");

let isRecording = false;

let recordTime = 0;

let currentGroup = null;

const groupAvatarCache = new Map();
function getGroupSenderProfile(username) {
    if (username === user.username) return user;
    return groupAvatarCache.get(username) || null;
}
function getGroupSenderAvatar(username) {
    const profile = getGroupSenderProfile(username);
    return (profile && (profile.avatar || profile.profilePicture)) || "/images/default.png";
}
async function loadGroupSenderAvatar(username, imageElement) {
    if (!username || !imageElement) return;
    let profile = getGroupSenderProfile(username);
    if (!profile) {
        try {
            const response = await fetch("/api/users/profile/" + encodeURIComponent(username), {
                headers: { "Authorization": "Bearer " + localStorage.getItem("token") }
            });
            if (!response.ok) return;
            const result = await response.json();
            if (!result.success || !result.user) return;
            profile = result.user;
            groupAvatarCache.set(username, profile);
        } catch (error) { console.warn("Could not load group sender avatar:", username, error); return; }
    }
    if (imageElement.isConnected) imageElement.src = profile.avatar || profile.profilePicture || "/images/default.png";
    const wrap = imageElement.parentElement;
    let mark = wrap && wrap.querySelector(".verified-avatar-mark");
    if (profile.verifiedBadgeActive === true && wrap && !mark) {
        mark = document.createElement("span");
        mark.className = "verified-avatar-mark";
        mark.title = "Verified account";
        mark.setAttribute("aria-label", "Verified account");
        mark.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i>';
        wrap.appendChild(mark);
    } else if (profile.verifiedBadgeActive !== true && mark) mark.remove();
}


/* ==========================
LOAD GROUP INFO
========================== */
async function loadGroup(){

    try{

        const token = localStorage.getItem("token");

if (!token) {
    alert("Your session has expired. Please login again.");
    return;
}

const res = await fetch(
    "/api/groups/" + groupId,
    {
        headers: {
            "Authorization": "Bearer " + token
        }
    }
);

        
        const data = await res.json();

        if(!data.success){

            alert("Group not found");

            history.back();

            return;

        }

        currentGroup = data.group;
        
        document.getElementById("groupName").innerText =
        data.group.name;

        document.getElementById("groupMembers").innerText =
        data.group.memberCount + " Members";

        document.getElementById("groupAvatar").src =
        data.group.avatar || "/images/default-group.png";

    }catch(err){

        console.error(err);

        alert("Failed to load group.");

    }

}

/* ==========================
LOAD MESSAGES
========================== */
async function loadMessages(){

    try{

        const token = localStorage.getItem("token");

if (!token) {
    console.error("Authentication token not found");
    return;
}

const res = await fetch(
    "/api/group-messages/" + groupId,
    {
        headers: {
            "Authorization": "Bearer " + token
        }
    }
);
    
        const data =
        await res.json();

        if(!data.success){

            chat.innerHTML = "";

            return;

        }

        chat.innerHTML = "";

        if(data.messages){

            data.messages.forEach(msg=>{

                appendMessage(msg);

            });

            const pinnedMessage =
    data.messages.find(
        msg => msg.pinned === true
    );

if(pinnedMessage){

    showPinnedMessage(
        pinnedMessage
    );

}else{

    hidePinnedMessage();

}
            

 }
        

        setTimeout(() => {

    observeMessagesForSeen();

}, 300);

        chat.scrollTop = chat.scrollHeight;

    }catch(err){

        console.error(err);

    }

}

/* ==========================
   OBSERVE MESSAGES FOR SEEN
========================== */

let seenObserver = null;

function observeMessagesForSeen(){

    if(seenObserver){

        seenObserver.disconnect();

    }

    seenObserver =
        new IntersectionObserver(
            (entries) => {

                entries.forEach(
                    entry => {

                        if(
                            entry.isIntersecting
                        ){

                            markMessageAsSeen(
                                entry.target
                            );

                        }

                    }
                );

            },
            {
                root: chat,

                threshold: 0.7
            }
        );

    const messages =
        chat.querySelectorAll(
            "[data-message-id]"
        );

    messages.forEach(
        messageElement => {

            if(
                messageElement.dataset.deleted ===
                "true"
            ){
                return;
            }

            seenObserver.observe(
                messageElement
            );

        }
    );

}

/* ==========================
   MARK GROUP MESSAGE AS SEEN
========================== */


async function markMessageAsSeen(messageElement){

    if(!messageElement){
        return;
    }

    const messageId =
        messageElement.dataset.messageId;

    const messageSender =
        messageElement.dataset.sender;

    if(
        !messageId ||
        !messageSender ||
        messageSender === user.username
    ){
        return;
    }

    if(
        messageElement.dataset.seen === "true"
    ){
        return;
    }

    try{

        const token =
            localStorage.getItem("token");

        if(!token){
            console.error("Authentication token not found");
            return;
        }

        const res =
            await fetch(
                "/api/group-messages/seen",
                {
                    method:"PUT",

                    headers:{
                        "Content-Type":
                            "application/json",

                        "Authorization":
                            "Bearer " + token
                    },

                    body:JSON.stringify({

                        messageId:
                            messageId,

                        username:
                            user.username

                    })
                }
            );

        const data =
            await res.json();

        if(
            !res.ok ||
            !data.success
        ){

            console.error(
                "MARK SEEN ERROR:",
                data.message
            );

            return;
        }

        messageElement.dataset.seen =
            "true";

        socket.emit(
            "groupMessageSeen",
            {
                groupId:
                    groupId,

                messageId:
                    messageId,

                username:
                    user.username
            }
        );

    }catch(err){

        console.error(
            "MARK SEEN ERROR:",
            err
        );

    }

}


function formatGroupMessageText(value) {

    let text = String(value == null ? "" : value);

    // Decode previously escaped HTML without executing the decoded markup.
    const decoder = document.createElement("textarea");
    for (let i = 0; i < 6; i++) {
        decoder.innerHTML = text;
        const decoded = decoder.value;
        if (decoded === text) break;
        text = decoded;
    }

    // Convert legacy stored anchor markup to its visible text only.
    if (/<\s*a\b/i.test(text) || /<\/\s*a\s*>/i.test(text)) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(text, "text/html");
        text = doc.body.textContent || "";
    }

    // Remove stray anchor attributes left by older malformed messages.
    text = text
        .replace(/\b(?:href|target|rel|class)\s*=\s*("[^"]*"|'[^']*'|[^\s>]*)/gi, "")
        .replace(/<\/?a\b[^>]*>/gi, "")
        .replace(/^\s*>+|>+\s*$/g, "")
        .replace(/[ \t]{2,}/g, " ");

    const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);

    const urlPattern = /https?:\/\/[^\s<>"']+|www\.[^\s<>"']+|(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?:\/[^\s<>"']*)?/gi;
    let result = "";
    let lastIndex = 0;
    let match;

    while ((match = urlPattern.exec(text)) !== null) {
        const originalURL = match[0];
        if (match.index > 0 && text[match.index - 1] === "@") continue;

        let cleanURL = originalURL;
        let ending = "";
        while (/[.,!?;:)\]}]$/.test(cleanURL)) {
            ending = cleanURL.slice(-1) + ending;
            cleanURL = cleanURL.slice(0, -1);
        }

        result += escapeHTML(text.slice(lastIndex, match.index));
        const href = /^(https?:\/\/)/i.test(cleanURL) ? cleanURL : "https://" + cleanURL;

        try {
            const parsed = new URL(href);
            if (parsed.protocol === "https:" || parsed.protocol === "http:") {
                result += '<a href="' + escapeHTML(parsed.href) + '" target="_self" rel="noopener noreferrer" class="group-message-link">' + escapeHTML(cleanURL) + '</a>';
            } else {
                result += escapeHTML(originalURL);
            }
        } catch {
            result += escapeHTML(originalURL);
        }

        result += escapeHTML(ending);
        lastIndex = match.index + originalURL.length;
    }

    result += escapeHTML(text.slice(lastIndex));
    return result.replace(/\r\n|\r|\n/g, "<br>");
}

/* ==========================
APPEND MESSAGE
========================== */
function appendMessage(msg){

    const mine =
        msg.sender === user.username;

    const hasBeenSeen =
    mine &&
    msg.seenBy &&
    msg.seenBy.some(
        seen => seen.username !== user.username
    );


        if(msg.deleted){

        const deletedMine =
            msg.sender === user.username;

        chat.insertAdjacentHTML(
            "beforeend",
            `
            <div
                class="${deletedMine ? "me" : "other"}"
                data-message-id="${msg._id}"
                data-sender="${msg.sender || ""}"
                data-deleted="true"
            >

                <div class="${
                    deletedMine
                    ? "bubble-me"
                    : "bubble-other"
                }">

                    <div class="deleted-message">
                        🗑️ This message was deleted
                    </div>

                    <div class="message-time">

    ${msg.edited ? "✏️ Edited • " : ""}

    ${new Date(
        msg.createdAt
    ).toLocaleTimeString([],{

        hour:"2-digit",
        minute:"2-digit"

    })}

</div>


                </div>

            </div>
            `
        );

        return;

    }

    // ==========================
    // VOICE
    // ==========================

    let voiceHTML = "";

    if(msg.voice){

        const duration =
            Number(msg.voiceDuration || 0);

        voiceHTML = `
            <div class="voice-message">

                <audio
                    controls
                    preload="metadata"
                    src="${msg.voice}">
                </audio>

                <span class="voice-duration">
                    ${duration}s
                </span>

            </div>
        `;

    }

    // ==========================
    // IMAGE
    // ==========================

    let imageHTML = "";

    if(msg.image){

        imageHTML = `
            <div class="message-image">

                <img
                    src="${msg.image}"
                    onclick="openImageViewer('${msg.image}')">

            </div>
        `;

    }

    // ==========================
    // TEXT
    // ==========================

    console.log("GROUP MESSAGE RAW TEXT:", msg.text);

    let textHTML = "";

if(msg.text){

    textHTML = `
        <div class="message-text">
            ${formatGroupMessageText(msg.text)}
        </div>
    `;

}

    // ==========================
// REPLY
// ==========================

let replyHTML = "";

if(msg.replyTo){

    let replyContent = "";

    if(msg.replyText){

        replyContent = `
            <div class="reply-text">
                ${msg.replyText}
            </div>
        `;

    }else if(msg.replyImage){

        replyContent = `
            <div class="reply-image">
                <img
                    src="${msg.replyImage}"
                    onclick="openImageViewer('${msg.replyImage}')">
            </div>
        `;

    }else{

        replyContent = `
            <div class="reply-text">
                Message
            </div>
        `;

    }

    replyHTML = `
        <div class="reply-message">

            <div class="reply-user">
                ${msg.replyUser || "User"}
            </div>

            ${replyContent}

        </div>
    `;

}

    // ==========================
    // REACTIONS
    // ==========================

    let reactionsHTML = "";

    if(
        msg.reactions &&
        msg.reactions.length > 0
    ){

        reactionsHTML = `
            <div class="message-reactions">

                ${msg.reactions.map(
                    reaction => `
                        <span
                            class="reaction-item">
                            ${reaction.emoji}
                        </span>
                    `
                ).join("")}

            </div>
        `;

    }

    // ==========================
    // MESSAGE
    // ==========================

    chat.insertAdjacentHTML(

        "beforeend",

        `
        
        <div
    class="${mine ? "me" : "other"}"
    data-message-id="${msg._id}"
    data-sender="${msg.sender || ""}"
    data-pinned="${msg.pinned ? "true" : "false"}"
    data-text="${encodeURIComponent(msg.text || "")}"
    data-image="${encodeURIComponent(msg.image || "")}"
    data-voice="${encodeURIComponent(msg.voice || "")}"
    data-reply-to="${msg.replyTo || ""}"
    data-reply-user="${encodeURIComponent(msg.replyUser || "")}"
    data-reply-text="${encodeURIComponent(msg.replyText || "")}"
    data-reply-image="${encodeURIComponent(msg.replyImage || "")}"
>

            <span class="group-sender-avatar-wrap"><img class="group-sender-avatar" src="${getGroupSenderAvatar(msg.sender)}" alt="Sender avatar" loading="lazy"></span>

            <div class="${
                mine
                ? "bubble-me"
                : "bubble-other"
            }">

                ${replyHTML}

${imageHTML}

${voiceHTML}

${textHTML}

<div class="message-time">

    ${new Date(
        msg.createdAt
    ).toLocaleTimeString([],{

        hour:"2-digit",
        minute:"2-digit"

    })}

</div>

${mine ? `
    <div
        class="message-seen ${hasBeenSeen ? "seen" : ""}"
        data-seen-message="${msg._id}"
    >
        ${hasBeenSeen ? "✓✓ Seen" : "✓"}
    </div>
` : ""}


${msg.pinned ? `
    <div class="pinned-label">
        📌 Pinned
    </div>
` : ""}

                ${reactionsHTML}

            </div>

        </div>
        `

    );

const newMessage =
    chat.querySelector(
        `[data-message-id="${msg._id}"]`
    );

if(newMessage){

    setupMessageLongPress(
        newMessage
    );

    const senderAvatarImage = newMessage.querySelector(".group-sender-avatar");
    if (senderAvatarImage) {
        loadGroupSenderAvatar(msg.sender, senderAvatarImage);
    }

}
    
}
/* ==========================
   MESSAGE ACTION MENU
========================== */

const messageActionMenu =
    document.getElementById("messageActionMenu");

const replyAction =
    document.getElementById("replyAction");

const copyAction =
    document.getElementById("copyAction");

const editAction =
    document.getElementById("editAction");

const pinAction =
    document.getElementById("pinAction");

function updatePinActionButton(messageElement){

    if(!pinAction || !messageElement){
        return;
    }

    const isPinned =
        messageElement.dataset.pinned === "true";

    pinAction.innerHTML =
        isPinned
        ? "📌 Unpin Message"
        : "📌 Pin Message";
}

let selectedMessageForAction = null;

let longPressTimer = null;


/* ==========================
   SHOW MENU
========================== */

function showMessageActionMenu(
    messageElement,
    x,
    y
){

    selectedMessageForAction =
        messageElement;

    updatePinActionButton(
    messageElement
);

    messageActionMenu.classList.add("show");

    const menuWidth =
        messageActionMenu.offsetWidth;

    const menuHeight =
        messageActionMenu.offsetHeight;

    let left = x;

    let top = y;

    /* Don't go outside screen */

    if(
        left + menuWidth >
        window.innerWidth - 10
    ){

        left =
            window.innerWidth -
            menuWidth -
            10;

    }

    if(
        top + menuHeight >
        window.innerHeight - 10
    ){

        top =
            window.innerHeight -
            menuHeight -
            10;

    }

    if(left < 10){

        left = 10;

    }

    if(top < 10){

        top = 10;

    }

    messageActionMenu.style.left =
        left + "px";

    messageActionMenu.style.top =
        top + "px";

}


/* ==========================
   CLOSE MENU
========================== */

function closeMessageActionMenu(){

    messageActionMenu.classList.remove(
        "show"
    );

    selectedMessageForAction = null;

}


/* ==========================
   REACTION BUTTONS IN ACTION MENU
========================== */

messageActionMenu
    .querySelectorAll("[data-emoji]")
    .forEach(button => {

        button.addEventListener("click", async function(e){

            e.stopPropagation();

            const emoji =
                this.dataset.emoji;

            if(!selectedMessageForAction){
                return;
            }

            const messageId =
                selectedMessageForAction.dataset.messageId;

            if(!messageId){
                return;
            }

            try{

                const res =
                    await fetch(
                        "/api/group-messages/react",
                        {
                            method:"PUT",

                            headers:{
    "Content-Type":
        "application/json",

    "Authorization":
        "Bearer " + localStorage.getItem("token")
},

                            body:JSON.stringify({

                                messageId:
                                    messageId,

                                username:
                                    user.username,

                                emoji:
                                    emoji

                            })
                        }
                    );

                const data =
                    await res.json();

                if(!res.ok || !data.success){

                    alert(
                        data.message ||
                        "Reaction failed."
                    );

                    return;
                }

                updateMessageReactions(
                    data.message
                );

                socket.emit(
                    "groupMessageReaction",
                    data.message
                );

                closeMessageActionMenu();

            }catch(err){

                console.error(
                    "REACTION ERROR:",
                    err
                );

                alert(
                    "Failed to send reaction."
                );

            }

        });

    });

/* ==========================
   COPY MESSAGE
========================== */

if(copyAction){

    copyAction.addEventListener("click", async function(e){

        e.stopPropagation();

        if(!selectedMessageForAction){
            return;
        }

        let messageText = "";

        try{

            messageText = decodeURIComponent(
                selectedMessageForAction.dataset.text || ""
            );

        }catch(error){

            console.error("COPY MESSAGE DECODE ERROR:", error);
            alert("Could not copy this message.");
            return;

        }

        if(!messageText.trim()){

            alert("This message has no text to copy.");
            return;

        }

        try{

            if(navigator.clipboard && window.isSecureContext){

                await navigator.clipboard.writeText(messageText);

            }else{

                const temporaryInput =
                    document.createElement("textarea");

                temporaryInput.value = messageText;
                temporaryInput.setAttribute("readonly", "");
                temporaryInput.style.position = "fixed";
                temporaryInput.style.opacity = "0";
                temporaryInput.style.left = "-9999px";

                document.body.appendChild(temporaryInput);

                temporaryInput.select();
                temporaryInput.setSelectionRange(
                    0,
                    temporaryInput.value.length
                );

                const copied =
                    document.execCommand("copy");

                temporaryInput.remove();

                if(!copied){
                    throw new Error("Clipboard copy was not successful.");
                }

            }

            closeMessageActionMenu();
            alert("Message copied.");

        }catch(error){

            console.error("COPY MESSAGE ERROR:", error);
            alert("Unable to copy message. Please try again.");

        }

    });

}

/* ==========================
   LONG PRESS
========================== */

function setupMessageLongPress(
    messageElement
){

    messageElement.addEventListener(
        "touchstart",
        function(e){

            if(e.touches.length !== 1){
                return;
            }

            const touch =
                e.touches[0];

            longPressTimer =
                setTimeout(()=>{

                    showMessageActionMenu(
                        messageElement,
                        touch.clientX,
                        touch.clientY
                    );

                },500);

        },
        {passive:true}
    );


    messageElement.addEventListener(
        "touchend",
        function(){

            clearTimeout(
                longPressTimer
            );

        }
    );


    messageElement.addEventListener(
        "touchmove",
        function(){

            clearTimeout(
                longPressTimer
            );

        }
    );


    /* Desktop */

    messageElement.addEventListener(
        "contextmenu",
        function(e){

            e.preventDefault();

            showMessageActionMenu(
                messageElement,
                e.clientX,
                e.clientY
            );

        }
    );

}


/* ==========================
   REPLY ACTION
========================== */

replyAction.addEventListener(
    "click",
    function(){

        if(
            !selectedMessageForAction
        ){
            return;
        }

        const element =
            selectedMessageForAction;

        const message = {

            _id:
                element.dataset.messageId,

            sender:
                element.dataset.sender || "",

            text:
                decodeURIComponent(
                    element.dataset.text || ""
                ),

            image:
                decodeURIComponent(
                    element.dataset.image || ""
                ),

            voice:
                decodeURIComponent(
                    element.dataset.voice || ""
                )

        };

        closeMessageActionMenu();

        startReply(message);

    }
);

/* ==========================
   DELETE MESSAGE
========================== */

const deleteAction =
    document.getElementById("deleteAction");


deleteAction.addEventListener(
    "click",
    async function(){

        if(!selectedMessageForAction){

            return;

        }

        const messageElement =
            selectedMessageForAction;

        const messageId =
            messageElement.dataset.messageId;

        const sender =
            messageElement.dataset.sender;

        if(!messageId){

            return;

        }

        // ==================================================
// CHECK DELETE PERMISSION
// ==================================================

const isMessageOwner =
    sender === user.username;

const isGroupOwner =
    currentGroup &&
    currentGroup.owner === user.username;

const isGroupAdmin =
    currentGroup &&
    Array.isArray(currentGroup.admins) &&
    currentGroup.admins.includes(
        user.username
    );


// Member zai iya delete nasa kawai
// Owner/Admin zai iya delete na kowa

if(
    !isMessageOwner &&
    !isGroupOwner &&
    !isGroupAdmin
){

    alert(
        "You don't have permission to delete this message."
    );

    closeMessageActionMenu();

    return;

}

        const confirmDelete =
            confirm(
                "Delete this message?"
            );

        if(!confirmDelete){

            return;

        }

        try{

            const res =
                await fetch(
                    "/api/group-messages/delete",
                    {

                        method:"PUT",

                        headers:{
    "Content-Type":
        "application/json",

    "Authorization":
        "Bearer " + localStorage.getItem("token")
},

                        body:JSON.stringify({

                            messageId:
                                messageId,

                            username:
                                user.username

                        })

                    }
                );

            const data =
                await res.json();

            if(!res.ok || !data.success){

                alert(
                    data.message ||
                    "Failed to delete message."
                );

                return;

            }


            /* ==========================
               UPDATE MY SCREEN
            ========================== */

            updateDeletedMessage(
                data.message
            );

            /* ==========================
               SOCKET
            ========================== */

            socket.emit(
                "groupMessageDeleted",
                data.message
            );

            /* ==========================
               CLOSE MENU
            ========================== */

            closeMessageActionMenu();

        }catch(err){

            console.error(
                "DELETE MESSAGE ERROR:",
                err
            );

            alert(
                "Failed to delete message."
            );

        }

    }
);

/* ==========================
   CLOSE WHEN CLICK OUTSIDE
========================== */

document.addEventListener(
    "click",
    function(e){

        if(
            !messageActionMenu.contains(e.target)
        ){

            closeMessageActionMenu();

        }

    }
);


/* ==========================
   GROUP TYPING INDICATOR
========================== */

let typingTimer = null;

messageInput.addEventListener("input", () => {

    // ==========================
    // AUTO RESIZE
    // ==========================

    messageInput.style.height = "auto";

    messageInput.style.height =
        messageInput.scrollHeight + "px";


    // ==========================
    // CHECK TEXT
    // ==========================

    if(messageInput.value.trim() === ""){

        socket.emit(
            "groupStopTyping",
            {
                groupId: groupId,
                username: user.username
            }
        );

        clearTimeout(typingTimer);

        return;

    }


    // ==========================
    // TYPING
    // ==========================

    socket.emit(
        "groupTyping",
        {
            groupId: groupId,
            username: user.username
        }
    );


    // ==========================
    // RESET TIMER
    // ==========================

    clearTimeout(typingTimer);


    typingTimer = setTimeout(() => {

        socket.emit(
            "groupStopTyping",
            {
                groupId: groupId,
                username: user.username
            }
        );

    }, 1500);

});

/* ==========================
START
========================== */

loadGroup();


loadMessages();

/* ==========================
SEND MESSAGE
========================== */

sendBtn.addEventListener("click", sendMessage);

messageInput.addEventListener("keydown",(e)=>{

    if(e.key==="Enter" && !e.shiftKey){

        e.preventDefault();

        sendMessage();

    }

});

async function sendMessage(){

    const text =
        messageInput.value.trim();

    console.log("Text:", text);
    console.log("Image:", selectedImage);
    console.log("Voice:", recordedVoice);
    console.log("Reply:", replyMessage);

    // ==========================
    // CHECK MESSAGE
    // ==========================

    if(
        text === "" &&
        !selectedImage &&
        !recordedVoice
    ){

        return;

    }

    // ==========================
    // FORM DATA
    // ==========================

    const formData =
        new FormData();

    formData.append(
        "groupId",
        groupId
    );

    formData.append(
        "sender",
        user.username
    );

    formData.append(
        "text",
        text
    );

    // ==========================
    // REPLY DATA
    // ==========================

    if(replyMessage){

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

    }else{

        formData.append(
            "replyTo",
            ""
        );

        formData.append(
            "replyUser",
            ""
        );

        formData.append(
            "replyText",
            ""
        );

        formData.append(
            "replyImage",
            ""
        );

    }

    // ==========================
    // IMAGE
    // ==========================

    if(selectedImage){

    formData.append(
        "image",
        selectedImage
    );

}
    
    // ==========================
    // VOICE
    // ==========================
    
if(recordedVoice){

    const voiceMime =
        recordedVoice.type || "audio/webm";

    const voiceExtension =
        voiceMime.includes("mp4") ? "m4a" : "webm";

    formData.append(
        "voice",
        recordedVoice,
        "voice." + voiceExtension
    );

    formData.append(
        "voiceDuration",
        recordTime
    );

}


    // ==========================
    // SEND
    // ==========================

    try{

        const token = localStorage.getItem("token");

if (!token) {
    alert("Your session has expired. Please login again.");
    return;
}

const res = await fetch(
    "/api/group-messages/send",
    {
        method: "POST",
        headers: {
            "Authorization": "Bearer " + token
        },
        body: formData
    }
);
        
        // ==========================
        // READ RESPONSE
        // ==========================

        const responseText =
            await res.text();

        console.log(
            "Server Response:",
            responseText
        );

        let data;

        try{

            data =
                JSON.parse(responseText);

        }catch(parseError){

            console.error(
                "Invalid JSON response:",
                parseError
            );

            alert(
                "Server returned an invalid response."
            );

            return;

        }

        // ==========================
        // SERVER ERROR
        // ==========================

        if(!res.ok || !data.success){

            alert(
                data.message ||
                "Message failed to send."
            );

            return;

        }

        // ==========================
        // SHOW MESSAGE
        // ==========================

        appendMessage(
            data.message
        );

        // ==========================
        // SOCKET
        // ==========================

        socket.emit(
            "groupMessage",
            data.message
        );

        // ==========================
        // CLEAR TEXT
        // ==========================

        messageInput.value = "";

        messageInput.style.height =
            "auto";

        // ==========================
        // CLEAR IMAGE
        // ==========================

        removeImage();

        // ==========================
        // CLEAR VOICE
        // ==========================

        recordedVoice = null;

        if(voicePlayer){

            voicePlayer.pause();

            voicePlayer.removeAttribute(
                "src"
            );

            voicePlayer.load();

        }

        if(voicePreview){

            voicePreview.style.display =
                "none";

        }

        // Reset recording time
        recordTime = 0;

        // ==========================
        // SCROLL CHAT
        // ==========================

        chat.scrollTop =
            chat.scrollHeight;

        console.log(
            "Message sent successfully."
        );

    }catch(err){

        console.error(
            "SEND MESSAGE ERROR:",
            err
        );

        alert(
            "Failed to send message."
        );

    }

}

/* ==========================
SOCKET
========================== */

socket.on("newGroupMessage",(msg)=>{

    if(msg.sender === user.username){
        return;
    }

    appendMessage(msg);

    chat.scrollTop =
        chat.scrollHeight;

    setTimeout(() => {

        observeMessagesForSeen();

    }, 100);

});


/* ==========================
GROUP INFO BUTTON
========================== */

document
.getElementById("groupInfoBtn")
.addEventListener("click",()=>{

    location.href =
    "/group-info.html?id=" + groupId;

});

function removeImage(){

    selectedImage = null;

    groupImage.value = "";

    document.getElementById("previewImage").src = "";

    document.getElementById("previewBox").style.display = "none";

}

const groupImage =
document.getElementById("groupImage");

let selectedImage = null;

groupImage.addEventListener("change",(e)=>{

    const file = e.target.files[0];

    if(!file) return;

    selectedImage = file;

    const reader = new FileReader();

    reader.onload = function(){

        document.getElementById("previewImage").src =
        reader.result;

        document.getElementById("previewBox").style.display =
        "block";

    };

    reader.readAsDataURL(file);

});

/* ==========================
IMAGE VIEWER
========================== */

const imageViewer =
document.getElementById("imageViewer");

const viewerImage =
document.getElementById("viewerImage");

const closeViewer =
document.getElementById("closeViewer");

function openImage(src){

    viewerImage.src = src;

    imageViewer.classList.add("show");

}

function closeImage(){

    imageViewer.classList.remove("show");

}

closeViewer.onclick = closeImage;

imageViewer.onclick = function(e){

    if(e.target === imageViewer){

        closeImage();

    }

};


/* ==========================
GROUP VOICE RECORDING
NATIVE ANDROID + BROWSER
========================== */

let usingNativeVoiceRecorder = false;
let isStartingNativeRecording = false;
let nativeStopRequested = false;
let nativeRecordTimer = null;

// ==========================
// RECORD BUTTON
// ==========================

// TAP TO START / TAP TO STOP

recordBtn.addEventListener("click", toggleVoiceRecording);

function toggleVoiceRecording(){

    if(isRecording || isStartingNativeRecording){

        stopRecording();

    }else{

        startRecording();

    }

}

// ==========================
// NATIVE RECORDING CALLBACKS
// ==========================

window.onNativeVoiceRecordingStarted = function(){

    isStartingNativeRecording = false;
    isRecording = true;
    recordTime = 0;

    recordBtn.style.background = "red";

    clearInterval(nativeRecordTimer);

    nativeRecordTimer = setInterval(() => {
        recordTime++;
    }, 1000);

    // Idan an saki button kafin recorder ya fara
    if(nativeStopRequested){
        nativeStopRequested = false;
        stopRecording();
    }

};

window.onNativeVoiceRecordingStopped = function(base64Audio){

    clearInterval(nativeRecordTimer);
    nativeRecordTimer = null;

    isRecording = false;
    isStartingNativeRecording = false;
    usingNativeVoiceRecorder = false;
    nativeStopRequested = false;

    recordBtn.style.background = "";

    try{

        const binary = atob(base64Audio);
        const bytes = new Uint8Array(binary.length);

        for(let i = 0; i < binary.length; i++){
            bytes[i] = binary.charCodeAt(i);
        }

        recordedVoice = new Blob(
            [bytes],
            { type: "audio/mp4" }
        );

        voicePlayer.src = URL.createObjectURL(recordedVoice);
        voicePlayer.load();

        voicePreview.style.display = "flex";

    }catch(err){

        console.error("GROUP NATIVE VOICE ERROR:", err);

        recordedVoice = null;

        alert("Could not prepare voice preview.");

    }

};

window.onNativeVoiceRecordingError = function(message){

    clearInterval(nativeRecordTimer);
    nativeRecordTimer = null;

    isRecording = false;
    isStartingNativeRecording = false;
    usingNativeVoiceRecorder = false;
    nativeStopRequested = false;

    recordBtn.style.background = "";

    console.error("GROUP NATIVE VOICE ERROR:", message);

    alert("Voice Recording Error: " + message);

};

// ==========================
// START RECORDING
// ==========================


async function startRecording(){

    if(isRecording) return;

    // ==========================
    // ANDROID NATIVE RECORDER
    // ==========================

    if(
        window.AndroidVoiceRecorder &&
        typeof window.AndroidVoiceRecorder.startRecording === "function"
    ){

        try{

            usingNativeGroupVoice = true;

isStartingNativeRecording = true;
nativeStopRequested = false;

audioChunks = [];
recordedVoice = null;
recordTime = 0;

window.AndroidVoiceRecorder.startRecording();
        }catch(err){

            usingNativeGroupVoice = false;

            console.error("NATIVE GROUP VOICE ERROR:", err);

            alert("Could not start voice recording.");

        }

        return;
    }

    // ==========================
    // BROWSER RECORDER
    // ==========================

    try{

        const stream =
            await navigator.mediaDevices.getUserMedia({
                audio:true
            });

        mediaRecorder =
            new MediaRecorder(stream);

        audioChunks = [];

        recordTime = 0;

        mediaRecorder.ondataavailable = (e)=>{

            audioChunks.push(e.data);

        };

        mediaRecorder.onstart = ()=>{

            mediaRecorder.timer = setInterval(()=>{

                recordTime++;

            },1000);

        };

        mediaRecorder.onstop = ()=>{

            clearInterval(mediaRecorder.timer);

            stream.getTracks().forEach(track=>track.stop());

            recordedVoice =
                new Blob(audioChunks,{
                    type:"audio/webm"
                });

            voicePlayer.src =
                URL.createObjectURL(recordedVoice);

            voicePreview.style.display = "flex";

        };

        mediaRecorder.start();

        isRecording = true;

        recordBtn.style.background = "red";

    }catch(err){

        console.error(err);

        alert("Microphone Permission Denied");

    }

}


// ==========================
// STOP RECORDING
// ==========================

function stopRecording(){

    // ANDROID NATIVE
    if(usingNativeGroupVoice){

        // Idan Android bai gama fara recording ba
        if(isStartingNativeRecording){

            nativeStopRequested = true;
            return;

        }

        if(!isRecording) return;

        nativeStopRequested = false;

        window.AndroidVoiceRecorder.stopRecording();

        return;
    }

    // BROWSER
    if(!isRecording) return;

    mediaRecorder.stop();

    isRecording = false;

    recordBtn.style.background = "";

}


// ==========================
// DELETE VOICE PREVIEW
// ==========================

deleteVoice.onclick = ()=>{

    recordedVoice = null;

    voicePlayer.pause();
    voicePlayer.removeAttribute("src");
    voicePlayer.load();

    voicePreview.style.display = "none";

    recordTime = 0;

};

/* ==========================
GROUP MESSAGE REACTION
========================== */

socket.on("groupMessageReaction", (message) => {

    if(!message || !message._id){
        return;
    }

    updateMessageReactions(message);

});


/* ==========================
   GROUP MESSAGE SEEN
========================== */

socket.on(
    "groupMessageSeen",
    (data) => {

        if(!data){
            return;
        }

        const {
            messageId,
            username
        } = data;

        if(
            !messageId ||
            !username
        ){
            return;
        }

        // Kada sender ya canza nasa UI
        if(username === user.username){
            return;
        }

        updateMessageSeen(data);

    }
);

function updateMessageReactions(message){

    const messageElement =
        document.querySelector(
            `[data-message-id="${message._id}"]`
        );

    if(!messageElement){
        return;
    }

    let reactionBox =
        messageElement.querySelector(
            ".message-reactions"
        );

    // ==========================
    // CREATE REACTION BOX
    // ==========================

    if(!reactionBox){

        reactionBox =
            document.createElement("div");

        reactionBox.className =
            "message-reactions";

        const bubble =
            messageElement.querySelector(
                ".bubble-me, .bubble-other"
            );

        if(bubble){

            bubble.appendChild(
                reactionBox
            );

        }

    }

    // ==========================
    // NO REACTIONS
    // ==========================

    if(
        !message.reactions ||
        message.reactions.length === 0
    ){

        reactionBox.innerHTML = "";

        reactionBox.style.display =
            "none";

        return;

    }

    // ==========================
    // SHOW REACTIONS
    // ==========================

    reactionBox.innerHTML = "";

    reactionBox.style.display =
        "flex";

    message.reactions.forEach(
        reaction => {

            const span =
                document.createElement("span");

            span.className =
                "reaction-item";

            span.innerText =
                reaction.emoji;

            reactionBox.appendChild(
                span
            );

        }
    );

}

/* ==========================
   UPDATE MESSAGE SEEN UI
========================== */

function updateMessageSeen(data){

    if(!data || !data.messageId){
        return;
    }

    const seenElement =
        document.querySelector(
            `[data-seen-message="${data.messageId}"]`
        );

    if(!seenElement){
        return;
    }

    seenElement.innerHTML =
        "✓✓ Seen";

    seenElement.classList.add(
        "seen"
    );

}

/* ==========================
   REACTION PICKER
========================== */

const reactionPicker =
    document.getElementById("reactionPicker");

let reactionMessageId = null;


function showReactionPicker(messageElement){

    reactionMessageId =
        messageElement.dataset.messageId;

    const rect =
        messageElement.getBoundingClientRect();

    reactionPicker.style.left =
        Math.max(
            10,
            rect.left
        ) + "px";

    reactionPicker.style.top =
        Math.max(
            10,
            rect.top - 55
        ) + "px";

    reactionPicker.classList.add("show");

}


function hideReactionPicker(){

    reactionPicker.classList.remove("show");

    reactionMessageId = null;

}

function openReactionPicker(e, messageElement){

    e.preventDefault();

    showReactionPicker(messageElement);

}

/* ==========================
   SEND MESSAGE REACTION
========================== */

reactionPicker
    .querySelectorAll("button")
    .forEach(button => {

        button.addEventListener("click", async () => {

            const emoji =
                button.dataset.emoji;

            if(!reactionMessageId){

                hideReactionPicker();

                return;

            }

            try{

                const res =
                    await fetch(
                        "/api/group-messages/react",
                        {
                            method:"PUT",

                            headers:{
    "Content-Type":
        "application/json",

    "Authorization":
        "Bearer " + localStorage.getItem("token")
},

                            body:JSON.stringify({

                                messageId:
                                    reactionMessageId,

                                username:
                                    user.username,

                                emoji:
                                    emoji

                            })
                        }
                    );

                const data =
                    await res.json();

                if(!res.ok || !data.success){

                    alert(
                        data.message ||
                        "Reaction failed."
                    );

                    return;

                }

                // ==========================
                // UPDATE MESSAGE
                // ==========================

                updateMessageReactions(
                    data.message
                );

                // ==========================
                // SEND TO GROUP
                // ==========================

                socket.emit(
                    "groupMessageReaction",
                    data.message
                );

                hideReactionPicker();

            }catch(err){

                console.error(
                    "REACTION ERROR:",
                    err
                );

                alert(
                    "Failed to send reaction."
                );

            }

        });

    });

/* ==========================
   REPLY PREVIEW UI
========================== */

const replyPreview =
    document.getElementById("replyPreview");

const replyUser =
    document.getElementById("replyUser");

const replyPreviewText =
    document.getElementById("replyPreviewText");

const cancelReply =
    document.getElementById("cancelReply");

let replyMessage = null;


/* ==========================
   START REPLY
========================== */

function startReply(message){

    replyMessage = message;

    replyUser.textContent =
        message.sender || "";

    if(message.text){

        replyPreviewText.textContent =
            message.text;

    }else if(message.image){

        replyPreviewText.textContent =
            "📷 Photo";

    }else if(message.voice){

        replyPreviewText.textContent =
            "🎤 Voice message";

    }else{

        replyPreviewText.textContent =
            "Message";

    }

    replyPreview.style.display =
        "flex";

    messageInput.focus();

}


/* ==========================
   CANCEL REPLY
========================== */

function cancelReplyMessage(){

    replyMessage = null;

    replyPreview.style.display =
        "none";

    replyUser.textContent =
        "";

    replyPreviewText.textContent =
        "";

}


cancelReply.addEventListener(
    "click",
    cancelReplyMessage
);


/* ==========================
   OPEN REPLY MENU
========================== */

function openReplyMenu(event, messageElement){

    event.preventDefault();

    const message = {

        _id:
            messageElement.dataset.messageId,

        sender:
            messageElement.dataset.sender || "",

        text:
            decodeURIComponent(
                messageElement.dataset.text || ""
            ),

        image:
            decodeURIComponent(
                messageElement.dataset.image || ""
            ),

        voice:
            decodeURIComponent(
                messageElement.dataset.voice || ""
            )

    };

    startReply(message);

}

/* ==========================
   UPDATE DELETED MESSAGE
========================== */

function updateDeletedMessage(message){

    if(!message || !message._id){

        return;

    }

    const messageElement =
        document.querySelector(
            `[data-message-id="${message._id}"]`
        );

    if(!messageElement){

        return;

    }

    const bubble =
        messageElement.querySelector(
            ".bubble-me, .bubble-other"
        );

    if(!bubble){

        return;

    }

    bubble.innerHTML = `

        <div class="deleted-message">

            🗑️ This message was deleted

        </div>

        <div class="message-time">

            ${new Date(
                message.createdAt
            ).toLocaleTimeString([],{

                hour:"2-digit",
                minute:"2-digit"

            })}

        </div>

    `;

    // Prevent actions on deleted message
    messageElement.dataset.deleted = "true";

}

/* ==========================
   REALTIME MESSAGE DELETE
========================== */

socket.on(
    "groupMessageDeleted",
    (message)=>{

        if(!message || !message._id){

            return;

        }

        updateDeletedMessage(
            message
        );

    }
);

/* ==========================
   EDIT MESSAGE
========================== */

editAction.addEventListener(
    "click",
    async function(){

        if(!selectedMessageForAction){
            return;
        }

        const messageElement =
            selectedMessageForAction;

        const messageId =
            messageElement.dataset.messageId;

        const sender =
            messageElement.dataset.sender;

        const oldText =
            decodeURIComponent(
                messageElement.dataset.text || ""
            );

        if(sender !== user.username){

            alert(
                "You can only edit your own message."
            );

            closeMessageActionMenu();

            return;

        }

        if(!oldText){

            alert(
                "Only text messages can be edited."
            );

            closeMessageActionMenu();

            return;

        }

        const newText =
            prompt(
                "Edit message:",
                oldText
            );

        if(newText === null){
            return;
        }

        if(newText.trim() === ""){

            alert(
                "Message cannot be empty."
            );

            return;

        }

        if(newText.trim() === oldText.trim()){

            closeMessageActionMenu();

            return;

        }

        try{

            const res =
                await fetch(
                    "/api/group-messages/edit",
                    {

                        method:"PUT",

                        headers:{
    "Content-Type":
        "application/json",

    "Authorization":
        "Bearer " + localStorage.getItem("token")
},
                        
                        body:JSON.stringify({

                            messageId:
                                messageId,

                            username:
                                user.username,

                            text:
                                newText.trim()

                        })

                    }
                );

            const data =
                await res.json();

            if(!res.ok || !data.success){

                alert(
                    data.message ||
                    "Failed to edit message."
                );

                return;

            }

            /* UPDATE MY SCREEN */

            updateEditedMessage(
                data.message
            );

            /* SEND SOCKET */

            socket.emit(
                "groupMessageEdited",
                data.message
            );

            closeMessageActionMenu();

        }catch(err){

            console.error(
                "EDIT MESSAGE ERROR:",
                err
            );

            alert(
                "Failed to edit message."
            );

        }

    }
);

/* ==========================
   UPDATE EDITED MESSAGE
========================== */

function updateEditedMessage(message){

    if(!message || !message._id){
        return;
    }

    const messageElement =
        document.querySelector(
            `[data-message-id="${message._id}"]`
        );

    if(!messageElement){
        return;
    }

    const textElement =
        messageElement.querySelector(
            ".message-text"
        );

    if(textElement){

        textElement.textContent =
            message.text;

    }

    messageElement.dataset.text =
        encodeURIComponent(
            message.text || ""
        );

    const timeElement =
        messageElement.querySelector(
            ".message-time"
        );

    if(timeElement){

        timeElement.innerHTML = `

            ✏️ Edited • 

            ${new Date(
                message.createdAt
            ).toLocaleTimeString([],{

                hour:"2-digit",
                minute:"2-digit"

            })}

        `;

    }

}

/* ==========================
   GROUP TYPING UI
========================== */

const groupTypingIndicator =
    document.getElementById(
        "groupTypingIndicator"
    );

const typingUsername =
    document.getElementById(
        "typingUsername"
    );


let typingUsers = new Set();


/* ==========================
   USER IS TYPING
========================== */

socket.on(
    "groupTyping",
    (data) => {

        if(!data || !data.username){
            return;
        }

        // Kada mu nuna typing ɗin kanmu
        if(
            data.username ===
            user.username
        ){
            return;
        }


        typingUsers.add(
            data.username
        );


        updateGroupTypingUI();

    }
);


/* ==========================
   USER STOP TYPING
========================== */

socket.on(
    "groupStopTyping",
    (data) => {

        if(!data || !data.username){
            return;
        }


        typingUsers.delete(
            data.username
        );


        updateGroupTypingUI();

    }
);


/* ==========================
   UPDATE TYPING UI
========================== */

function updateGroupTypingUI(){

    if(!groupTypingIndicator){
        return;
    }


    if(typingUsers.size === 0){

        groupTypingIndicator.classList.remove(
            "show"
        );

        typingUsername.textContent = "";

        return;

    }


    const users =
        Array.from(typingUsers);


    if(users.length === 1){

        typingUsername.textContent =
            users[0];

    }
    else if(users.length === 2){

        typingUsername.textContent =
            users.join(" and ");

    }
    else{

        typingUsername.textContent =
            users.length + " people";

    }


    groupTypingIndicator.classList.add(
        "show"
    );

}

// ==================================================
// PIN / UNPIN GROUP MESSAGE
// ==================================================

pinAction.addEventListener(
    "click",
    async function(){

        if(!selectedMessageForAction){
            return;
        }

        const messageElement =
            selectedMessageForAction;

        const messageId =
            messageElement.dataset.messageId;

        const isPinned =
            messageElement.dataset.pinned === "true";

        if(!messageId){
            return;
        }

        try{

            const endpoint =
                isPinned
                ? "/api/group-messages/unpin"
                : "/api/group-messages/pin";

            const res =
                await fetch(
                    endpoint,
                    {
                        method: "PUT",

                        headers:{
    "Content-Type":
        "application/json",

    "Authorization":
        "Bearer " + localStorage.getItem("token")
},
                        

                        body: JSON.stringify({

                            messageId:
                                messageId,

                            username:
                                user.username

                        })
                    }
                );

            const data =
                await res.json();

            if(!res.ok || !data.success){

                alert(
                    data.message ||
                    "Failed to update pinned message."
                );

                return;
            }

            updatePinnedMessage(
                data.message
            );

            socket.emit(
                isPinned
                ? "groupMessageUnpinned"
                : "groupMessagePinned",
                data.message
            );

            closeMessageActionMenu();

        }catch(err){

            console.error(
                "PIN MESSAGE ERROR:",
                err
            );

            alert(
                "Failed to update pinned message."
            );

        }

    }
);


    function updatePinnedMessage(message){

    if(!message || !message._id){
        return;
    }

    const messageElement =
        document.querySelector(
            `[data-message-id="${message._id}"]`
        );

    if(!messageElement){
        return;
    }

    messageElement.dataset.pinned =
        message.pinned
        ? "true"
        : "false";

    const bubble =
        messageElement.querySelector(
            ".bubble-me, .bubble-other"
        );

    if(!bubble){
        return;
    }

    let pinnedLabel =
        bubble.querySelector(
            ".pinned-label"
        );

    if(message.pinned){

        if(!pinnedLabel){

            pinnedLabel =
                document.createElement("div");

            pinnedLabel.className =
                "pinned-label";

            pinnedLabel.innerText =
                "📌 Pinned";

            bubble.appendChild(
                pinnedLabel
            );

        }

        // SHOW PINNED BAR
        showPinnedMessage(
            message
        );

    }else{

        if(pinnedLabel){

            pinnedLabel.remove();

        }

        // HIDE PINNED BAR
        hidePinnedMessage();

    }

}        

// ==================================================
// REALTIME PIN
// ==================================================

socket.on(
    "groupMessagePinned",
    (message) => {

        if(!message || !message._id){
            return;
        }

        updatePinnedMessage(
            message
        );

    }
);


// ==================================================
// REALTIME UNPIN
// ==================================================

socket.on(
    "groupMessageUnpinned",
    (message) => {

        if(!message || !message._id){
            return;
        }

        updatePinnedMessage(
            message
        );

    }
);

// ==================================================
// PINNED MESSAGE BAR
// ==================================================

const pinnedMessageBar =
    document.getElementById(
        "pinnedMessageBar"
    );

const pinnedMessageText =
    document.getElementById(
        "pinnedMessageText"
    );

const pinnedMessageTitle =
    document.getElementById(
        "pinnedMessageTitle"
    );

const closePinnedMessage =
    document.getElementById(
        "closePinnedMessage"
    );


function showPinnedMessage(message){

    if(
        !message ||
        !message._id ||
        !message.pinned
    ){
        return;
    }

    if(!pinnedMessageBar){
        return;
    }

    let text = "";

    if(message.text){

        text = message.text;

    }else if(message.image){

        text = "📷 Photo";

    }else if(message.voice){

        text = "🎤 Voice message";

    }else{

        text = "Message";

    }

    pinnedMessageTitle.textContent =
        "Pinned by " +
        (message.pinnedBy || "User");

    pinnedMessageText.textContent =
        text;

    pinnedMessageBar.classList.add(
        "show"
    );

}


function hidePinnedMessage(){

    if(!pinnedMessageBar){
        return;
    }

    pinnedMessageBar.classList.remove(
        "show"
    );

}

if(closePinnedMessage){

    closePinnedMessage.addEventListener(
        "click",
        hidePinnedMessage
    );

}

