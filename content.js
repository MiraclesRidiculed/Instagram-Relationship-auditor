(async () => {
  if (window.__igRelationshipAuditLoaded) {
    return;
  }

  window.__igRelationshipAuditLoaded = true;

  const STORAGE_KEY = "igRelationshipAuditStateV1";
  const RESERVED_SEGMENTS = new Set([
    "accounts",
    "about",
    "api",
    "developer",
    "direct",
    "download",
    "emails",
    "explore",
    "graphql",
    "legal",
    "oauth",
    "p",
    "privacy",
    "press",
    "reels",
    "session",
    "static",
    "stories",
    "terms",
    "tv",
    "web"
  ]);

  const state = {
    panelOpen: false,
    scanning: false,
    status: "Ready to scan your profile.",
    username: "",
    followers: [],
    following: [],
    results: null,
    activeTab: "notFollowingBack",
    lastScannedAt: "",
    error: "",
    pendingAction: ""
  };

  let saveTimer = null;
  let host = null;
  let shadow = null;
  let els = null;

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "IG_AUDIT_TOGGLE_PANEL") {
      togglePanel();
      sendResponse({ ok: true });
    }
  });

  Object.assign(state, (await storageGet(STORAGE_KEY)) || {});

  if (!state.username) {
    state.username = detectCurrentPageUsername();
  }

  if (state.panelOpen || state.pendingAction || state.scanning) {
    ensurePanel();
    state.panelOpen = true;
    render();
  }

  if (state.pendingAction || state.scanning) {
    setTimeout(() => {
      void resumePendingWorkflow();
    }, 1200);
  }

  function togglePanel() {
    ensurePanel();
    state.panelOpen = !state.panelOpen;

    if (state.panelOpen && !state.username) {
      state.username = detectCurrentPageUsername();
    }

    persistState();
    render();
  }

  function ensurePanel() {
    if (shadow) {
      return;
    }

    host = document.createElement("div");
    host.id = "ig-relationship-audit-host";
    document.documentElement.appendChild(host);
    shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        :host {
          all: initial;
        }

        *, *::before, *::after {
          box-sizing: border-box;
        }

        .panel {
          position: fixed;
          top: 20px;
          right: 20px;
          width: 380px;
          max-height: calc(100vh - 40px);
          display: none;
          flex-direction: column;
          color: #13281f;
          font-family: "Segoe UI", system-ui, sans-serif;
          background: linear-gradient(180deg, #fdf7ee 0%, #ffffff 22%, #ffffff 100%);
          border: 1px solid rgba(19, 40, 31, 0.12);
          border-radius: 20px;
          box-shadow: 0 24px 64px rgba(11, 27, 18, 0.22);
          overflow: hidden;
          z-index: 2147483647;
        }

        .panel.open {
          display: flex;
        }

        .header {
          padding: 18px 18px 14px;
          background:
            radial-gradient(circle at top left, rgba(253, 176, 34, 0.28), transparent 42%),
            radial-gradient(circle at top right, rgba(255, 62, 74, 0.18), transparent 36%),
            linear-gradient(135deg, #113d2b 0%, #26553e 100%);
          color: #fffdf7;
        }

        .header-row {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 12px;
        }

        .title {
          margin: 0;
          font-size: 18px;
          font-weight: 700;
          letter-spacing: 0.01em;
        }

        .subtitle {
          margin: 6px 0 0;
          font-size: 12px;
          line-height: 1.45;
          color: rgba(255, 253, 247, 0.84);
        }

        .close {
          appearance: none;
          border: none;
          background: rgba(255, 255, 255, 0.16);
          color: #fffdf7;
          width: 34px;
          height: 34px;
          border-radius: 999px;
          cursor: pointer;
          font-size: 18px;
          line-height: 1;
        }

        .body {
          display: flex;
          flex-direction: column;
          gap: 14px;
          padding: 16px;
          overflow: auto;
        }

        .card {
          background: #fffefb;
          border: 1px solid rgba(19, 40, 31, 0.09);
          border-radius: 16px;
          padding: 14px;
        }

        .label {
          display: block;
          margin-bottom: 8px;
          font-size: 12px;
          font-weight: 700;
          color: #2c5844;
          text-transform: uppercase;
          letter-spacing: 0.06em;
        }

        .field-row,
        .button-row,
        .stats,
        .tabs {
          display: flex;
          gap: 8px;
        }

        .field-row {
          align-items: center;
        }

        .field-row input {
          flex: 1;
          min-width: 0;
          appearance: none;
          border: 1px solid rgba(19, 40, 31, 0.14);
          border-radius: 12px;
          padding: 11px 12px;
          font-size: 14px;
          color: #13281f;
          background: #ffffff;
        }

        button.primary,
        button.secondary,
        button.tab {
          appearance: none;
          border: none;
          border-radius: 12px;
          cursor: pointer;
          font-size: 13px;
          font-weight: 700;
          transition: transform 120ms ease, opacity 120ms ease, background 120ms ease;
        }

        button.primary:disabled,
        button.secondary:disabled,
        button.tab:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        button.primary {
          background: linear-gradient(135deg, #ea5a0d 0%, #ff8c32 100%);
          color: #fff;
          padding: 11px 14px;
          flex: 1;
        }

        button.secondary {
          background: #edf4ef;
          color: #1d4332;
          padding: 11px 14px;
        }

        button.tab {
          background: #eff5ef;
          color: #315644;
          padding: 10px 12px;
          flex: 1;
        }

        button.tab.active {
          background: #143c2c;
          color: #fffdf7;
        }

        .status {
          font-size: 13px;
          line-height: 1.45;
          color: #1d4332;
        }

        .error {
          color: #a02332;
          font-weight: 600;
          margin-top: 8px;
        }

        .muted {
          color: #62796d;
          font-size: 12px;
        }

        .stats {
          flex-wrap: wrap;
        }

        .stat {
          flex: 1 1 calc(50% - 8px);
          min-width: 0;
          padding: 12px;
          border-radius: 14px;
          background:
            radial-gradient(circle at top right, rgba(253, 176, 34, 0.16), transparent 40%),
            #f7fbf7;
          border: 1px solid rgba(19, 40, 31, 0.08);
        }

        .stat strong {
          display: block;
          font-size: 20px;
          line-height: 1.1;
          color: #13281f;
        }

        .stat span {
          display: block;
          margin-top: 5px;
          font-size: 12px;
          color: #486556;
        }

        .result-meta {
          display: flex;
          justify-content: space-between;
          gap: 8px;
          margin-bottom: 10px;
          font-size: 12px;
          color: #62796d;
        }

        .list {
          list-style: none;
          margin: 0;
          padding: 0;
          border-top: 1px solid rgba(19, 40, 31, 0.08);
        }

        .list li {
          border-bottom: 1px solid rgba(19, 40, 31, 0.08);
        }

        .list a {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 10px 2px;
          color: #163727;
          text-decoration: none;
          font-size: 14px;
        }

        .pill {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 42px;
          padding: 4px 8px;
          border-radius: 999px;
          background: #edf4ef;
          color: #315644;
          font-size: 11px;
          font-weight: 700;
        }

        .empty {
          padding: 14px 0 6px;
          font-size: 13px;
          color: #62796d;
          line-height: 1.45;
        }
      </style>
      <aside class="panel" aria-live="polite">
        <div class="header">
          <div class="header-row">
            <div>
              <h1 class="title">Relationship Audit</h1>
              <p class="subtitle">Local-only scan of the Instagram web UI using your current logged-in session.</p>
            </div>
            <button class="close" type="button" title="Close">×</button>
          </div>
        </div>
        <div class="body">
          <section class="card">
            <label class="label" for="ig-audit-username">Instagram username</label>
            <div class="field-row">
              <input id="ig-audit-username" type="text" spellcheck="false" placeholder="your_username" />
              <button class="secondary" type="button" data-action="use-current">Use current page</button>
            </div>
            <div class="button-row" style="margin-top: 10px;">
              <button class="primary" type="button" data-action="scan">Scan followers + following</button>
              <button class="secondary" type="button" data-action="export">Export JSON</button>
            </div>
          </section>

          <section class="card">
            <div class="status" data-role="status"></div>
            <div class="error" data-role="error"></div>
            <div class="muted" data-role="timestamp"></div>
          </section>

          <section class="card">
            <div class="stats" data-role="stats"></div>
          </section>

          <section class="card">
            <div class="tabs" data-role="tabs"></div>
            <div class="result-meta">
              <span data-role="result-title"></span>
              <span data-role="result-count"></span>
            </div>
            <ul class="list" data-role="results"></ul>
            <div class="empty" data-role="empty"></div>
          </section>
        </div>
      </aside>
    `;

    els = {
      panel: shadow.querySelector(".panel"),
      close: shadow.querySelector(".close"),
      username: shadow.getElementById("ig-audit-username"),
      scan: shadow.querySelector('[data-action="scan"]'),
      export: shadow.querySelector('[data-action="export"]'),
      useCurrent: shadow.querySelector('[data-action="use-current"]'),
      status: shadow.querySelector('[data-role="status"]'),
      error: shadow.querySelector('[data-role="error"]'),
      timestamp: shadow.querySelector('[data-role="timestamp"]'),
      stats: shadow.querySelector('[data-role="stats"]'),
      tabs: shadow.querySelector('[data-role="tabs"]'),
      resultTitle: shadow.querySelector('[data-role="result-title"]'),
      resultCount: shadow.querySelector('[data-role="result-count"]'),
      results: shadow.querySelector('[data-role="results"]'),
      empty: shadow.querySelector('[data-role="empty"]')
    };

    els.close.addEventListener("click", () => {
      state.panelOpen = false;
      persistState();
      render();
    });

    els.useCurrent.addEventListener("click", () => {
      state.error = "";
      const detected = detectCurrentPageUsername();

      if (!detected) {
        state.error = "Open your Instagram profile page first, or type your username manually.";
      } else {
        state.username = detected;
      }

      persistState();
      render();
    });

    els.scan.addEventListener("click", () => {
      state.username = normalizeUsername(els.username.value);
      persistState();
      void startScanFlow();
    });

    els.export.addEventListener("click", () => {
      exportResults();
    });

    els.username.addEventListener("change", () => {
      state.username = normalizeUsername(els.username.value);
      persistState();
      render();
    });

    els.tabs.addEventListener("click", (event) => {
      const button = event.target.closest("[data-tab]");

      if (!button) {
        return;
      }

      state.activeTab = button.getAttribute("data-tab") || "notFollowingBack";
      persistState();
      render();
    });
  }

  function render() {
    if (!els) {
      return;
    }

    els.panel.classList.toggle("open", state.panelOpen);

    if (document.activeElement !== els.username) {
      els.username.value = state.username || "";
    }

    els.username.disabled = state.scanning;
    els.useCurrent.disabled = state.scanning;
    els.export.disabled = !state.results;
    els.scan.disabled = state.scanning;
    els.scan.textContent = state.scanning ? "Scanning…" : "Scan followers + following";
    els.status.textContent = state.status;
    els.error.textContent = state.error || "";
    els.timestamp.textContent = state.lastScannedAt
      ? `Last scan: ${new Date(state.lastScannedAt).toLocaleString()}`
      : "No completed scan yet.";

    renderStats();
    renderTabs();
    renderResults();
  }

  function renderStats() {
    const stats = [
      { label: "Followers", value: state.followers.length },
      { label: "Following", value: state.following.length },
      { label: "Mutuals", value: state.results?.mutuals.length || 0 },
      { label: "Not following back", value: state.results?.notFollowingBack.length || 0 },
      { label: "You don't follow back", value: state.results?.notFollowedBack.length || 0 }
    ];

    els.stats.innerHTML = stats
      .map(
        (item) => `
          <div class="stat">
            <strong>${item.value.toLocaleString()}</strong>
            <span>${escapeHtml(item.label)}</span>
          </div>
        `
      )
      .join("");
  }

  function renderTabs() {
    const tabs = [
      { key: "notFollowingBack", label: "They don't follow back" },
      { key: "notFollowedBack", label: "You don't follow back" },
      { key: "mutuals", label: "Mutuals" },
      { key: "followers", label: "All followers" },
      { key: "following", label: "All following" }
    ];

    els.tabs.innerHTML = tabs
      .map((tab) => {
        const active = tab.key === state.activeTab ? "active" : "";

        return `
          <button class="tab ${active}" type="button" data-tab="${tab.key}">
            ${escapeHtml(tab.label)}
          </button>
        `;
      })
      .join("");
  }

  function renderResults() {
    const resultMap = {
      notFollowingBack: {
        title: "Accounts you follow that do not follow you back",
        items: state.results?.notFollowingBack || []
      },
      notFollowedBack: {
        title: "Accounts that follow you but you do not follow back",
        items: state.results?.notFollowedBack || []
      },
      mutuals: {
        title: "Accounts with a mutual follow relationship",
        items: state.results?.mutuals || []
      },
      followers: {
        title: "Followers list",
        items: state.followers
      },
      following: {
        title: "Following list",
        items: state.following
      }
    };

    const current = resultMap[state.activeTab] || resultMap.notFollowingBack;
    els.resultTitle.textContent = current.title;
    els.resultCount.textContent = `${current.items.length.toLocaleString()} accounts`;

    if (!current.items.length) {
      els.results.innerHTML = "";
      els.empty.textContent = state.results
        ? "Nothing to show here for this group."
        : "Run a scan to populate the lists.";
      return;
    }

    els.empty.textContent = "";
    els.results.innerHTML = current.items
      .map(
        (username) => `
          <li>
            <a href="https://www.instagram.com/${encodeURIComponent(username)}/" target="_blank" rel="noreferrer">
              <span>@${escapeHtml(username)}</span>
              <span class="pill">open</span>
            </a>
          </li>
        `
      )
      .join("");
  }

  async function startScanFlow() {
    if (state.scanning) {
      return;
    }

    state.error = "";
    state.username = normalizeUsername(state.username || els?.username?.value || "");

    if (!state.username) {
      state.username = detectCurrentPageUsername();
    }

    if (!state.username) {
      state.error = "Enter your Instagram username, or open your own profile page first.";
      state.status = "Waiting for a username.";
      persistState();
      render();
      return;
    }

    await runPersistentScan();
    return;

    if (!isCurrentProfile(state.username)) {
      state.status = `Opening @${state.username}'s profile…`;
      state.pendingAction = "scan";
      state.panelOpen = true;
      persistState();
      render();
      window.location.assign(`https://www.instagram.com/${state.username}/`);
      return;
    }

    await runScan();
  }

  async function runScan() {
    state.scanning = true;
    state.error = "";
    state.pendingAction = "";
    state.status = "Preparing the scan…";
    persistState();
    render();

    try {
      const followers = await collectRelationshipList("followers");
      const following = await collectRelationshipList("following");
      const results = compareLists(followers, following);

      state.followers = followers;
      state.following = following;
      state.results = results;
      state.lastScannedAt = new Date().toISOString();
      state.status = `Scan complete for @${state.username}.`;
    } catch (error) {
      state.error = error instanceof Error ? error.message : "The scan failed.";
      state.status = "Scan stopped before completion.";
    } finally {
      state.scanning = false;
      persistState();
      render();
    }
  }

  async function collectRelationshipList(kind) {
    state.status = `Opening your ${kind} list…`;
    render();

    const dialog = await openRelationshipDialog(kind);
    const scroller = await waitFor(
      () => findScrollableNode(dialog),
      { timeout: 5000, label: `${kind} scroll container` }
    );

    const names = new Set();
    let stagnantRounds = 0;
    let lastSize = 0;

    for (let attempt = 0; attempt < 450; attempt += 1) {
      collectVisibleUsernames(dialog, names);
      state.status = `Scanning ${kind}: ${names.size.toLocaleString()} found…`;
      render();

      const beforeTop = scroller.scrollTop;
      const beforeHeight = scroller.scrollHeight;
      const visibleAnchors = Array.from(dialog.querySelectorAll('a[href]'))
        .map((node) => ({ node, username: usernameFromHref(node.getAttribute("href")) }))
        .filter((entry) => Boolean(entry.username));
      const tail = visibleAnchors.at(-1)?.node;

      if (tail) {
        tail.scrollIntoView({ block: "end" });
      }

      scroller.scrollTo({ top: scroller.scrollTop + scroller.clientHeight * 0.92, behavior: "auto" });
      await sleep(650);
      collectVisibleUsernames(dialog, names);

      const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 12;
      const didMove = scroller.scrollTop !== beforeTop || scroller.scrollHeight !== beforeHeight;

      if (names.size === lastSize && !didMove) {
        stagnantRounds += 1;
      } else if (names.size === lastSize && atBottom) {
        stagnantRounds += 1;
      } else {
        stagnantRounds = 0;
      }

      lastSize = names.size;

      if (atBottom && stagnantRounds >= 2) {
        break;
      }
    }

    collectVisibleUsernames(dialog, names);
    await closeDialog(dialog);

    return Array.from(names).sort((left, right) => left.localeCompare(right));
  }

  async function runPersistentScan() {
    state.scanning = true;
    state.error = "";
    state.followers = [];
    state.following = [];
    state.results = null;
    state.lastScannedAt = "";
    state.panelOpen = true;

    const context = getRelationshipWorkflowContext();

    if (context.username && context.username !== state.username) {
      state.pendingAction = "openProfile";
      state.status = `Opening @${state.username}'s profile...`;
    } else if (context.surfaceKind === "followers") {
      state.pendingAction = "scanFollowers";
      state.status = "Resuming on your followers list...";
    } else if (context.surfaceKind === "following") {
      state.pendingAction = "scanFollowing";
      state.status = "Resuming on your following list...";
    } else {
      state.pendingAction = "openFollowers";
      state.status = "Preparing the scan...";
    }

    persistState();
    render();
    await resumePendingWorkflow();
  }

  /* =========================
     CLEAN RELATIONSHIP ENGINE
     ========================= */

  // ---- SINGLE CLOSE FUNCTION (ONLY ONE YOU NEED) ----
  async function closeRelationshipSurfaceClean(surface) {
    // Support both raw surface objects (kind/type) and workflow context objects (surfaceKind/surfaceType)
    const kind = surface?.kind || surface?.surfaceKind;
    const type = surface?.type || surface?.surfaceType;

    if (!kind) return;

    if (type === "dialog") {
      const dialog = findRelationshipDialog();
      if (!dialog) return;

      // Try multiple strategies to find the close button
      let closeBtn =
        dialog.querySelector('button[aria-label="Close"]') ||
        dialog.querySelector('[aria-label="Close"]')?.closest('button') ||
        dialog.querySelector('svg[aria-label="Close"]')?.closest('button');

      // Fallback: look for any small button near the top of the dialog (likely a close/X button)
      if (!closeBtn) {
        const allButtons = Array.from(dialog.querySelectorAll('button'));
        closeBtn = allButtons.find((btn) => {
          const rect = btn.getBoundingClientRect();
          const dialogRect = dialog.getBoundingClientRect();
          // Small button in the top-right area of the dialog
          return rect.width <= 50 && rect.height <= 50 &&
                 rect.top - dialogRect.top < 60 &&
                 rect.right > dialogRect.right - 80;
        });
      }

      if (closeBtn instanceof HTMLElement) {
        closeBtn.click();
      } else {
        // Last resort: click the backdrop behind the dialog
        dialog.parentElement?.click();
      }

      try {
        await waitFor(() => !findRelationshipDialog(), {
          timeout: 5000,
          label: "dialog to close"
        });
      } catch {
        // If still stuck, try escape key
        document.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true })
        );
        document.dispatchEvent(
          new KeyboardEvent("keyup", { key: "Escape", code: "Escape", bubbles: true })
        );
      }

      return;
    }

    if (type === "route") {
      navigateToProfile();
    }
  }

  // ---- UNIFIED SCAN FLOW ----
  async function scanRelationship(kind, context) {
    if (context.surfaceKind !== kind) {
      state.pendingAction = kind === "followers" ? "openFollowers" : "openFollowing";
      persistState();
      render();
      return resumeSoon(0);
    }

    if (!context.surfaceRoot) {
      state.status = `Waiting for ${kind} list...`;
      render();
      return resumeSoon(800);
    }

    const usernames = await collectRelationshipListWithRoute(kind);

    if (kind === "followers") {
      state.followers = usernames;
      state.pendingAction = "openFollowing";
      state.status = `Followers: ${usernames.length}. Opening following...`;
    } else {
      state.following = usernames;
      state.results = compareLists(state.followers, usernames);
      state.pendingAction = "finish";
      state.scanning = false;
      state.status = `Scan complete for @${state.username}`;
      state.lastScannedAt = new Date().toISOString();
    }

    persistState();
    render();

    await closeRelationshipSurfaceClean(context);
    resumeSoon();
  }

  // ---- CLEAN OPEN HANDLER ----
  async function openRelationship(kind, context) {
    if (context.username !== state.username) {
      state.pendingAction = "openProfile";
      persistState();
      render();
      return resumeSoon(0);
    }

    if (context.surfaceKind === kind) {
      state.pendingAction = kind === "followers" ? "scanFollowers" : "scanFollowing";
      persistState();
      render();
      return resumeSoon(0);
    }

    if (context.surfaceKind && context.surfaceKind !== kind) {
      await closeRelationshipSurfaceClean(context);
      return resumeSoon();
    }

    const trigger =
      kind === "followers"
        ? context.followersTrigger
        : context.followingTrigger;

    if (!trigger) {
      state.status = `Waiting for ${kind} button...`;
      render();
      return resumeSoon(800);
    }

    state.status = `Opening ${kind}...`;
    render();

    clickElement(trigger);
    resumeSoon(1200);
  }

  // ---- CLEAN STATE MACHINE ----
  async function resumePendingWorkflow() {
    if (!state.scanning) return;

    const context = getRelationshipWorkflowContext();

    if (!context.username) {
      state.status = "Waiting for navigation...";
      render();
      return resumeSoon(800);
    }

    switch (state.pendingAction) {
      case "openProfile":
        if (context.username !== state.username) {
          navigateToProfile();
          return;
        }
        state.pendingAction = "openFollowers";
        return resumeSoon(0);

      case "openFollowers":
        return openRelationship("followers", context);

      case "scanFollowers":
        return scanRelationship("followers", context);

      case "openFollowing":
        return openRelationship("following", context);

      case "scanFollowing":
        return scanRelationship("following", context);

      case "finish":
        state.scanning = false;
        state.pendingAction = "";
        persistState();
        render();
        return;
    }
  }

  async function collectRelationshipListWithRoute(kind) {
    state.status = `Waiting for your ${kind} list...`;
    render();

    const root = await waitFor(
      () => findRelationshipContentRoot(kind),
      { timeout: 20000, label: `${kind} content` }
    );
    const scroller = await waitFor(
      () => findScrollableNode(root) || findPageScroller(),
      { timeout: 12000, label: `${kind} scroll container` }
    );

    const names = new Set();
    let stagnantRounds = 0;
    let lastSize = 0;

    for (let attempt = 0; attempt < 900; attempt += 1) {
      collectVisibleUsernames(root, names);
      state.status = `Scanning ${kind}: ${names.size.toLocaleString()} found...`;
      render();

      const beforeTop = scroller.scrollTop;
      const beforeHeight = scroller.scrollHeight;
      const visibleAnchors = Array.from(root.querySelectorAll('a[href]'))
        .map((node) => ({ node, username: usernameFromHref(node.getAttribute("href")) }))
        .filter((entry) => Boolean(entry.username));
      const tail = visibleAnchors.at(-1)?.node;

      if (tail) {
        tail.scrollIntoView({ block: "end" });
      }

      scroller.scrollTo({ top: scroller.scrollTop + scroller.clientHeight * 0.92, behavior: "auto" });
      await sleep(850);
      collectVisibleUsernames(root, names);

      const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 12;
      const didMove = scroller.scrollTop !== beforeTop || scroller.scrollHeight !== beforeHeight;

      if (names.size === lastSize && !didMove) {
        stagnantRounds += 1;
      } else if (names.size === lastSize && atBottom) {
        stagnantRounds += 1;
      } else {
        stagnantRounds = 0;
      }

      lastSize = names.size;

      if (atBottom && stagnantRounds >= 4) {
        break;
      }
    }

    collectVisibleUsernames(root, names);
    return Array.from(names).sort((left, right) => left.localeCompare(right));
  }

  function getRelationshipWorkflowContext() {
    const username = pathToUsername(window.location.pathname);
    const surface = getOpenRelationshipSurface();

    return {
      username,
      surfaceKind: surface.kind,
      surfaceType: surface.type,
      surfaceRoot: surface.root,
      followersTrigger: username && !surface.kind ? findRelationshipTrigger("followers") : null,
      followingTrigger: username && !surface.kind ? findRelationshipTrigger("following") : null
    };
  }

  function getOpenRelationshipSurface() {
    const dialog = findRelationshipDialog();

    if (dialog) {
      return {
        kind: inferDialogRelationship(dialog) || "unknown",
        type: "dialog",
        root: dialog
      };
    }

    const routeKind = relationshipFromPath(window.location.pathname);

    if (routeKind) {
      return {
        kind: routeKind,
        type: "route",
        root: findRouteRelationshipContentRoot(routeKind)
      };
    }

    return {
      kind: "",
      type: "",
      root: null
    };
  }

  function inferDialogRelationship(dialog) {
    const dialogTop = dialog.getBoundingClientRect().top;
    const candidates = Array.from(
      dialog.querySelectorAll('h1, h2, h3, [role="heading"], button, span, div')
    )
      .filter((node) => node instanceof HTMLElement && isVisible(node))
      .map((node) => ({
        node,
        text: normalizeWhitespace(node.textContent)
      }))
      .filter(({ node, text }) => {
        const topOffset = node.getBoundingClientRect().top - dialogTop;
        return text && text.length <= 40 && topOffset >= -8 && topOffset <= 180;
      });

    let followersScore = 0;
    let followingScore = 0;

    for (const { text } of candidates) {
      if (/^followers$/i.test(text)) {
        followersScore += 5;
        continue;
      }

      if (/^following$/i.test(text)) {
        followingScore += 5;
        continue;
      }

      if (/^\d[\d,.]*\s+followers$/i.test(text)) {
        followersScore += 4;
        continue;
      }

      if (/^\d[\d,.]*\s+following$/i.test(text)) {
        followingScore += 4;
        continue;
      }

      if (/\bfollowers\b/i.test(text)) {
        followersScore += 1;
      }

      if (/\bfollowing\b/i.test(text)) {
        followingScore += 1;
      }
    }

    if (!followersScore && !followingScore) {
      return "";
    }

    return followersScore >= followingScore ? "followers" : "following";
  }

  async function openRelationshipDialog(kind) {
    closeAnyOpenDialog();

    const trigger = findRelationshipTrigger(kind);

    if (!trigger) {
      throw new Error(`Couldn't find the ${kind} link on this page. Open your own Instagram profile and try again.`);
    }

    clickElement(trigger);

    return waitFor(
      () => findRelationshipDialog(),
      { timeout: 10000, label: `${kind} dialog` }
    );
  }

  function findRelationshipTrigger(kind) {
    const anchors = Array.from(document.querySelectorAll("a[href]"));
    const exactAnchor = anchors.find((node) => matchesRelationshipPath(node.getAttribute("href"), kind));

    if (exactAnchor) {
      return exactAnchor;
    }

    const textPattern = kind === "followers" ? /\bfollowers\b/i : /\bfollowing\b/i;
    const oppositeTextPattern = kind === "followers" ? /\bfollowing\b/i : /\bfollowers\b/i;
    const exactTextPattern = new RegExp(`^${kind}$`, "i");
    const countTextPattern = new RegExp(`^\\d[\\d,\\.]*\\s+${kind}$`, "i");
    const roots = Array.from(document.querySelectorAll("header, main"));
    const searchRoots = roots.length ? roots : [document.body];
    let bestCandidate = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const root of searchRoots) {
      const candidates = Array.from(root.querySelectorAll("a, button, [role='button'], li, div, span"));

      for (const candidate of candidates) {
        if (!isVisible(candidate)) {
          continue;
        }

        const text = normalizeWhitespace(candidate.textContent);

        if (!textPattern.test(text) || text.length > 80) {
          continue;
        }

        const clickable = findClickableAncestor(candidate);
        const target =
          (countTextPattern.test(text) || exactTextPattern.test(text))
            ? candidate
            : clickable && isVisible(clickable)
              ? clickable
              : candidate;
        let score = 5;

        if (countTextPattern.test(text) || exactTextPattern.test(text)) {
          score = 0;
        } else if (!oppositeTextPattern.test(text)) {
          score = 1;
        } else if (text.length <= 32) {
          score = 8;
        } else {
          score = 12;
        }

        if (clickable) {
          score -= 0.25;
        }

        if (candidate.matches("a[href], button, [role='button']")) {
          score -= 0.5;
        }

        if (root.tagName === "HEADER") {
          score -= 0.5;
        }

        if (text.length > 40) {
          score += 1;
        }

        if (score < bestScore) {
          bestScore = score;
          bestCandidate = target;
        }
      }
    }

    return bestCandidate;
  }

  async function closeDialog(dialog) {
    window.history.back();

    try {
      await waitFor(
        () => !document.body.contains(dialog) && !findRelationshipDialog(),
        { timeout: 4000, label: "dialog to close" }
      );
      return;
    } catch {
      // Fall through to the keyboard escape fallback.
    }

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
    document.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape", code: "Escape", bubbles: true }));

    await waitFor(
      () => !document.body.contains(dialog) || !findRelationshipDialog(),
      { timeout: 4000, label: "dialog to close" }
    );
  }

  function closeAnyOpenDialog() {
  const dialog = findRelationshipDialog();
  if (!dialog) return;

  // 1. Try explicit close button (most reliable)
  let closeBtn =
    dialog.querySelector('button[aria-label="Close"]') ||
    dialog.querySelector('[aria-label="Close"]')?.closest('button');

  if (!closeBtn) {
    // Try SVG-based close icons
    const svgClose = dialog.querySelector('svg[aria-label="Close"]');
    if (svgClose) closeBtn = svgClose.closest('button');
  }

  if (closeBtn instanceof HTMLElement) {
    closeBtn.click();
    return;
  }

  // 2. Try clicking backdrop (outside dialog)
  const backdrop = dialog.parentElement;
  if (backdrop instanceof HTMLElement) {
    backdrop.click();
    return;
  }

  // 3. LAST fallback (least reliable)
  document.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
  );
}
  function findRelationshipDialog() {
    const dialogs = Array.from(document.querySelectorAll('div[role="dialog"]'));

    if (!dialogs.length) {
      return null;
    }

    return dialogs.find((dialog) => {
      const scroller = findScrollableNode(dialog);

      if (!scroller) {
        return false;
      }

      const hasProfileLinks = Array.from(dialog.querySelectorAll('a[href]')).some((node) =>
        Boolean(usernameFromHref(node.getAttribute("href")))
      );

      return hasProfileLinks;
    }) || dialogs[0];
  }

  function findRelationshipContentRoot(kind) {
    const surface = getOpenRelationshipSurface();
    return surface.kind === kind ? surface.root : null;
  }

  function findRouteRelationshipContentRoot(kind) {
    if (relationshipFromPath(window.location.pathname) !== kind) {
      return null;
    }

    const candidates = Array.from(document.querySelectorAll("main, section, div"));
    let best = null;
    let bestScore = 0;

    for (const node of candidates) {
      if (!isVisible(node)) {
        continue;
      }

      const usernames = Array.from(node.querySelectorAll('a[href]'))
        .map((anchor) => usernameFromHref(anchor.getAttribute("href")))
        .filter((username) => Boolean(username) && username !== state.username);
      const score = new Set(usernames).size;

      if (score > bestScore) {
        best = node;
        bestScore = score;
      }
    }

    return bestScore >= 8 ? best : null;
  }

  function findScrollableNode(root) {
    const candidates = [
      root,
      ...root.querySelectorAll("div, section, ul, main, article")
    ];
    let best = null;
    let bestScore = 0;

    for (const node of candidates) {
      if (!(node instanceof HTMLElement)) {
        continue;
      }

      const style = window.getComputedStyle(node);
      const score = node.scrollHeight - node.clientHeight;
      const scrollableByStyle = style.overflowY === "auto" || style.overflowY === "scroll";

      if (node.clientHeight < 80 || (score <= 8 && !scrollableByStyle)) {
        continue;
      }

      const weightedScore = score + (scrollableByStyle ? 150 : 0);

      if (weightedScore > bestScore) {
        best = node;
        bestScore = weightedScore;
      }
    }

    return best;
  }

  function findPageScroller() {
    const scroller = document.scrollingElement || document.documentElement || document.body;

    if (!scroller) {
      return null;
    }

    return scroller.scrollHeight > scroller.clientHeight ? scroller : scroller;
  }

  function collectVisibleUsernames(dialog, target) {
    const anchors = dialog.querySelectorAll('a[href]');

    for (const anchor of anchors) {
      const username = usernameFromHref(anchor.getAttribute("href"));

      if (!username || username === state.username) {
        continue;
      }

      target.add(username);
    }
  }

  function compareLists(followers, following) {
    const followerSet = new Set(followers);
    const followingSet = new Set(following);

    return {
      mutuals: following.filter((username) => followerSet.has(username)),
      notFollowingBack: following.filter((username) => !followerSet.has(username)),
      notFollowedBack: followers.filter((username) => !followingSet.has(username))
    };
  }

  function detectCurrentPageUsername() {
    const fromPath = pathToUsername(window.location.pathname);

    if (fromPath) {
      return fromPath;
    }

    return "";
  }

  function isCurrentProfile(username) {
    return pathToUsername(window.location.pathname) === normalizeUsername(username);
  }

  function relationshipFromPath(pathname) {
    const match = pathname.match(
      /^\/([A-Za-z0-9._]+)(?:\/(followers|following|reels|tagged|guides|saved))?\/?$/
    );

    if (!match) {
      return "";
    }

    return match[2] || "";
  }

  function navigateToProfile() {
    const target = `https://www.instagram.com/${state.username}/`;

    if (window.location.href !== target) {
      window.location.assign(target);
    }
  }

  function navigateToRelationshipView(kind) {
    const target = `https://www.instagram.com/${state.username}/${kind}/`;

    if (window.location.href !== target) {
      window.location.assign(target);
    }
  }

  function matchesRelationshipPath(href, kind) {
    if (!href) {
      return false;
    }

    try {
      const url = new URL(href, window.location.origin);
      const path = url.pathname.replace(/\/+$/, "");
      const expected = `/${state.username}/${kind}`;

      return path === expected || path.endsWith(`/${kind}`);
    } catch {
      return false;
    }
  }

  function findClickableAncestor(node) {
    let current = node;

    while (current && current !== document.body) {
      if (current.matches?.("a[href], button, [role='button']")) {
        return current;
      }

      current = current.parentElement;
    }

    return null;
  }

  function isVisible(node) {
    if (!node || !(node instanceof HTMLElement)) {
      return false;
    }

    const style = window.getComputedStyle(node);

    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
      return false;
    }

    const rect = node.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function normalizeWhitespace(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  async function closeRelationshipSurface(surface) {
    return closeRelationshipSurfaceClean(surface);
  }

  function resumeSoon(delay = 1500) {
    setTimeout(() => {
      void resumePendingWorkflow();
    }, delay);
  }

  function openRelationshipViewFromProfile(kind) {
    const trigger = findRelationshipTrigger(kind);

    if (!trigger) {
      throw new Error(`Couldn't find the ${kind} link on this page. Open your own Instagram profile and try again.`);
    }

    clickElement(trigger);
  }

  function clickElement(node) {
    if (!(node instanceof HTMLElement)) {
      return;
    }

    node.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    node.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    node.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    node.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    node.click();
  }

  function pathToUsername(pathname) {
    const match = pathname.match(
      /^\/([A-Za-z0-9._]+)(?:\/(followers|following|reels|tagged|guides|saved))?\/?$/
    );

    if (!match) {
      return "";
    }

    const candidate = match[1];
    return RESERVED_SEGMENTS.has(candidate.toLowerCase()) ? "" : candidate;
  }

  function normalizeUsername(input) {
    return String(input || "")
      .trim()
      .replace(/^@/, "")
      .replace(/^https?:\/\/(www\.)?instagram\.com\//i, "")
      .replace(/[?#].*$/, "")
      .replace(/^\/+|\/+$/g, "")
      .split("/")[0]
      .trim();
  }

  function usernameFromHref(href) {
    if (!href) {
      return "";
    }

    try {
      const url = new URL(href, window.location.origin);
      return pathToUsername(url.pathname);
    } catch {
      return "";
    }
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function exportResults() {
    if (!state.results) {
      state.error = "Run a scan first so there is something to export.";
      render();
      return;
    }

    const payload = {
      username: state.username,
      scannedAt: state.lastScannedAt,
      counts: {
        followers: state.followers.length,
        following: state.following.length,
        mutuals: state.results.mutuals.length,
        notFollowingBack: state.results.notFollowingBack.length,
        notFollowedBack: state.results.notFollowedBack.length
      },
      followers: state.followers,
      following: state.following,
      mutuals: state.results.mutuals,
      notFollowingBack: state.results.notFollowingBack,
      notFollowedBack: state.results.notFollowedBack
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");

    link.href = url;
    link.download = `instagram-audit-${state.username || "profile"}-${stamp}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function snapshotState() {
    return {
      panelOpen: state.panelOpen,
      scanning: state.scanning,
      status: state.status,
      username: state.username,
      followers: state.followers,
      following: state.following,
      results: state.results,
      activeTab: state.activeTab,
      lastScannedAt: state.lastScannedAt,
      error: state.error,
      pendingAction: state.pendingAction
    };
  }

  function persistState() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      void storageSet(STORAGE_KEY, snapshotState());
    }, 80);
  }

  async function persistStateNow() {
    clearTimeout(saveTimer);
    await storageSet(STORAGE_KEY, snapshotState());
  }

  async function waitFor(checker, { timeout = 10000, interval = 250, label = "condition" } = {}) {
    const startedAt = Date.now();

    while (Date.now() - startedAt < timeout) {
      const result = checker();

      if (result) {
        return result;
      }

      await sleep(interval);
    }

    throw new Error(`Timed out while waiting for ${label}.`);
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function storageGet(key) {
    return new Promise((resolve) => {
      chrome.storage.local.get(key, (result) => resolve(result[key]));
    });
  }

  function storageSet(key, value) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [key]: value }, resolve);
    });
  }
})();
