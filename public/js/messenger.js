const me = JSON.parse(localStorage.getItem("user"));
let activeMessengerTab = "chats";

if (!me) {
location.href = "/login.html";
}

async function loadUsers() {
activeMessengerTab = "chats";

try{

const res = await fetch(
    "/api/messages/list/" + me.username,
    {
        headers: {
            "Authorization": "Bearer " + localStorage.getItem("token")
        }
    }
);
  
const data = await res.json();

if(!data.success) return;

let html = "";

data.chats.forEach(chat=>{

html += `

<div class="user"
onclick="openChat('${chat.username}')">

<div class="user-avatar-wrap">
<img src="${chat.avatar || '/images/default.png'}">
${chat.unread && chat.unread > 0
? `<span class="avatar-unread-badge">${chat.unread > 99 ? "99+" : chat.unread}</span>`
: ""}
${chat.online
? '<div class="online-dot"></div>'
: ''}
</div>

<div class="user-info">

<h3>${chat.username}</h3>

<p>${chat.lastMessage}</p>

</div>

<div style="
display:flex;
flex-direction:column;
align-items:end;
gap:6px;
">

<div class="chat-time">

${chat.time
? new Date(chat.time).toLocaleTimeString([],{
hour:"2-digit",
minute:"2-digit"
})
: ""}

</div>



</div>

</div>

`;

});

document.getElementById("users").innerHTML = html;

}catch(err){

console.log(err);

}

}

// SEARCH USERS AND EXISTING CHATS
const search = document.getElementById("searchUser");
let searchRequestId = 0;

async function searchPeople(value) {
    if (activeMessengerTab === "contacts") { setMessengerTab("chats"); }
    const requestId = ++searchRequestId;
    const container = document.getElementById("users");
    const keyword = value.trim();

    if (keyword.length < 2) {
        loadUsers();
        return;
    }

    container.textContent = "Searching users...";

    try {
        const response = await fetch(
            "/api/users/search/" + encodeURIComponent(keyword),
            {
                headers: {
                    "Authorization": "Bearer " + localStorage.getItem("token")
                }
            }
        );

        const data = await response.json();
        if (requestId !== searchRequestId) return;

        if (!response.ok || !data.success) {
            throw new Error(data.message || "User search failed.");
        }

        container.replaceChildren();

        if (!Array.isArray(data.users) || data.users.length === 0) {
            container.textContent = "No users found.";
            return;
        }

        data.users.forEach(foundUser => {
            const row = document.createElement("div");
            row.className = "user chat-search-result";

            const avatar = document.createElement("img");
            avatar.src = foundUser.avatar || "/images/default.png";
            avatar.alt = "User avatar";

            const info = document.createElement("div");
            info.className = "user-info";

            const name = document.createElement("h3");
            name.textContent = "@" + foundUser.username;

            const status = document.createElement("p");
            status.textContent = foundUser.canMessage
                ? (foundUser.accessReason === "contact" ? "In your phone contacts" : "Follows you")
                : "This user must follow you or be in your phone contacts before you can message";

            info.append(name, status);

            const action = document.createElement("button");
            action.type = "button";
            action.className = "chat-search-action";
            action.textContent = foundUser.canMessage
                ? "Message"
                : "Follow required";
            action.disabled = !foundUser.canMessage;

            if (foundUser.canMessage) {
                action.addEventListener("click", () => openChat(foundUser.username));
                row.addEventListener("click", () => openChat(foundUser.username));
            }

            row.append(avatar, info, action);
            container.appendChild(row);
        });
    } catch (error) {
        if (requestId !== searchRequestId) return;
        console.error("CHAT USER SEARCH ERROR:", error);
        container.textContent = error.message || "Search failed. Please try again.";
    }
}

const chatsTab = document.getElementById("chatsTab");
const contactsTab = document.getElementById("contactsTab");

function setMessengerTab(tab) {
    activeMessengerTab = tab;
    if (chatsTab) chatsTab.classList.toggle("active", tab === "chats");
    if (contactsTab) contactsTab.classList.toggle("active", tab === "contacts");
    if (search) search.placeholder = tab === "contacts" ? "Search contacts..." : "Search chats...";
}

async function loadContactMatches() {
    setMessengerTab("contacts");
    const container = document.getElementById("users");
    container.textContent = "Loading contacts...";
    try {
        const headers = { "Authorization": "Bearer " + localStorage.getItem("token"), "Content-Type": "application/json" };
        if (window.AndroidVoiceRecorder && typeof window.AndroidVoiceRecorder.requestContacts === "function") {
            window.on2ChatContactsResult = async result => {
                if (!result || !result.success) { container.textContent = (result && result.message) || "Could not access contacts."; return; }
                const sync = await fetch("/api/users/contacts/sync", { method:"POST", headers, body:JSON.stringify({phoneNumbers:result.phoneNumbers || []}) });
                const syncData = await sync.json();
                if (!sync.ok || !syncData.success) throw new Error(syncData.message || "Contact sync failed.");
                await renderContactMatches(container, headers);
            };
            window.AndroidVoiceRecorder.requestContacts();
        } else {
            container.textContent = "Contact sync is available in the 2Chat Android app. Open 2Chat on Android to sync your phone contacts.";
        }
    } catch (error) { console.error(error); container.textContent = error.message || "Could not sync contacts."; }
}

async function renderContactMatches(container, headers) {
    const response = await fetch("/api/users/contacts/matches", { headers });
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.message || "Could not load contacts.");
    container.replaceChildren();
    if (!data.users || !data.users.length) { container.textContent = "No 2Chat users found in your phone contacts yet."; return; }
    data.users.forEach(user => {
        const row = document.createElement("div"); row.className = "user";
        const avatar = document.createElement("img"); avatar.src = user.avatar || "/images/default.png"; avatar.alt = "User avatar";
        const info = document.createElement("div"); info.className = "user-info";
        const name = document.createElement("h3"); name.textContent = "@" + user.username;
        const status = document.createElement("p");
        status.textContent = user.phoneNumberVerified
            ? (user.online ? "Online · In your contacts · Verified number" : "In your contacts · Verified number")
            : (user.online ? "Online · In your contacts · Number not verified" : "In your contacts · Number not verified");
        info.append(name,status); row.append(avatar,info);
        row.addEventListener("click", () => openChat(user.username)); container.append(row);
    });
}

if (chatsTab) chatsTab.addEventListener("click", () => { setMessengerTab("chats"); if (search) search.value = ""; loadUsers(); });
if (contactsTab) contactsTab.addEventListener("click", () => { if (search) search.value = ""; loadContactMatches(); });

if (search) {
    search.addEventListener("input", () => {
        const value = search.value.trim();
        if (value.length < 2) {
            searchRequestId++;
            loadUsers();
        } else {
            searchPeople(value);
        }
    });
}

// OPEN CHAT

function openChat(username){

location.href =
"/chat.html?user=" + username;

}

// AUTO REFRESH

loadUsers();

setInterval(() => { if (activeMessengerTab === "chats" && (!search || !search.value.trim())) loadUsers(); },5000);
