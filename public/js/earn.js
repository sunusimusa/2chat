(function () {
  "use strict";

  let currentUser = null;
  try { currentUser = JSON.parse(localStorage.getItem("user") || "null"); }
  catch (error) { console.warn("Could not read local user session:", error); }

  const token = localStorage.getItem("token");
  if (!token || !currentUser) {
    window.location.replace("/login.html");
    return;
  }

  const $ = id => document.getElementById(id);
  const balanceNode = $("pointsBalance");
  const liveStatus = $("earnLiveStatus");
  const checkInButton = $("dailyCheckInBtn");
  const checkInStatus = $("checkInStatus");
  const taskProgress = $("communityTaskProgress");
  const profileCompletionStatus = $("profileCompletionStatus");
  const quizPrompt = $("dailyQuizPrompt");
  const quizOptions = $("dailyQuizOptions");
  const quizSubmit = $("dailyQuizSubmit");
  const quizStatus = $("dailyQuizStatus");
  let todayQuiz = null;
  const claimLoader = $("rewardClaimLoader");
  const claimMessage = $("rewardClaimMessage");

  function showClaimLoader(message) {
    if (!claimLoader) return;
    if (claimMessage) claimMessage.textContent = message || "2Chat Point na tabbatar da ladan ka…";
    claimLoader.hidden = false;
  }

  function hideClaimLoader() {
    if (claimLoader) claimLoader.hidden = true;
  }
  const historyList = $("earnHistoryList");
  const historyCount = $("earnHistoryCount");
  const historyMore = $("earnHistoryMore");
  const historyStatus = $("earnHistoryStatus");
  let historyPage = 1;
  let historyPages = 1;
  let historyLoading = false;

  const historyLabels = {
    daily_checkin: "Daily check-in",
    community_post: "Published Post",
    community_short: "Approved Short",
    qualified_referral: "Qualified referral",
    rewarded_ad: "Rewarded ad",
    profile_completion: "Complete profile",
    daily_quiz: "Daily Quiz",
    reversal: "Points adjustment"
  };

  function renderHistoryEntries(entries, append) {
    if (!append) historyList.replaceChildren();
    if (!entries.length && !append) {
      const empty = document.createElement("p");
      empty.className = "earn-history-empty";
      empty.textContent = "No points activity yet. Complete an eligible task to get started.";
      historyList.appendChild(empty);
      return;
    }
    entries.forEach(entry => {
      const row = document.createElement("div");
      row.className = "earn-history-row";
      const icon = document.createElement("span");
      icon.className = "earn-history-icon";
      icon.setAttribute("aria-hidden", "true");
      const iconNames = {
        daily_checkin: "fa-calendar-check",
        community_post: "fa-pen",
        community_short: "fa-clapperboard",
        qualified_referral: "fa-user-plus",
        rewarded_ad: "fa-circle-play",
        reversal: "fa-rotate-left"
      };
      const iconElement = document.createElement("i");
      iconElement.className = "fa-solid " + (iconNames[entry.type] || "fa-star");
      icon.appendChild(iconElement);

      const details = document.createElement("div");
      details.className = "earn-history-details";
      const title = document.createElement("strong");
      title.textContent = historyLabels[entry.type] || "Earn activity";
      const date = document.createElement("span");
      const parsedDate = entry.createdAt ? new Date(entry.createdAt) : null;
      date.textContent = parsedDate && !Number.isNaN(parsedDate.getTime())
        ? new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }).format(parsedDate) + " · Nigeria time"
        : (entry.day || "Date unavailable");
      details.append(title, date);

      const points = document.createElement("strong");
      points.className = "earn-history-points" + (Number(entry.points) < 0 ? " negative" : "");
      points.textContent = (Number(entry.points) > 0 ? "+" : "") + String(Number(entry.points) || 0) + " PTS";
      row.append(icon, details, points);
      historyList.appendChild(row);
    });
  }

  async function loadEarnHistory(append = false) {
    if (historyLoading) return;
    historyLoading = true;
    historyMore.disabled = true;
    historyStatus.textContent = "Loading points activity…";
    try {
      const requestedPage = append ? historyPage + 1 : 1;
      const data = await api("/api/earn/history?page=" + requestedPage + "&limit=10");
      renderHistoryEntries(data.entries || [], append);
      historyPage = data.pagination.page;
      historyPages = data.pagination.pages;
      historyCount.textContent = String(data.pagination.total) + " entries";
      historyMore.hidden = historyPage >= historyPages;
      historyStatus.textContent = data.pagination.total
        ? "Your Earn points ledger. Entries are shown newest first."
        : "Your points activity will appear here.";
    } catch (error) {
      historyStatus.textContent = error.message || "Unable to load points activity.";
      if (!append) {
        historyList.replaceChildren();
        const empty = document.createElement("p");
        empty.className = "earn-history-empty";
        empty.textContent = "Points history is temporarily unavailable.";
        historyList.appendChild(empty);
      }
    } finally {
      historyLoading = false;
      historyMore.disabled = false;
    }
  }

  historyMore.addEventListener("click", () => loadEarnHistory(true));

  const referralList = $("referralList");
  const linkNode = $("referralLink");
  const copyButton = $("copyReferralBtn");
  const messageNode = $("referralMessage");

  async function api(path, options = {}) {
    const response = await fetch(path, {
      ...options,
      headers: {
        "Authorization": "Bearer " + token,
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.success) throw new Error(data.message || "Request failed.");
    return data;
  }

  function renderBalance(points) {
    balanceNode.innerHTML = "";
    balanceNode.append(document.createTextNode(String(Number(points || 0)) + " "));
    const small = document.createElement("small");
    small.textContent = "PTS";
    balanceNode.appendChild(small);
  }

  async function loadEarnSummary() {
    const data = await api("/api/earn/me");
    renderBalance(data.points);
    checkInButton.disabled = Boolean(data.checkIn.completed);
    checkInButton.textContent = data.checkIn.completed ? "Completed today" : "Check in · +10 PTS";
    checkInStatus.textContent = data.checkIn.completed
      ? "You have checked in for today. Come back tomorrow."
      : "Your daily check-in is ready.";
    if (profileCompletionStatus) profileCompletionStatus.textContent = data.profileCompletion?.completed ? "Completed · 30 PTS awarded" : "Add a photo and a bio of at least 20 characters.";
    const done = data.communityTasks.filter(task => task.completed).length;
    taskProgress.textContent = done + " of 2 automatic tasks completed today";
    liveStatus.textContent = "Earn pilot active · " + data.day + " (Nigeria time). Points are not cash or Wallet coins.";
  }

  async function syncTasks() {
    showClaimLoader("2Chat Point na tabbatar da ladan ayyukanka…");
    try {
      const data = await api("/api/earn/sync-tasks", { method: "POST", body: "{}" });
      renderBalance(data.points);
      const completed = data.tasks.filter(task => task.id !== "profile" && (task.status === "completed" || task.status === "already_completed")).length;
      taskProgress.textContent = completed + " of 2 automatic tasks completed today";
      const profileTask = data.tasks.find(task => task.id === "profile");
      if (profileCompletionStatus && profileTask) profileCompletionStatus.textContent = profileTask.status === "completed" ? "Completed · 30 PTS awarded" : "Add a photo and a bio of at least 20 characters.";
    } finally {
      hideClaimLoader();
    }
  }

  checkInButton.addEventListener("click", async () => {
    checkInButton.disabled = true;
    checkInButton.textContent = "Checking in…";
    checkInStatus.textContent = "Verifying today's check-in…";
    showClaimLoader("2Chat Point na tabbatar da ladan check-in…");
    try {
      const data = await api("/api/earn/check-in", { method: "POST", body: "{}" });
      renderBalance(data.points);
      checkInStatus.textContent = data.message;
      checkInButton.textContent = "Completed today";
      await loadEarnSummary();
    } catch (error) {
      checkInStatus.textContent = error.message;
      checkInButton.disabled = false;
      checkInButton.textContent = "Try again";
    } finally {
      hideClaimLoader();
    }
  });


  async function loadDailyQuiz() {
    try {
      const data = await api("/api/earn/quiz/today");
      todayQuiz = data.question;
      quizPrompt.textContent = todayQuiz.prompt;
      quizOptions.replaceChildren();
      todayQuiz.options.forEach(option => {
        const label = document.createElement("label");
        label.className = "daily-quiz-option";
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = "dailyQuizOption";
        radio.value = option.id;
        const text = document.createElement("span");
        text.textContent = option.label;
        label.append(radio, text);
        quizOptions.appendChild(label);
      });
      quizSubmit.disabled = Boolean(data.answered);
      quizStatus.textContent = data.answered ? (data.correct ? "You answered correctly today." : "You have used today's attempt.") : "One attempt per Nigeria day · +10 PTS for a correct answer.";
    } catch (error) {
      quizPrompt.textContent = "Today's quiz could not be loaded.";
      quizStatus.textContent = error.message;
    }
  }
  quizSubmit.addEventListener("click", async () => {
    const selected = quizOptions.querySelector('input[name="dailyQuizOption"]:checked');
    if (!selected || !todayQuiz) {
      quizStatus.textContent = "Choose an answer first.";
      return;
    }
    quizSubmit.disabled = true;
    quizStatus.textContent = "Checking your answer…";
    try {
      const data = await api("/api/earn/quiz/answer", { method: "POST", body: JSON.stringify({ questionId: todayQuiz.id, optionId: selected.value }) });
      quizStatus.textContent = data.message;
      renderBalance(data.points);
      await loadEarnSummary();
    } catch (error) {
      quizStatus.textContent = error.message;
      if (!/already answered/i.test(error.message)) quizSubmit.disabled = false;
    }
  });

  function renderReferralList(items) {
    referralList.replaceChildren();
    if (!Array.isArray(items) || items.length === 0) {
      const empty = document.createElement("p");
      empty.className = "referral-empty";
      empty.textContent = "No invites yet. Share your link to invite your first friend.";
      referralList.appendChild(empty);
      return;
    }
    items.forEach(item => {
      const row = document.createElement("div");
      row.className = "referral-person";
      const avatar = document.createElement("span");
      avatar.className = "referral-avatar";
      avatar.setAttribute("aria-hidden", "true");
      avatar.textContent = String(item.username || "2").trim().charAt(0).toUpperCase() || "2";
      const details = document.createElement("div");
      details.className = "referral-person-details";
      const username = document.createElement("strong");
      username.textContent = String(item.username || "2Chat user");
      const joined = document.createElement("span");
      const date = item.joinedAt ? new Date(item.joinedAt) : null;
      joined.textContent = date && !Number.isNaN(date.getTime())
        ? "Joined " + new Intl.DateTimeFormat("en-NG", { dateStyle: "medium" }).format(date)
        : "Join date unavailable";
      const status = document.createElement("span");
      const safe = ["pending", "qualified", "rejected"].includes(item.status) ? item.status : "unknown";
      status.className = "referral-status " + safe;
      status.textContent = safe === "unknown" ? "Status unavailable" : safe.charAt(0).toUpperCase() + safe.slice(1);
      details.append(username, joined);
      row.append(avatar, details, status);
      referralList.appendChild(row);
    });
  }

  async function loadReferralDetails() {
    try {
      const data = await api("/api/referrals/me");
      const referral = data.referral;
      linkNode.textContent = referral.link;
      copyButton.disabled = false;
      $("referralTotal").textContent = referral.total;
      $("referralPending").textContent = referral.pending;
      $("referralQualified").textContent = referral.qualified;
      renderReferralList(referral.referrals);
      copyButton.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(referral.link);
          messageNode.textContent = "Invite link copied. Share it with a friend.";
        } catch (error) {
          messageNode.textContent = "Copy is unavailable. Press and hold the link to copy it.";
        }
      }, { once: true });
    } catch (error) {
      linkNode.textContent = "Unable to load your invite link.";
      messageNode.textContent = error.message;
      referralList.replaceChildren();
      const empty = document.createElement("p");
      empty.className = "referral-empty";
      empty.textContent = "Invite activity could not be loaded. Please try again later.";
      referralList.appendChild(empty);
    }
  }

  (async () => {
    try {
      await syncTasks();
      await loadEarnSummary();
    } catch (error) {
      liveStatus.textContent = error.message;
    }
    await loadReferralDetails();
    await loadEarnHistory();
    await loadDailyQuiz();
  })();
})();
