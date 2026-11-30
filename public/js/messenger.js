const me = JSON.parse(localStorage.getItem("user"));

if (!me) {
location.href = "/login.html";
}

async function loadUsers() {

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

<img
src="${chat.avatar || '/images/default.png'}">

${chat.online
? '<div class="online-dot"></div>'
: ''}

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

${
chat.unread && chat.unread > 0

?

`<div class="unread">
${chat.unread}
</div>`

:

""

}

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
                ? "Follows you"
                : "This user must follow you before you can message";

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

setInterval(loadUsers,5000);
