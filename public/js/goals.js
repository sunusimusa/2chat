(() => {
  "use strict";

  const API = "/api/goals";
  const CATEGORY = {
    learn_skill: { label: "Learn a skill", icon: "✧" },
    grow_business: { label: "Grow a business", icon: "↗" },
    learn_english: { label: "Learn English", icon: "文" },
    become_creator: { label: "Become a creator", icon: "◉" },
    fitness: { label: "Health & fitness", icon: "⌁" },
    career: { label: "Career growth", icon: "▤" },
    personal_growth: { label: "Personal growth", icon: "✦" },
    other: { label: "Something else", icon: "＋" }
  };

  const $ = id => document.getElementById(id);
  const state = { goals: [], filter: "all", activeGoalId: null, busy: false, discoveries: {}, savedResources: {}, openDiscovery: null, externalSearches: {}, externalBusy: {}, externalQueries: {} };

  function authHeaders(extra = {}) {
    const token = localStorage.getItem("token");
    if (!token) {
      location.href = "/login.html";
      throw new Error("Please log in to view your goals.");
    }
    return { ...extra, Authorization: "Bearer " + token };
  }

  async function api(path = "", options = {}) {
    const response = await fetch(API + path, {
      ...options,
      headers: authHeaders({
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {})
      })
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 || response.status === 403) {
      if (response.status === 401) location.href = "/login.html";
    }
    if (!response.ok || data.success === false) {
      throw new Error(data.message || "Something went wrong. Please try again.");
    }
    return data;
  }

  function toast(message) {
    const node = $("goalsToast");
    node.textContent = message;
    node.classList.add("visible");
    window.clearTimeout(toast.timer);
    toast.timer = window.setTimeout(() => node.classList.remove("visible"), 2600);
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function cleanExternalSnippet(value, maxLength = 420) {
    return String(value ?? "")
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
      .replace(/(^|\s)#{1,6}\s*/g, "$1")
      .replace(/\*\*(.*?)\*\*/g, "$1").replace(/__(.*?)__/g, "$1")
      .replace(/\s*\[\.\.\.\]\s*/g, " … ").replace(/\s+/g, " ").trim().slice(0, maxLength).trim();
  }

  function externalResultUrl(value) {
    try { const url = new URL(String(value || "")); return url.protocol === "https:" ? url.href : ""; }
    catch { return ""; }
  }

  function externalResultDomain(value, safeUrl) {
    const supplied = cleanExternalSnippet(value, 100);
    if (supplied) return supplied;
    try { return new URL(safeUrl).hostname.replace(/^www\./, ""); } catch { return "External source"; }
  }
  function statusLabel(status) {
    return ({ active: "In progress", paused: "Paused", completed: "Completed", archived: "Archived" })[status] || status;
  }

  async function loadSavedResources(goalId) {
    const data = await api("/" + encodeURIComponent(goalId) + "/resources");
    state.savedResources[String(goalId)] = data.resources || [];
    return state.savedResources[String(goalId)];
  }

  function renderExternalSearch(goalId) {
    const language = state.discoveries[goalId]?.language || "en";
    const external = state.externalSearches[goalId];
    const externalResults = external && Array.isArray(external.results) ? external.results : [];
    const externalBusy = Boolean(state.externalBusy[goalId]);
    const queryValue = state.externalQueries[goalId] || "";
    const externalHtml = external ? '<section class="goal-external-results"><div class="goal-external-results-heading"><h4>' + (language === "ha" ? "Sakamakon binciken Internet" : "Web search results") + '</h4><span>' + externalResults.length + " " + (language === "ha" ? "sakamako" : "sources") + '</span></div><p class="goal-external-disclaimer">' + (language === "ha" ? "Waɗannan bayanai daga shafukan waje ne. Ka buɗe tushen ka tabbatar da muhimman bayanai kafin yanke shawara." : "These are excerpts from external websites, not verified facts. Open the original source and check important details before acting.") + '</p>' + (externalResults.length ? externalResults.map((result, index) => {
      const url = externalResultUrl(result.url);
      if (!url) return "";
      const title = cleanExternalSnippet(result.title, 150) || externalResultDomain("", url);
      const domain = externalResultDomain(result.domain, url);
      const rawSnippet = String(result.snippet || "");
      const snippet = cleanExternalSnippet(rawSnippet);
      return `<article class="goal-external-result"><div class="goal-external-result-top"><span class="goal-external-result-number">${index + 1}</span><span class="goal-external-domain">${escapeHtml(domain)}</span></div><a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(title)}</a>${snippet ? `<p>${escapeHtml(snippet)}${rawSnippet.length > 420 ? "…" : ""}</p>` : ""}<div class="goal-external-actions"><a class="goal-external-open" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${language === "ha" ? "Buɗe asalin shafi" : "Open original source"} ↗</a><button type="button" class="goal-save-resource" data-action="save-external-resource" data-goal="${escapeHtml(goalId)}" data-url="${escapeHtml(url)}" data-title="${escapeHtml(title)}" data-domain="${escapeHtml(domain)}" data-snippet="${escapeHtml(snippet)}">${language === "ha" ? "Ajiye a burina" : "Save to this goal"}</button></div></article>`;
    }).join("") : '<p class="goal-discovery-empty">' + (language === "ha" ? "Ba a samu ingantaccen sakamako ba." : "No valid web results were returned.") + '</p>') + '</section>' : "";
    const externalForm = '<section class="goal-external-search"><h4>' + (language === "ha" ? "Bincika a Internet" : "Search the Internet") + '</h4><p>' + (language === "ha" ? "Rubuta tambayar binciken da kanka. Ba za mu aika bayanan burinka kai tsaye ba." : "Write your own search query. Your goal details are not sent automatically.") + '</p><form data-action="external-search-form" data-goal="' + escapeHtml(goalId) + '"><input name="query" type="search" value="' + escapeHtml(queryValue) + '" minlength="3" maxlength="400" placeholder="' + (language === "ha" ? "Me kake son bincikawa?" : "What do you want to search for?") + '" required><label><input name="consent" type="checkbox" required> ' + (language === "ha" ? "Na yarda a aika wannan tambayar zuwa Tavily domin binciken yanar gizo." : "I agree to send this query to Tavily for web search.") + '</label><button class="subtle-button" type="submit" ' + (externalBusy ? "disabled" : "") + '>' + (externalBusy ? (language === "ha" ? "Ana bincike..." : "Searching...") : (language === "ha" ? "Bincika a yanar gizo" : "Search web")) + '</button></form><small>' + (language === "ha" ? "Izini na wannan bincike ne kawai. Kada ka saka bayanan sirri." : "Consent applies to this search only. Do not include sensitive personal information.") + '</small></section>';
    return externalForm + externalHtml;
  }

  function renderSavedShelf(goalId) {
    const saved = state.savedResources[goalId] || [];
    if (!saved.length) return "";
    const language = state.discoveries[goalId]?.language || "en";
    return `<section class="goal-saved-shelf"><h4>${language === "ha" ? "Abubuwan da ka ajiye don wannan buri" : "Saved for this goal"} (${saved.length})</h4>${saved.map(item => `<article class="goal-saved-item"><strong>${escapeHtml(item.type === "external" ? (item.domain || "Web source") : item.username)}</strong>${item.type === "external" ? `<p><a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title || item.url)}</a></p><p>${escapeHtml(item.text || "")}</p>` : `<p>${escapeHtml(item.text || "")}</p>`}${item.video ? `<video class="goal-result-video" controls playsinline preload="metadata" src="${escapeHtml(item.video)}"></video>` : item.image ? `<img class="goal-result-image" loading="lazy" src="${escapeHtml(item.image)}" alt="Saved post">` : ""}<button class="goal-remove-resource" type="button" data-action="remove-resource" data-goal="${escapeHtml(goalId)}" data-resource="${escapeHtml(item.id)}">${language === "ha" ? "Cire" : "Remove"}</button></article>`).join("")}</section>`;
  }

  function renderDiscovery(goalId) {
    const data = state.discoveries[goalId];
    if (!data) return "";
    const results = Array.isArray(data.results) ? data.results : [];
    const items = results.map(item => {
      const media = item.video ? `<video class="goal-result-video" controls playsinline preload="metadata" src="${escapeHtml(item.video)}"></video>` : item.image ? `<img class="goal-result-image" loading="lazy" src="${escapeHtml(item.image)}" alt="Post image">` : "";
      const tags = Array.isArray(item.hashtags) && item.hashtags.length ? `<small>${escapeHtml(item.hashtags.slice(0, 5).map(tag => "#" + tag).join(" "))}</small>` : "";
      return `<article class="goal-result-item"><div class="goal-result-byline"><strong>${escapeHtml(item.username)}</strong><span>${item.type === "short" ? "Short" : "Post"}</span></div><small class="goal-result-relevance">${data.language === "ha" ? "Ya dace da burinka" : "Relevant to your goal"}</small>${item.text ? `<p>${escapeHtml(item.text)}</p>` : ""}${media}${tags}<button class="goal-save-resource" type="button" data-action="save-resource" data-goal="${escapeHtml(goalId)}" data-type="${escapeHtml(item.type)}" data-content="${escapeHtml(item.id)}">${data.language === "ha" ? "Ajiye a burina" : "Save to this goal"}</button></article>`;
    }).join("");
    const creators = Array.isArray(data.creators) ? data.creators : [];
    const creatorHtml = creators.length ? `<section class="goal-creators"><h4>${data.language === "ha" ? "Mutanen da za su taimaka maka" : "People who may help"}</h4><p>${data.language === "ha" ? "Waɗannan users sun wallafa abubuwan da suka dace da burinka." : "These users created content relevant to your goal."}</p>${creators.map(user => `<article class="goal-creator-card"><a class="goal-creator-profile" href="/profile.html?username=${encodeURIComponent(user.username)}">${user.avatar ? `<img src="${escapeHtml(user.avatar)}" alt="">` : `<span class="goal-creator-avatar">${escapeHtml(String(user.username || "?").slice(0,1).toUpperCase())}</span>`}<span class="goal-creator-info"><strong>${escapeHtml(user.username)}</strong>${user.isCreator ? `<small>${escapeHtml(user.creatorBadge || "Creator")}</small>` : ""}<small>${escapeHtml(user.bio || "")}</small></span></a><button class="goal-follow-creator" type="button" data-action="follow-creator" data-goal="${escapeHtml(goalId)}" data-username="${escapeHtml(user.username)}">${user.isFollowing ? (data.language === "ha" ? "Kana bi" : "Following") : (data.language === "ha" ? "Bi" : "Follow")}</button></article>`).join("")}</section>` : "";
    const groups = Array.isArray(data.groups) ? data.groups : [];
    const groupHtml = groups.length ? `<section class="goal-related-groups"><h4>${data.language === "ha" ? "Groups masu alaƙa da burinka" : "Groups related to your goal"}</h4><p>${data.language === "ha" ? "Waɗannan public groups ne masu tattauna batutuwan da suka dace." : "These public groups discuss topics related to your goal."}</p>${groups.map(group => `<article class="goal-related-group"><a href="/group.html?id=${encodeURIComponent(group.id)}" class="goal-group-link">${group.avatar ? `<img src="${escapeHtml(group.avatar)}" alt="">` : `<span class="goal-group-avatar">#</span>`}<span><strong>${escapeHtml(group.name)}</strong><small>${escapeHtml(group.description || "")}</small><small>${Number(group.memberCount) || 0} ${data.language === "ha" ? "members" : "members"}</small></span></a><button type="button" class="goal-join-group" data-action="join-goal-group" data-goal="${escapeHtml(goalId)}" data-group="${escapeHtml(group.id)}">${group.isMember ? (data.language === "ha" ? "Buɗe" : "Open") : (data.language === "ha" ? "Shiga" : "Join")}</button></article>`).join("")}</section>` : "";
    const actions = data.actionGuide && Array.isArray(data.actionGuide.actions) ? data.actionGuide.actions : [];
    const actionHtml = actions.length ? `<section class="goal-action-guide"><h4>${data.language === "ha" ? "Mataki na gaba da za ka ɗauka" : "Suggested next actions"}</h4><ol>${actions.map(action => `<li>${escapeHtml(action)}</li>`).join("")}</ol></section>` : "";
    return `<div class="goal-discovery-panel"><section class="goal-discovery-summary"><p class="goal-discovery-message">${escapeHtml(data.message || "")}</p></section>${creatorHtml}${groupHtml}${actionHtml}<section class="goal-discovery-content"><h4>${data.language === "ha" ? "Abubuwan da za su taimaka" : "Helpful content"}</h4>${items || `<p class="goal-discovery-empty">${data.language === "ha" ? "Ba mu sami post ko Short da ya dace ba tukuna. Gwada ƙara ƙarin bayani ko milestones." : "No matching Posts or Shorts found yet. Add more detail or milestones and try again."}</p>`}</section></div>`;
  }

  function renderGoal(goal) {
    const category = CATEGORY[goal.category] || CATEGORY.other;
    const milestones = Array.isArray(goal.milestones) ? goal.milestones : [];
    const progress = Number(goal.progress) || 0;
    const statusClass = goal.status === "completed" ? "completed" : goal.status === "paused" ? "paused" : "";
    const milestoneHtml = milestones.length ? `
      <div class="milestone-list">
        ${milestones.map(item => {
          const done = Boolean(item.completedAt);
          return `<div class="milestone-row ${done ? 'done' : ''}">
            <button class="milestone-toggle ${done ? 'done' : ''}" type="button" data-action="toggle-milestone" data-goal="${goal._id}" data-milestone="${item._id}" aria-label="${done ? 'Mark incomplete' : 'Mark complete'}">${done ? '✓' : ''}</button>
            <div><span class="milestone-title">${escapeHtml(item.title)}</span>${item.description ? `<span class="milestone-description">${escapeHtml(item.description)}</span>` : ""}</div>
          </div>`;
        }).join("")}
      </div>` : "";

    const canEdit = ["active", "paused"].includes(goal.status);
    const isDiscoveryOpen = state.openDiscovery === String(goal._id);
    return `
      <article class="goal-card">
        <div class="goal-card-top">
          <div class="goal-icon" aria-hidden="true">${category.icon}</div>
          <div class="goal-main">
            <span class="goal-category">${category.label}</span>
            <h3 class="goal-title">${escapeHtml(goal.title)}</h3>
            ${goal.description ? `<p class="goal-description">${escapeHtml(goal.description)}</p>` : ""}
          </div>
          <span class="goal-status ${statusClass}">${statusLabel(goal.status)}</span>
        </div>
        <div class="goal-progress-head"><span>${goal.completedMilestones || 0} of ${goal.totalMilestones || 0} steps completed</span><strong>${progress}%</strong></div>
        <div class="progress-track" role="progressbar" aria-valuenow="${progress}" aria-valuemin="0" aria-valuemax="100" aria-label="Goal progress"><div class="progress-fill" style="width:${progress}%"></div></div>
        ${milestoneHtml}
        <div class="goal-card-actions">
          ${canEdit ? `<button class="subtle-button" type="button" data-action="add-milestone" data-goal="${goal._id}">＋ Add step</button>` : ""}
          ${goal.status === "active" ? `<button class="subtle-button" type="button" data-action="pause" data-goal="${goal._id}">Pause</button>` : ""}
          ${goal.status === "paused" ? `<button class="subtle-button" type="button" data-action="resume" data-goal="${goal._id}">Resume</button>` : ""}
          ${goal.status !== "completed" && goal.status !== "archived" ? `<button class="subtle-button" type="button" data-action="complete" data-goal="${goal._id}">Mark complete</button>` : ""}
          <button class="subtle-button discovery-button" type="button" data-action="discover" data-goal="${goal._id}">Find help / Nemo taimako</button>
          <button class="subtle-button" type="button" data-action="intent-draft" data-goal="${goal._id}">Find people for this goal</button>
          <button class="subtle-button danger" type="button" data-action="delete" data-goal="${goal._id}">Delete</button>
        </div>
        ${renderExternalSearch(String(goal._id))}
        ${renderSavedShelf(String(goal._id))}
        ${isDiscoveryOpen ? renderDiscovery(String(goal._id)) : ""}
      </article>`;
  }

  function render() {
    const list = $("goalsList");
    const goals = state.goals.filter(goal => state.filter === "all" || goal.status === state.filter);
    if (!goals.length) {
      list.innerHTML = `<div class="empty-card"><div class="empty-icon">✧</div><h3>${state.filter === "all" ? "Your journey starts here" : "Nothing in this filter yet"}</h3><p>${state.filter === "all" ? "Choose one thing you want to achieve. You can add small steps as you go." : "Try another filter or create a new goal."}</p>${state.filter === "all" ? '<button class="primary-button" type="button" data-action="create">Create your first goal</button>' : ""}</div>`;
      return;
    }
    list.innerHTML = goals.map(renderGoal).join("");
  }

  async function loadGoals() {
    try {
      const data = await api();
      state.goals = data.goals || [];
      await Promise.all(state.goals.map(goal => loadSavedResources(String(goal._id)).catch(() => [])));
      render();
    } catch (error) {
      $("goalsList").innerHTML = `<div class="empty-card"><h3>We couldn't load your goals</h3><p>${escapeHtml(error.message)}</p><button class="primary-button" type="button" data-action="reload">Try again</button></div>`;
    }
  }

  async function runAction(button, action) {
    if (state.busy) return;
    state.busy = true;
    if (button) button.disabled = true;
    try {
      await action();
      await loadGoals();
    } catch (error) {
      toast(error.message);
    } finally {
      state.busy = false;
      if (button) button.disabled = false;
    }
  }

  function openGoalDialog() {
    $("goalForm").reset();
    $("goalFormError").textContent = "";
    $("goalDialog").showModal();
  }

  function openMilestoneDialog(goalId) {
    state.activeGoalId = goalId;
    $("milestoneForm").reset();
    $("milestoneFormError").textContent = "";
    $("milestoneDialog").showModal();
  }

  $("openCreateGoal").addEventListener("click", openGoalDialog);
  $("closeGoalDialog").addEventListener("click", () => $("goalDialog").close());
  $("closeMilestoneDialog").addEventListener("click", () => $("milestoneDialog").close());
  $("goalDialog").addEventListener("click", event => { if (event.target === $("goalDialog")) $("goalDialog").close(); });
  $("milestoneDialog").addEventListener("click", event => { if (event.target === $("milestoneDialog")) $("milestoneDialog").close(); });

  document.querySelectorAll(".filter-chip").forEach(button => {
    button.addEventListener("click", () => {
      state.filter = button.dataset.filter;
      document.querySelectorAll(".filter-chip").forEach(item => item.classList.toggle("active", item === button));
      render();
    });
  });

  // Offer bilingual category hints while users type a goal in Hausa or English.
  function suggestCategoryFromText() {
    const text = normalizeForIntent($("goalTitle").value + " " + $("goalDescription").value);
    const groups = [
      ["grow_business", ["kasuwanci", "sana", "tallace", "business", "shop", "store", "fara kasuwanci", "shago", "sayar", "kasuwa", "jari", "sayarda"]],
      ["learn_english", ["turanci", "english", "ingilishi"]],
      ["fitness", ["motsa jiki", "lafiya", "rage kiba", "rage nauyi", "fitness", "workout"]],
      ["become_creator", ["bidiyo", "creator", "youtube", "tiktok", "content", "kirkira", "yin bidiyo"]],
      ["career", ["samu aiki", "neman aiki", "aiki", "career", "job", "cv"]],
      ["personal_growth", ["karfin gwiwa", "inganta kaina", "personal growth", "confidence"]],
      ["learn_skill", ["koyon", "koyi", "coding", "programming", "website", "skill", "learn"]]
    ];
    const match = groups.find(([key, words]) => words.some(word => text.includes(normalizeForIntent(word))));
    if (match) { const radio = document.querySelector(`input[name="category"][value="${match[0]}"]`); if (radio) radio.checked = true; }
  }
  function normalizeForIntent(value) {
    return String(value || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  }
  $("goalTitle").addEventListener("input", suggestCategoryFromText);
  $("goalDescription").addEventListener("input", suggestCategoryFromText);

  $("goalForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      category: form.get("category"),
      title: String(form.get("title") || "").trim(),
      description: String(form.get("description") || "").trim(),
      targetDate: form.get("targetDate") || null,
      visibility: "private"
    };
    const button = $("saveGoalButton");
    button.disabled = true;
    $("goalFormError").textContent = "";
    try {
      await api("", { method: "POST", body: JSON.stringify(payload) });
      $("goalDialog").close();
      state.filter = "all";
      document.querySelectorAll(".filter-chip").forEach(item => item.classList.toggle("active", item.dataset.filter === "all"));
      toast("Your goal has been created.");
      await loadGoals();
    } catch (error) {
      $("goalFormError").textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  $("milestoneForm").addEventListener("submit", async event => {
    event.preventDefault();
    const title = $("milestoneTitle").value.trim();
    const description = $("milestoneDescription").value.trim();
    const button = event.submitter;
    button.disabled = true;
    $("milestoneFormError").textContent = "";
    try {
      await api("/" + encodeURIComponent(state.activeGoalId) + "/milestones", {
        method: "POST", body: JSON.stringify({ title, description })
      });
      $("milestoneDialog").close();
      toast("Step added.");
      await loadGoals();
    } catch (error) {
      $("milestoneFormError").textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  $("goalsList").addEventListener("submit", async event => {
    const form = event.target.closest('form[data-action="external-search-form"]');
    if (!form) return;
    event.preventDefault();
    const goalId = form.dataset.goal;
    const query = String(new FormData(form).get("query") || "").trim();
    state.externalQueries[goalId] = query;
    const consent = new FormData(form).get("consent") === "on";
    if (!consent) { toast("Please confirm consent before searching."); return; }
    if (query.length < 3 || query.length > 400) { toast("Enter a search query between 3 and 400 characters."); return; }
    state.externalBusy[goalId] = true;
    render();
    try {
      const data = await api("/" + encodeURIComponent(goalId) + "/external-search", {
        method: "POST",
        body: JSON.stringify({ query, consent: true })
      });
      state.externalSearches[goalId] = data;
      toast("Web search completed.");
    } catch (error) {
      toast(error.message);
    } finally {
      state.externalBusy[goalId] = false;
      render();
    }
  });

  $("goalsList").addEventListener("click", async event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    const goalId = button.dataset.goal;

    if (action === "create") return openGoalDialog();
    if (action === "intent-draft") { location.href = "/intent-network.html?goalId=" + encodeURIComponent(goalId); return; }
    if (action === "reload") return loadGoals();
    if (action === "add-milestone") return openMilestoneDialog(goalId);
    if (action === "join-goal-group") {
      const key = String(goalId);
      const group = (state.discoveries[key]?.groups || []).find(item => item.id === button.dataset.group);
      if (group && group.isMember) {
        location.href = "/group.html?id=" + encodeURIComponent(group.id);
        return;
      }
      button.disabled = true;
      try {
        const response = await fetch("/api/groups/join", {
          method: "PUT",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ groupId: button.dataset.group })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.success === false) throw new Error(data.message || "Unable to join this group.");
        if (group) group.isMember = true;
        render();
        toast(state.discoveries[key]?.language === "ha" ? "Ka shiga group ɗin. Danna Buɗe domin ka shiga." : "Joined the group. Tap Open to enter.");
      } catch (error) { toast(error.message); }
      finally { button.disabled = false; }
      return;
    }
    if (action === "follow-creator") {
      button.disabled = true;
      try {
        const response = await fetch("/api/users/follow", {
          method: "PUT",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ targetUsername: button.dataset.username })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.success === false) throw new Error(data.message || "Unable to update follow status.");
        const key = String(goalId);
        const creator = (state.discoveries[key]?.creators || []).find(item => item.username === button.dataset.username);
        if (creator) creator.isFollowing = data.action === "follow";
        render();
        toast(data.action === "follow"
          ? (state.discoveries[key]?.language === "ha" ? "Ka fara bin wannan user." : "You are now following this user.")
          : (state.discoveries[key]?.language === "ha" ? "Ka daina bin wannan user." : "You unfollowed this user."));
      } catch (error) { toast(error.message); }
      finally { button.disabled = false; }
      return;
    }
    if (action === "save-external-resource") {
      button.disabled = true;
      try {
        await api("/" + encodeURIComponent(goalId) + "/resources", { method: "POST", body: JSON.stringify({ contentType: "external", url: button.dataset.url, title: button.dataset.title, domain: button.dataset.domain, snippet: button.dataset.snippet }) });
        await loadSavedResources(goalId);
        render();
        toast(state.discoveries[String(goalId)]?.language === "ha" ? "An ajiye wannan shafin a burinka." : "Source saved to your goal.");
      } catch (error) { toast(error.message); }
      finally { button.disabled = false; }
      return;
    }
    if (action === "save-resource") {
      button.disabled = true;
      try {
        await api("/" + encodeURIComponent(goalId) + "/resources", {
          method: "POST",
          body: JSON.stringify({ contentType: button.dataset.type, contentId: button.dataset.content })
        });
        await loadSavedResources(goalId);
        render();
        toast(state.discoveries[String(goalId)]?.language === "ha" ? "An ajiye wannan abu a burinka." : "Saved to your goal.");
      } catch (error) { toast(error.message); }
      finally { button.disabled = false; }
      return;
    }
    if (action === "remove-resource") {
      button.disabled = true;
      try {
        await api("/" + encodeURIComponent(goalId) + "/resources/" + encodeURIComponent(button.dataset.resource), { method: "DELETE" });
        await loadSavedResources(goalId);
        render();
        toast(state.discoveries[String(goalId)]?.language === "ha" ? "An cire daga burinka." : "Removed from your goal.");
      } catch (error) { toast(error.message); }
      finally { button.disabled = false; }
      return;
    }
    if (action === "discover") {
      const key = String(goalId);
      if (state.openDiscovery === key) { state.openDiscovery = null; render(); return; }
      state.openDiscovery = key;
      if (state.discoveries[key]) { render(); return; }
      button.disabled = true;
      try {
        const [data] = await Promise.all([api("/" + encodeURIComponent(goalId) + "/discover"), loadSavedResources(key)]);
        state.discoveries[key] = data;
        render();
        toast(data.message || "Relevant content found.");
      } catch (error) { toast(error.message); state.openDiscovery = null; }
      finally { button.disabled = false; }
      return;
    }

    if (action === "delete" && !window.confirm("Delete this goal and all its steps? This cannot be undone.")) return;
    if (action === "complete" && !window.confirm("Mark this goal as completed?")) return;

    await runAction(button, async () => {
      if (action === "toggle-milestone") {
        await api("/" + encodeURIComponent(goalId) + "/milestones/" + encodeURIComponent(button.dataset.milestone) + "/toggle", { method: "PATCH" });
        return;
      }
      if (action === "delete") {
        await api("/" + encodeURIComponent(goalId), { method: "DELETE" });
        toast("Goal deleted.");
        return;
      }
      const status = { pause: "paused", resume: "active", complete: "completed" }[action];
      if (status) {
        await api("/" + encodeURIComponent(goalId), { method: "PATCH", body: JSON.stringify({ status }) });
        toast(status === "completed" ? "Goal completed. Well done!" : status === "paused" ? "Goal paused." : "Goal resumed.");
      }
    });
  });

  loadGoals();
})();
