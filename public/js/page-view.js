(async function () {
"use strict";
const root = document.getElementById("pageView");
const pathMatch = location.pathname.match(/^\/page\/([a-z0-9][a-z0-9._-]{1,28}[a-z0-9])\/?$/i);
const username = (pathMatch ? decodeURIComponent(pathMatch[1]) : new URLSearchParams(location.search).get("username") || "").trim().toLowerCase();
const token = () => localStorage.getItem("token") || "";
const authHeaders = extra => ({ ...(extra || {}), ...(token() ? { Authorization: "Bearer " + token() } : {}) });
const el = (tag, text, cls) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (cls) node.className = cls; return node; };
const safeUrl = value => typeof value === "string" && /^https?:\/\//i.test(value) ? value : "";
let page = null, access = { isOwner: false, isFollowing: false, isBlocked: false }, posts = [], activeTab = "posts";
let postsPage = 1, postsHasMore = false, postsLoading = false;

async function request(url, options = {}) {
    const headers = authHeaders(options.headers);
    const response = await fetch(url, { ...options, headers });
    let data = {};
    try { data = await response.json(); } catch (_) {}
    if (!response.ok || data.success === false) throw new Error(data.message || "Request failed.");
    return data;
}
function updateFollowerCount(value) {
    const node = document.getElementById("pageFollowerCount");
    if (node) node.textContent = Number(value || 0).toLocaleString() + " followers";
}
function renderCommentsArea(post, panel) {
    const form = el("form", undefined, "comment-form");
    const input = el("input"); input.type = "text"; input.maxLength = 2000; input.placeholder = "Write a comment…"; input.required = true;
    const send = el("button", "Comment", "primary-button"); send.type = "submit";
    form.append(input, send);
    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (!token()) { alert("Log in to comment on this Page."); return; }
        send.disabled = true;
        try {
            await request("/api/page-social/posts/" + post.id + "/comments", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ text: input.value.trim() })
            });
            input.value = "";
            await loadComments(post, panel);
            post.commentCount += 1;
            const count = panel.closest(".post-card").querySelector("[data-comment-count]");
            if (count) count.textContent = String(post.commentCount);
        } catch (error) { alert(error.message); }
        finally { send.disabled = false; }
    });
    panel.append(form);
}
async function loadComments(post, panel) {
    const data = await request("/api/page-social/posts/" + post.id + "/comments");
    panel.querySelectorAll(".comment-item").forEach(node => node.remove());
    data.comments.filter(comment => !comment.parentId).forEach(comment => {
        const item = el("div", undefined, "comment-item");
        const line = el("p", undefined, "comment-line");
        const strong = el("strong", comment.username); line.append(strong, document.createTextNode(" " + comment.text));
        item.append(line);
        const replyButton = el("button", "Reply", "text-button"); replyButton.type = "button";
        replyButton.addEventListener("click", () => {
            let reply = item.querySelector(".reply-form");
            if (reply) { reply.remove(); return; }
            reply = el("form", undefined, "reply-form");
            const field = el("input"); field.required = true; field.maxLength = 2000; field.placeholder = "Write a reply…";
            const send = el("button", "Send", "text-button"); send.type = "submit"; reply.append(field, send);
            reply.addEventListener("submit", async event => {
                event.preventDefault();
                if (!token()) { alert("Log in to reply."); return; }
                send.disabled = true;
                try {
                    await request("/api/page-social/posts/" + post.id + "/comments", {
                        method: "POST", headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ text: field.value.trim(), parentId: comment.id })
                    });
                    await loadComments(post, panel);
                } catch (error) { alert(error.message); }
            });
            item.append(reply);
        });
        item.append(replyButton);
        data.comments.filter(reply => reply.parentId === comment.id).forEach(reply => {
            const child = el("p", reply.username + ": " + reply.text, "comment-reply");
            item.append(child);
        });
        panel.insertBefore(item, panel.querySelector(".comment-form"));
    });
}
function renderPost(post) {
    const card = el("article", undefined, "post-card"); card.id = "page-post-" + post.id;
    if (post.pinnedAt) card.append(el("div", "📌 Pinned post", "post-pinned-label"));
    const head = el("div", undefined, "post-head");
    const avatarWrap = el("span", undefined, "post-page-avatar-wrap");
    const mini = el("img", undefined, "post-page-avatar"); mini.src = page.avatar || "/images/default.png"; mini.alt = "";
    avatarWrap.append(mini);
    if (page.verifiedBadgeActive === true) {
        const verified = el("span", "✓", "post-page-verified-mark");
        verified.title = "Verified 2Chat Page";
        verified.setAttribute("aria-label", "Verified 2Chat Page");
        avatarWrap.append(verified);
    }
    const identity = el("div");
    const nameLine = el("span", undefined, "post-page-name-line");
    nameLine.append(el("strong", page.name));
    if (page.verifiedBadgeActive === true) {
        const verified = el("span", "✓", "post-page-name-verified");
        verified.title = "Verified 2Chat Page";
        verified.setAttribute("aria-label", "Verified 2Chat Page");
        nameLine.append(verified);
    }
    identity.append(nameLine, el("small", "@" + page.username + " · " + new Date(post.createdAt).toLocaleString()));
    head.append(avatarWrap, identity);
    if (access.isOwner) {
        const pin = el("button", post.pinnedAt ? "Unpin" : "Pin", "post-pin-button");
        pin.type = "button";
        pin.title = post.pinnedAt ? "Unpin this post" : "Pin this post to the top of the Page";
        pin.addEventListener("click", async () => {
            pin.disabled = true;
            try {
                const result = await request("/api/page-social/posts/" + post.id + "/pin", { method: "PUT" });
                post.pinnedAt = result.pinned ? result.pinnedAt : null;
                renderFeed();
            } catch (error) { alert(error.message); }
            finally { pin.disabled = false; }
        });
        head.append(pin);
        const remove = el("button", "•••", "more-button"); remove.type = "button"; remove.title = "Remove post";
        remove.addEventListener("click", async () => {
            if (!confirm("Remove this Page post?")) return;
            try { await request("/api/page-social/posts/" + post.id, { method: "DELETE" }); posts = posts.filter(item => item.id !== post.id); renderFeed(); }
            catch (error) { alert(error.message); }
        });
        head.append(remove);
    }
    card.append(head);
    if (post.text) card.append(el("p", post.text, "post-text"));
    if (post.mediaUrl && post.mediaType === "image") {
        const media = el("img", undefined, "post-media"); media.src = post.mediaUrl; media.alt = "Page post image"; media.loading = "lazy"; card.append(media);
    } else if (post.mediaUrl && post.mediaType === "video") {
        const media = el("video", undefined, "post-media"); media.src = post.mediaUrl; media.controls = true; media.playsInline = true; media.preload = "metadata"; card.append(media);
    }
    const stats = el("div", undefined, "post-stats");
    stats.append(el("span", Number(post.likesCount || 0).toLocaleString() + " likes"));
    const commentsStat = el("span", undefined); commentsStat.append(document.createTextNode(" "), el("b", String(post.commentCount || 0)), document.createTextNode(" comments"));
    const sharesStat = el("span", Number(post.shareCount || 0).toLocaleString() + " shares");
    stats.append(commentsStat, sharesStat); card.append(stats);
    const actions = el("div", undefined, "post-actions");
    const like = el("button", (post.likedByMe ? "♥ Liked" : "♡ Like") + " · " + Number(post.likesCount || 0), post.likedByMe ? "post-action active" : "post-action");
    like.type = "button";
    like.addEventListener("click", async () => {
        if (!token()) { alert("Log in to react to this post."); return; }
        like.disabled = true;
        try {
            const result = await request("/api/page-social/posts/" + post.id + "/like", { method: "POST" });
            post.likedByMe = result.liked; post.likesCount = result.likesCount;
            like.textContent = (post.likedByMe ? "♥ Liked" : "♡ Like") + " · " + post.likesCount;
            like.classList.toggle("active", post.likedByMe);
            stats.firstChild.textContent = post.likesCount.toLocaleString() + " likes";
        } catch (error) { alert(error.message); }
        finally { like.disabled = false; }
    });
    const commentToggle = el("button", "Comment · " + Number(post.commentCount || 0), "post-action"); commentToggle.type = "button";
    const share = el("button", "↗ Share", "post-action"); share.type = "button";
    actions.append(like, commentToggle, share); card.append(actions);
    const comments = el("section", undefined, "comments-panel"); comments.hidden = true; card.append(comments);
    commentToggle.addEventListener("click", async () => {
        comments.hidden = !comments.hidden;
        if (comments.hidden) return;
        comments.replaceChildren();
        try { await loadComments(post, comments); renderCommentsArea(post, comments); }
        catch (error) { comments.append(el("p", error.message, "inline-error")); }
    });
    share.addEventListener("click", async () => {
        share.disabled = true;
        try {
            const result = await request("/api/page-social/posts/" + post.id + "/share", { method: "POST" });
            post.shareCount = result.shareCount; sharesStat.textContent = post.shareCount.toLocaleString() + " shares";
            const absolute = new URL(result.shareUrl, location.origin).href;
            if (navigator.share) await navigator.share({ title: page.name + " on 2Chat", text: post.text || "View this post on 2Chat", url: absolute });
            else if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(absolute); alert("Post link copied."); }
            else prompt("Copy this post link:", absolute);
        } catch (error) { if (error.name !== "AbortError") alert(error.message); }
        finally { share.disabled = false; }
    });
    return card;
}
function renderFeed() {
    const feed = document.getElementById("pageFeed");
    if (!feed) return;
    feed.replaceChildren();
    let shown = posts;
    if (activeTab === "photos") shown = posts.filter(post => post.mediaType === "image");
    if (activeTab === "videos") shown = posts.filter(post => post.mediaType === "video");
    if (activeTab === "about") { feed.append(buildAbout()); return; }
    if (!shown.length && !postsHasMore) {
        feed.append(el("div", activeTab === "photos" ? "No photos published yet." : activeTab === "videos" ? "No videos published yet." : "No posts yet. Follow this Page to keep up with new updates.", "empty-feed"));
        return;
    }
    shown.forEach(post => feed.append(renderPost(post)));
    if (postsHasMore) {
        const loadMore = el("button", postsLoading ? "Loading…" : "Load more posts", "primary-button");
        loadMore.type = "button";
        loadMore.classList.add("page-load-more");
        loadMore.disabled = postsLoading;
        loadMore.addEventListener("click", loadMorePosts);
        feed.append(loadMore);
    }
}
function buildAbout() {
    const box = el("section", undefined, "about-card");
    box.append(el("h2", "About " + page.name), el("p", page.description || "This Page has not added a description yet."));
    const details = [
        ["Category", page.category], ["Website", page.website], ["Email", page.contactEmail],
        ["Phone", page.phone], ["Location", [page.city, page.country, page.address].filter(Boolean).join(", ")]
    ];
    details.forEach(([label, value]) => { if (value) { const row = el("p"); row.append(el("strong", label + ": "), document.createTextNode(value)); box.append(row); } });
    const socials = el("div", undefined, "social");
    Object.entries(page.socialLinks || {}).forEach(([key, url]) => { if (!safeUrl(url)) return; const a = el("a", key[0].toUpperCase() + key.slice(1)); a.href = safeUrl(url); a.target = "_blank"; a.rel = "noopener noreferrer"; socials.append(a); });
    box.append(socials); return box;
}
function renderComposer() {
    if (!access.isOwner) return;
    const wrap = document.getElementById("pageComposer");
    const form = el("form", undefined, "composer");
    const top = el("div", undefined, "composer-top");
    const avatarWrap = el("span", undefined, "composer-page-avatar-wrap");
    const composerAvatar = el("img", undefined, "composer-page-avatar");
    composerAvatar.src = page.avatar || "/images/default.png";
    composerAvatar.alt = page.name + " avatar";
    avatarWrap.append(composerAvatar);
    if (page.verifiedBadgeActive === true) {
        const verified = el("span", "✓", "post-page-verified-mark");
        verified.title = "Verified 2Chat Page";
        verified.setAttribute("aria-label", "Verified 2Chat Page");
        avatarWrap.append(verified);
    }
    const heading = el("div", undefined, "composer-heading");
    heading.append(el("h2", "Create a post"), el("span", "Posting as " + page.name + " · Share news, photos or videos with your followers", "composer-subtitle"));
    top.append(avatarWrap, heading);
    const inputWrap = el("div", undefined, "composer-input-wrap");
    const textarea = el("textarea"); textarea.name = "text"; textarea.maxLength = 5000; textarea.rows = 4; textarea.placeholder = "";
    const typingCue = el("span", undefined, "composer-typing-cue");
    typingCue.innerHTML = '<span class="typing-caret" aria-hidden="true"></span><span>Start typing your Page update</span><span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span>';
    const syncTypingCue = () => { const active = Boolean(textarea.value || document.activeElement === textarea); inputWrap.classList.toggle("is-active", active); typingCue.hidden = active; };
    textarea.addEventListener("focus", syncTypingCue); textarea.addEventListener("blur", syncTypingCue); textarea.addEventListener("input", syncTypingCue);
    inputWrap.append(textarea, typingCue);
    const tools = el("div", undefined, "composer-tools");
    const file = el("input"); file.type = "file"; file.name = "file"; file.accept = "image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"; file.id = "pagePostMedia";
    const fileLabel = el("label", undefined, "composer-file-label"); fileLabel.htmlFor = file.id;
    fileLabel.innerHTML = '<i class="fa-regular fa-image" aria-hidden="true"></i><span>Add photo or video</span>';
    const fileName = el("span", "No media selected", "composer-file-name");
    file.addEventListener("change", () => { fileName.textContent = file.files[0] ? file.files[0].name : "No media selected"; });
    tools.append(fileLabel, fileName);
    const hint = el("small", "You can publish text, a photo or a video. Maximum upload size: 100 MB.");
    const submitRow = el("div", undefined, "composer-submit-row");
    const limit = el("span", "Up to 5,000 characters", "composer-limit");
    const submit = el("button", undefined, "primary-button"); submit.type = "submit";
    submit.innerHTML = '<i class="fa-solid fa-paper-plane" aria-hidden="true"></i> <span>Publish post</span>';
    submitRow.append(limit, submit);
    form.append(top, inputWrap, file, tools, hint, submitRow);
    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (!textarea.value.trim() && !file.files.length) { alert("Write something or attach a photo/video."); return; }
        const body = new FormData(); body.append("text", textarea.value.trim()); if (file.files[0]) body.append("file", file.files[0]);
        submit.disabled = true; submit.querySelector("span").textContent = "Publishing…";
        try {
            const result = await request("/api/page-social/" + page.id + "/posts", { method: "POST", body });
            textarea.value = "";
            syncTypingCue();
            file.value = "";
            fileName.textContent = "No media selected";

            // Keep every post already loaded in the feed. Refreshing page 1 here
            // used to replace the array and make older loaded posts disappear.
            if (result.post) {
                const newPostId = String(result.post.id);
                posts = posts.filter(item => String(item.id) !== newPostId);
                posts.unshift(result.post);
                activeTab = "posts";
                document.querySelectorAll("#pageTabs .page-tab").forEach(tab => {
                    tab.classList.toggle("selected", tab.textContent.trim() === "Posts");
                });
                renderFeed();
                requestAnimationFrame(() => {
                    document.getElementById("page-post-" + newPostId)?.scrollIntoView({
                        behavior: "smooth",
                        block: "start"
                    });
                });
            } else {
                // Backward-compatible fallback if the API response has no post.
                await loadPosts();
            }
        } catch (error) { alert(error.message); }
        finally { submit.disabled = false; submit.querySelector("span").textContent = "Publish post"; }
    });
    wrap.replaceChildren(form);
}
async function loadPosts() {
    postsPage = 1;
    postsHasMore = false;
    postsLoading = false;
    const data = await request("/api/page-social/" + page.id + "/posts?page=1&limit=30");
    posts = data.posts || [];
    const pagination = data.pagination || {};
    postsPage = Number(pagination.page) || 1;
    postsHasMore = postsPage < (Number(pagination.pages) || 1);
    renderFeed();
}
async function loadMorePosts() {
    if (postsLoading || !postsHasMore) return;
    postsLoading = true;
    renderFeed();
    try {
        const nextPage = postsPage + 1;
        const data = await request("/api/page-social/" + page.id + "/posts?page=" + nextPage + "&limit=30");
        const nextPosts = data.posts || [];
        const knownIds = new Set(posts.map(post => String(post.id)));
        nextPosts.forEach(post => {
            if (!knownIds.has(String(post.id))) posts.push(post);
        });
        const pagination = data.pagination || {};
        postsPage = Number(pagination.page) || nextPage;
        postsHasMore = postsPage < (Number(pagination.pages) || postsPage);
    } catch (error) {
        alert(error.message || "Could not load more Page posts.");
    } finally {
        postsLoading = false;
        renderFeed();
    }
}
function renderTabs() {
    const tabs = document.getElementById("pageTabs");
    [["posts","Posts"],["photos","Photos"],["videos","Videos"],["about","About"]].forEach(([value,label]) => {
        const button = el("button", label, activeTab === value ? "page-tab selected" : "page-tab"); button.type = "button";
        button.addEventListener("click", () => { activeTab = value; tabs.querySelectorAll("button").forEach(item => item.classList.remove("selected")); button.classList.add("selected"); renderFeed(); });
        tabs.append(button);
    });
}
async function renderPage() {
    const response = await request("/api/pages/username/" + encodeURIComponent(username));
    page = response.page;
    const accessData = token() ? await request("/api/page-social/" + page.id + "/access").catch(() => null) : null;
    if (accessData) access = accessData;
    const card = el("article", undefined, "page");
    const cover = el("img", undefined, "cover"); cover.alt = page.name + " cover"; if (page.cover) cover.src = page.cover; else cover.hidden = true;
    const body = el("section", undefined, "body");
    const identity = el("div", undefined, "page-identity");
    const avatar = el("img", undefined, "avatar"); avatar.alt = page.name + " avatar"; avatar.src = page.avatar || "/images/default.png";
    const title = el("div");
    const nameLine = el("div", undefined, "page-name-line");
    nameLine.append(el("h1", page.name, "name"));
    if (page.verifiedBadgeActive === true) {
        const verified = el("span", "✓", "page-verified-mark");
        verified.title = "Verified 2Chat Page";
        verified.setAttribute("aria-label", "Verified 2Chat Page");
        nameLine.append(verified);
    }
    title.append(nameLine, el("p", "@" + page.username + " · " + (page.category || "Page"), "muted"), el("p", Number(page.followersCount || 0).toLocaleString() + " followers", "muted"));
    if (page.managedByVerifiedAccount === true) {
        const association = el("p", "Managed by a verified 2Chat account", "page-owner-verified-note");
        title.append(association);
    }
    const follow = el("button", "Follow", "follow-button"); follow.type = "button"; follow.hidden = true;
    const notificationButton = el("button", "🔔 Notifications on", "page-notification-button"); notificationButton.type = "button"; notificationButton.hidden = true;
    identity.append(avatar, title, follow); body.append(identity);
    const description = el("p", page.description || "", "description"); body.append(description);
    const contact = el("div", undefined, "links");
    if (safeUrl(page.website)) { const a = el("a", "Website"); a.href = safeUrl(page.website); a.target = "_blank"; a.rel = "noopener noreferrer"; contact.append(a); }
    if (page.contactEmail) { const a = el("a", page.contactEmail); a.href = "mailto:" + page.contactEmail; contact.append(a); }
    if (page.phone) { const a = el("a", page.phone); a.href = "tel:" + page.phone; contact.append(a); }
    body.append(contact);
    const socials = el("div", undefined, "social");
    Object.entries(page.socialLinks || {}).forEach(([key,url]) => { if (!safeUrl(url)) return; const a = el("a", key[0].toUpperCase()+key.slice(1)); a.href = safeUrl(url); a.target="_blank"; a.rel="noopener noreferrer"; socials.append(a); });
    body.append(socials);

    const shareArea = el("div", undefined, "page-share-actions");
    const pageLink = location.origin + "/page/" + encodeURIComponent(page.username);
    const copyPageLink = el("button", "Copy Page link", "page-share-button");
    copyPageLink.type = "button";
    copyPageLink.addEventListener("click", async () => {
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(pageLink);
            } else {
                const field = el("textarea");
                field.value = pageLink;
                field.setAttribute("readonly", "");
                field.style.position = "fixed";
                field.style.opacity = "0";
                document.body.append(field);
                field.select();
                const copied = document.execCommand("copy");
                field.remove();
                if (!copied) throw new Error("Copy unavailable");
            }
            copyPageLink.textContent = "Link copied!";
            window.setTimeout(() => { copyPageLink.textContent = "Copy Page link"; }, 2200);
        } catch (_) { alert(pageLink); }
    });
    const sharePage = el("button", "Share Page", "page-share-button page-share-primary");
    sharePage.type = "button";
    sharePage.addEventListener("click", async () => {
        if (navigator.share) {
            try { await navigator.share({ title: page.name + " on 2Chat", text: "Visit " + page.name + " on 2Chat", url: pageLink }); }
            catch (error) { if (error.name !== "AbortError") alert("Could not share this Page."); }
        } else {
            try {
                if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(pageLink);
                else throw new Error("Clipboard unavailable");
                sharePage.textContent = "Link copied!";
                window.setTimeout(() => { sharePage.textContent = "Share Page"; }, 2200);
            } catch (_) { alert(pageLink); }
        }
    });
    shareArea.append(copyPageLink, sharePage, el("span", pageLink, "page-share-url"));
    body.append(shareArea);

    // Give signed-in visitors a clear way to report a Page that violates community rules.
    if (token() && !access.isOwner && !access.isBlocked) {
        const reportArea = el("section", undefined, "page-report-area");
        const reportToggle = el("button", "Report Page", "page-report-toggle");
        reportToggle.type = "button";
        reportToggle.addEventListener("click", () => {
            if (access.isOwner) return;
            reportForm.hidden = !reportForm.hidden;
            reportToggle.setAttribute("aria-expanded", String(!reportForm.hidden));
        });
        const reportForm = el("form", undefined, "page-report-form");
        reportForm.hidden = true;
        const reportTitle = el("strong", "Tell us what is wrong");
        const reportHint = el("p", "Reports are reviewed by the 2Chat moderation team. False or abusive reports may be restricted.");
        const reasonLabel = el("label", "Reason for report");
        const reason = el("select");
        reason.required = true;
        reason.append(new Option("Choose a reason", ""));
        [
            ["impersonation", "Impersonation"],
            ["scam_fraud", "Scam or fraud"],
            ["harassment", "Harassment or bullying"],
            ["hate_speech", "Hate speech"],
            ["spam", "Spam"],
            ["sexual_content", "Sexual content"],
            ["violence_threats", "Violence or threats"],
            ["child_safety", "Child safety concern"],
            ["copyright_trademark", "Copyright or trademark"],
            ["other", "Other"]
        ].forEach(([value, label]) => reason.add(new Option(label, value)));
        const detailLabel = el("label", "Additional details (required for impersonation, child safety and copyright reports)");
        const detail = el("textarea");
        detail.maxLength = 2000;
        detail.rows = 4;
        detail.placeholder = "Explain the issue clearly. Do not include passwords or private information.";
        const reportStatus = el("p", "", "page-report-status");
        reportStatus.setAttribute("role", "status");
        reportStatus.setAttribute("aria-live", "polite");
        const submit = el("button", "Submit report", "primary-button");
        submit.type = "submit";
        const cancel = el("button", "Cancel", "page-report-cancel");
        cancel.type = "button";
        cancel.addEventListener("click", () => {
            reportForm.hidden = true;
            reportToggle.setAttribute("aria-expanded", "false");
            reportStatus.textContent = "";
        });
        reasonLabel.append(reason);
        detailLabel.append(detail);
        reportForm.append(reportTitle, reportHint, reasonLabel, detailLabel, reportStatus, submit, cancel);
        reportForm.addEventListener("submit", async event => {
            event.preventDefault();
            if (!reason.value) { reportStatus.textContent = "Choose a reason first."; return; }
            if (["impersonation", "child_safety", "copyright_trademark"].includes(reason.value) && detail.value.trim().length < 10) {
                reportStatus.textContent = "Please provide at least 10 characters of detail for this report.";
                detail.focus();
                return;
            }
            submit.disabled = true;
            reportStatus.textContent = "Submitting report…";
            try {
                await request("/api/pages/" + encodeURIComponent(page.id) + "/report", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ reason: reason.value, description: detail.value.trim() })
                });
                reportStatus.textContent = "Thank you. Your report has been submitted for review.";
                submit.hidden = true;
                cancel.textContent = "Close";
            } catch (error) {
                reportStatus.textContent = error.message;
            } finally {
                submit.disabled = false;
            }
        });
        reportArea.append(reportToggle, reportForm);
        body.append(reportArea);
    }

    if (page.actionButton && page.actionButton !== "none") {
        let href = "", label = "";
        if (page.actionButton === "visit_website" && safeUrl(page.website)) { href = safeUrl(page.website); label = "Visit website"; }
        if (page.actionButton === "email" && page.contactEmail) { href = "mailto:" + page.contactEmail; label = "Email"; }
        if (page.actionButton === "call" && page.phone) { href = "tel:" + page.phone; label = "Call"; }
        if (href) { const a = el("a", label, "action"); a.href = href; body.append(a); }
    }
    card.append(cover, body); root.replaceChildren(card);
    const followersNode = title.querySelectorAll(".muted")[1];
    if (access.isBlocked) { follow.textContent = "Unavailable"; follow.disabled = true; follow.hidden = false; }
    else if (!access.isOwner) {
        follow.hidden = false; follow.textContent = access.isFollowing ? "Following" : "Follow";
        if (access.isFollowing) { notificationButton.hidden = false; notificationButton.textContent = access.pageNotificationsEnabled === false ? "🔕 Notifications off" : "🔔 Notifications on"; notificationButton.classList.toggle("notifications-off", access.pageNotificationsEnabled === false); body.insertBefore(notificationButton, description); }
        follow.classList.toggle("following", access.isFollowing);
        notificationButton.addEventListener("click", async () => {
            if (!access.isFollowing) return;
            notificationButton.disabled = true;
            const nextEnabled = access.pageNotificationsEnabled === false;
            try {
                const result = await request("/api/page-social/" + encodeURIComponent(page.id) + "/notification-preference", {
                    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: nextEnabled })
                });
                access.pageNotificationsEnabled = result.enabled;
                notificationButton.textContent = result.enabled ? "🔔 Notifications on" : "🔕 Notifications off";
                notificationButton.classList.toggle("notifications-off", !result.enabled);
            } catch (error) { alert(error.message); }
            finally { notificationButton.disabled = false; }
        });
        follow.addEventListener("click", async () => {
            if (!token()) { alert("Log in to follow this Page."); return; }
            follow.disabled = true;
            try {
                const method = access.isFollowing ? "DELETE" : "POST";
                await request("/api/pages/" + page.id + "/follow", { method });
                access.isFollowing = !access.isFollowing;
                follow.textContent = access.isFollowing ? "Following" : "Follow";
                follow.classList.toggle("following", access.isFollowing);
                page.followersCount = Math.max(0, Number(page.followersCount || 0) + (access.isFollowing ? 1 : -1));
                followersNode.textContent = page.followersCount.toLocaleString() + " followers";
            } catch (error) { alert(error.message); }
            finally { follow.disabled = false; }
        });
    }
    renderComposer(); renderTabs(); await loadPosts();
    const targetPost = new URLSearchParams(location.search).get("post");
    if (targetPost) { const target = posts.find(item => item.id === targetPost); if (target) { activeTab = "posts"; renderFeed(); setTimeout(() => document.getElementById("page-post-" + targetPost)?.scrollIntoView({ behavior: "smooth" }), 100); } }
}
if (!username) { root.textContent = "Page username is missing."; }
else {
    root.textContent = "Loading Page…";
    try { await renderPage(); }
    catch (error) { root.replaceChildren(el("p", error.message, "error")); }
}
})();

// Hide the mobile bottom navigation while scrolling down; reveal it on upward scroll.
(function initAutoHideBottomNav() {
    const nav = document.querySelector(".bottom-nav");
    if (!nav) return;
    let lastY = window.scrollY || 0;
    let ticking = false;
    const threshold = 8;
    const update = () => {
        const currentY = Math.max(0, window.scrollY || 0);
        const delta = currentY - lastY;
        if (currentY <= 24) nav.classList.remove("is-hidden");
        else if (delta > threshold) nav.classList.add("is-hidden");
        else if (delta < -threshold) nav.classList.remove("is-hidden");
        lastY = currentY;
        ticking = false;
    };
    window.addEventListener("scroll", () => {
        if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    }, { passive: true });
    window.addEventListener("resize", () => {
        nav.classList.remove("is-hidden");
        lastY = window.scrollY || 0;
    }, { passive: true });
})();
