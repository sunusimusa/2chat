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
  const state = { goals: [], filter: "all", activeGoalId: null, busy: false, discoveries: {}, openDiscovery: null };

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

  function statusLabel(status) {
    return ({ active: "In progress", paused: "Paused", completed: "Completed", archived: "Archived" })[status] || status;
  }

  function renderDiscovery(goalId) {\n    const data = state.discoveries[goalId];\n    if (!data) return "";\n    const results = Array.isArray(data.results) ? data.results : [];\n    const items = results.map(item => {\n      const media = item.video ? `<video class="goal-result-video" controls playsinline preload="metadata" src="${escapeHtml(item.video)}"></video>` : item.image ? `<img class="goal-result-image" loading="lazy" src="${escapeHtml(item.image)}" alt="Post image">` : "";\n      const tags = Array.isArray(item.hashtags) && item.hashtags.length ? `<small>${escapeHtml(item.hashtags.slice(0, 5).map(tag => "#" + tag).join(" "))}</small>` : "";\n      return `<article class="goal-result-item"><div class="goal-result-byline"><strong>${escapeHtml(item.username)}</strong><span>${item.type === "short" ? "Short" : "Post"}</span></div>${item.text ? `<p>${escapeHtml(item.text)}</p>` : ""}${media}${tags}</article>`;\n    }).join("");\n    return `<section class="goal-discovery-panel"><p class="goal-discovery-message">${escapeHtml(data.message || "")}</p>${items || `<p class="goal-discovery-empty">${data.language === "ha" ? "Ba mu sami post ko Short da ya dace ba tukuna. Gwada ƙara ƙarin bayani ko milestones." : "No matching Posts or Shorts found yet. Add more detail or milestones and try again."}</p>`}</section>`;\n  }\n\n  function renderGoal(goal) {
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

    const canEdit = ["active", "paused"].includes(goal.status);\n    const isDiscoveryOpen = state.openDiscovery === String(goal._id);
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
          <button class="subtle-button danger" type="button" data-action="delete" data-goal="${goal._id}">Delete</button>
        </div>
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
    $("goalTitle").focus();
  }

  function openMilestoneDialog(goalId) {
    state.activeGoalId = goalId;
    $("milestoneForm").reset();
    $("milestoneFormError").textContent = "";
    $("milestoneDialog").showModal();
    $("milestoneTitle").focus();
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

  // Offer bilingual category hints while users type a goal in Hausa or English.\n  function suggestCategoryFromText() {\n    const text = normalizeForIntent($("goalTitle").value + " " + $("goalDescription").value);\n    const groups = [\n      ["grow_business", ["kasuwanci", "sana", "tallace", "business", "shop", "store", "fara kasuwanci"]],\n      ["learn_english", ["turanci", "english", "ingilishi"]],\n      ["fitness", ["motsa jiki", "lafiya", "rage kiba", "fitness", "workout"]],\n      ["become_creator", ["bidiyo", "creator", "youtube", "tiktok", "content", "kirkira"]],\n      ["career", ["samu aiki", "aiki", "career", "job", "cv"]],\n      ["personal_growth", ["karfin gwiwa", "inganta kaina", "personal growth", "confidence"]],\n      ["learn_skill", ["koyon", "koyi", "coding", "programming", "website", "skill", "learn"]]\n    ];\n    const match = groups.find(([key, words]) => words.some(word => text.includes(normalizeForIntent(word))));\n    if (match) { const radio = document.querySelector(`input[name="category"][value="${match[0]}"]`); if (radio) radio.checked = true; }\n  }\n  function normalizeForIntent(value) {\n    return String(value || "").toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").replace(/[^a-z0-9\\s]/g, " ").replace(/\\s+/g, " ").trim();\n  }\n  $("goalTitle").addEventListener("input", suggestCategoryFromText);\n  $("goalDescription").addEventListener("input", suggestCategoryFromText);\n\n  $("goalForm").addEventListener("submit", async event => {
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

  $("goalsList").addEventListener("click", async event => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    const goalId = button.dataset.goal;

    if (action === "create") return openGoalDialog();
    if (action === "reload") return loadGoals();
    if (action === "add-milestone") return openMilestoneDialog(goalId);\n    if (action === "discover") {\n      const key = String(goalId);\n      if (state.openDiscovery === key) { state.openDiscovery = null; render(); return; }\n      state.openDiscovery = key;\n      if (state.discoveries[key]) { render(); return; }\n      button.disabled = true;\n      try {\n        const data = await api("/" + encodeURIComponent(goalId) + "/discover");\n        state.discoveries[key] = data;\n        render();\n        toast(data.message || "Relevant content found.");\n      } catch (error) { toast(error.message); state.openDiscovery = null; }\n      finally { button.disabled = false; }\n      return;\n    }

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
