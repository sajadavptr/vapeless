/* ===========================================================
   Vapeless — quit-vaping tracker
   All state lives in localStorage. No backend, no tracking.
   =========================================================== */

(() => {
  "use strict";

  const STORAGE_KEY = "vapeless.v1";
  const RING_CIRCUMFERENCE = 2 * Math.PI * 86; // r = 86

  const DEFAULTS = {
    startDate: null,        // 'YYYY-MM-DD' of first day with a goal
    baseline: 0,            // puffs/day at the start
    taperDays: 30,          // days to taper to zero
    pricePerPuff: 0.05,     // currency per puff
    currency: "$",
    logs: {},               // { 'YYYY-MM-DD': count }
    theme: "light",
  };

  /* ---------- State ---------- */
  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULTS };
      return { ...DEFAULTS, ...JSON.parse(raw) };
    } catch {
      return { ...DEFAULTS };
    }
  }
  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  /* ---------- Date helpers (local time) ---------- */
  function key(date) {
    const d = date || new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function todayKey() { return key(new Date()); }
  function addDays(dateKey, n) {
    const [y, m, d] = dateKey.split("-").map(Number);
    const dt = new Date(y, m - 1, d + n);
    return key(dt);
  }
  function daysBetween(aKey, bKey) {
    const [ay, am, ad] = aKey.split("-").map(Number);
    const [by, bm, bd] = bKey.split("-").map(Number);
    const a = new Date(ay, am - 1, ad);
    const b = new Date(by, bm - 1, bd);
    return Math.round((b - a) / 86400000);
  }

  /* ---------- Taper plan ---------- */
  // Goal for a given date: a smooth ramp from baseline down to 0 over taperDays.
  function goalFor(dateKey) {
    if (!state.startDate || !state.baseline) return null;
    const idx = daysBetween(state.startDate, dateKey);
    if (idx < 0) return state.baseline;
    if (idx >= state.taperDays) return 0;
    // ease-out curve: drops faster early, gentle near the end feels encouraging
    const t = idx / state.taperDays;
    const eased = 1 - Math.pow(t, 1.35);
    return Math.max(0, Math.ceil(state.baseline * eased));
  }

  const count = (k) => state.logs[k] || 0;

  /* ---------- DOM ---------- */
  const $ = (id) => document.getElementById(id);
  const el = {
    ring: $("ringProgress"),
    todayCount: $("todayCount"),
    goalLabel: $("goalLabel"),
    dateLabel: $("dateLabel"),
    motivation: $("motivation"),
    goalProgress: $("goalProgress"),
    logBtn: $("logBtn"),
    undoBtn: $("undoBtn"),
    vsYesterday: $("vsYesterday"),
    avg7: $("avg7"),
    bestDay: $("bestDay"),
    moneySaved: $("moneySaved"),
    streak: $("streak"),
    reduction: $("reduction"),
    chart: $("chart"),
    chartEmpty: $("chartEmpty"),
    milestones: $("milestones"),
    toast: $("toast"),
    modal: $("settingsModal"),
    form: $("settingsForm"),
    baseline: $("baseline"),
    taperDays: $("taperDays"),
    pricePerPuff: $("pricePerPuff"),
    currency: $("currency"),
    settingsBtn: $("settingsBtn"),
    resetBtn: $("resetBtn"),
    themeToggle: $("themeToggle"),
  };

  /* ---------- Motivation copy ---------- */
  function motivationText(today, goal) {
    if (goal === null) return "Set your starting point in settings — then we'll build your plan.";
    if (goal === 0) return "Your goal today is zero. You've come so far. You don't need it anymore. 🌿";
    if (today === 0) return "A fresh, clean start to the day. Every hour you wait is a small victory.";
    const ratio = today / goal;
    if (ratio <= 0.5) return "Well under your goal — your lungs are thanking you right now.";
    if (ratio <= 0.85) return "On track and in control. Keep this calm momentum going.";
    if (ratio <= 1) return "Right at the edge of your goal. Ride out the next craving — it passes in minutes.";
    if (ratio <= 1.3) return "Just over for today. No guilt — notice the trigger and breathe through the next one.";
    return "Tough day. That's human. Tomorrow's goal resets — you're still on the path down.";
  }

  /* ---------- Render ---------- */
  function render() {
    const tk = todayKey();
    const today = count(tk);
    const goal = goalFor(tk);

    el.todayCount.textContent = today;
    el.dateLabel.textContent = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    el.goalLabel.textContent = goal === null ? "goal: —" : `goal: ${goal}`;
    el.motivation.textContent = motivationText(today, goal);

    // Ring: how much of the goal is "used". Full ring = at goal. Over = pulsing red-ish.
    let frac = 0, over = false;
    if (goal === null) frac = 0;
    else if (goal === 0) { frac = today === 0 ? 1 : 1; over = today > 0; }
    else { frac = Math.min(today / goal, 1); over = today > goal; }
    el.ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - frac));
    el.ring.style.stroke = over ? "var(--danger)" : "url(#ringGrad)";

    // Goal progress line
    if (goal === null) {
      el.goalProgress.textContent = "Set your starting point in settings to begin your taper plan.";
    } else if (goal === 0) {
      el.goalProgress.textContent = today === 0 ? "Zero today. This is what free looks like." : `${today} today · your goal is now zero — you're nearly there.`;
    } else {
      const left = goal - today;
      el.goalProgress.textContent = left >= 0
        ? `${left} puff${left === 1 ? "" : "s"} left within today's goal of ${goal}.`
        : `${Math.abs(left)} over today's goal of ${goal}. Reset comes tomorrow.`;
    }

    renderStats(tk);
    renderChart();
    renderMilestones(tk);
    save();
  }

  function renderStats(tk) {
    const today = count(tk);
    const yk = addDays(tk, -1);
    const yesterday = count(yk);

    // vs yesterday
    if (!state.startDate) {
      el.vsYesterday.textContent = "—";
    } else if (yesterday === 0 && today === 0) {
      el.vsYesterday.textContent = "0";
    } else {
      const diff = today - yesterday;
      el.vsYesterday.textContent = (diff > 0 ? "+" : "") + diff;
      el.vsYesterday.style.color = diff <= 0 ? "var(--success)" : "var(--amber)";
    }

    // 7-day average (logged days within last 7)
    const last7 = [];
    for (let i = 0; i < 7; i++) last7.push(count(addDays(tk, -i)));
    const loggedDays = loggedKeys();
    const avg = loggedDays.length ? Math.round(last7.reduce((a, b) => a + b, 0) / 7) : 0;
    el.avg7.textContent = loggedDays.length ? avg : "—";

    // lowest logged day
    if (loggedDays.length) {
      const min = Math.min(...loggedDays.map((k) => state.logs[k]));
      el.bestDay.textContent = min;
    } else el.bestDay.textContent = "—";

    // money saved: (baseline - actual) summed over logged days, never negative per day
    if (state.baseline && loggedDays.length) {
      let savedPuffs = 0;
      loggedDays.forEach((k) => { savedPuffs += Math.max(0, state.baseline - state.logs[k]); });
      const money = savedPuffs * state.pricePerPuff;
      el.moneySaved.textContent = `${state.currency}${money.toFixed(money < 100 ? 2 : 0)}`;
    } else el.moneySaved.textContent = "—";

    // streak: consecutive days (ending today or yesterday) where actual <= goal
    el.streak.textContent = state.startDate ? computeStreak(tk) : "—";

    // total reduction vs baseline using last 7-day avg
    if (state.baseline && loggedDays.length) {
      const recentAvg = last7.reduce((a, b) => a + b, 0) / 7;
      const pct = Math.round((1 - recentAvg / state.baseline) * 100);
      el.reduction.textContent = `${Math.max(0, pct)}%`;
    } else el.reduction.textContent = "—";
  }

  function loggedKeys() {
    return Object.keys(state.logs).filter((k) => state.logs[k] >= 0);
  }

  function computeStreak(tk) {
    let streak = 0;
    // start from today if logged & on goal, else from yesterday
    let cursor = tk;
    if (!(tk in state.logs) || count(tk) > (goalFor(tk) ?? Infinity)) {
      // today not yet on-goal; count up to yesterday
      cursor = addDays(tk, -1);
    }
    while (true) {
      if (!state.startDate || daysBetween(state.startDate, cursor) < 0) break;
      const g = goalFor(cursor);
      const has = cursor in state.logs;
      if (has && count(cursor) <= g) { streak++; cursor = addDays(cursor, -1); }
      else break;
    }
    return streak;
  }

  /* ---------- Chart ---------- */
  function renderChart() {
    const logged = loggedKeys();
    if (!logged.length) {
      el.chart.innerHTML = "";
      el.chartEmpty.style.display = "block";
      return;
    }
    el.chartEmpty.style.display = "none";

    const DAYS = 30;
    const tk = todayKey();
    const days = [];
    for (let i = DAYS - 1; i >= 0; i--) {
      const k = addDays(tk, -i);
      days.push({ k, count: count(k), goal: goalFor(k), logged: k in state.logs });
    }

    const W = 760, H = 240, padL = 28, padR = 12, padT = 16, padB = 28;
    const innerW = W - padL - padR, innerH = H - padT - padB;
    const maxVal = Math.max(state.baseline || 0, ...days.map((d) => Math.max(d.count, d.goal || 0)), 5);
    const x = (i) => padL + (innerW / DAYS) * (i + 0.5);
    const y = (v) => padT + innerH * (1 - v / maxVal);
    const barW = Math.max(4, (innerW / DAYS) * 0.6);

    // goal line points (only where goal defined)
    const goalPts = days.map((d, i) => (d.goal === null ? null : `${x(i)},${y(d.goal)}`)).filter(Boolean);

    // gridlines
    const gridVals = [0, Math.round(maxVal / 2), maxVal];
    const grid = gridVals.map((v) =>
      `<line x1="${padL}" y1="${y(v)}" x2="${W - padR}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/>` +
      `<text x="${padL - 6}" y="${y(v) + 4}" text-anchor="end" font-size="10" fill="var(--muted)">${v}</text>`
    ).join("");

    const bars = days.map((d, i) => {
      if (!d.logged) return "";
      const bx = x(i) - barW / 2;
      const by = y(d.count);
      const bh = Math.max(2, padT + innerH - by);
      const over = d.goal !== null && d.count > d.goal;
      const fill = over ? "var(--amber)" : "url(#barGrad)";
      return `<g class="bar"><title>${formatShort(d.k)}: ${d.count} puffs${d.goal !== null ? ` (goal ${d.goal})` : ""}</title>` +
        `<rect class="bar-rect" x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="${fill}"/></g>`;
    }).join("");

    const goalLine = goalPts.length > 1
      ? `<polyline points="${goalPts.join(" ")}" fill="none" stroke="var(--success)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="2 6"/>`
      : "";

    // x labels: show ~5 evenly spaced
    const labelStep = Math.ceil(DAYS / 6);
    const labels = days.map((d, i) =>
      i % labelStep === 0
        ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="var(--muted)">${formatTick(d.k)}</text>`
        : ""
    ).join("");

    el.chart.innerHTML =
      `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily puffs over the last 30 days versus your tapering goal">` +
        `<defs><linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">` +
          `<stop offset="0%" stop-color="#8B5CF6"/><stop offset="100%" stop-color="#6D28D9"/>` +
        `</linearGradient></defs>` +
        grid + bars + goalLine + labels +
      `</svg>`;
  }

  function formatShort(k) {
    const [y, m, d] = k.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  function formatTick(k) {
    const [y, m, d] = k.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "numeric", day: "numeric" });
  }

  /* ---------- Milestones ---------- */
  function renderMilestones(tk) {
    const logged = loggedKeys();
    const totalSavedPuffs = state.baseline
      ? logged.reduce((s, k) => s + Math.max(0, state.baseline - state.logs[k]), 0) : 0;
    const streak = state.startDate ? computeStreak(tk) : 0;
    const hasZero = logged.some((k) => state.logs[k] === 0);
    const recentAvg = (() => {
      if (!logged.length) return Infinity;
      let s = 0; for (let i = 0; i < 7; i++) s += count(addDays(tk, -i));
      return s / 7;
    })();
    const halfway = state.baseline && recentAvg <= state.baseline / 2;

    const list = [
      { done: logged.length >= 1, title: "First log", desc: "You started tracking. That's step one." },
      { done: streak >= 3, title: "3-day streak", desc: "Three days within your goal." },
      { done: streak >= 7, title: "One clean week", desc: "Seven days on track." },
      { done: halfway, title: "Halfway down", desc: "Cut your habit in half." },
      { done: totalSavedPuffs >= 100, title: "100 puffs avoided", desc: "Breaths you took back." },
      { done: hasZero, title: "A zero day", desc: "A full day, vape-free." },
    ];

    el.milestones.innerHTML = list.map((m) =>
      `<li class="ms ${m.done ? "done" : ""}">` +
        `<span class="ms-badge">${m.done ? checkSvg() : lockSvg()}</span>` +
        `<div><p class="ms-title">${m.title}</p><p class="ms-desc">${m.desc}</p></div>` +
      `</li>`
    ).join("");
  }
  const checkSvg = () => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`;
  const lockSvg = () => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;

  /* ---------- Actions ---------- */
  function ensureStarted() {
    if (!state.startDate) {
      state.startDate = todayKey();
      if (!state.baseline) state.baseline = 20; // sensible default until user sets it
    }
  }

  function logPuffs(n) {
    ensureStarted();
    const tk = todayKey();
    state.logs[tk] = count(tk) + n;
    render();
    if (n >= 3) toast(`Logged ${n} puffs. Stay honest — it's how you win.`);
  }
  function undoPuff() {
    const tk = todayKey();
    if (count(tk) > 0) {
      state.logs[tk] = count(tk) - 1;
      render();
    }
  }

  /* ---------- Toast ---------- */
  let toastTimer;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove("show"), 2600);
  }

  /* ---------- Celebrate ---------- */
  function celebrate(originEl) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = originEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const colors = ["#8B5CF6", "#10B981", "#C4B5FD", "#F59E0B"];
    for (let i = 0; i < 18; i++) {
      const s = document.createElement("div");
      s.className = "spark";
      s.style.left = cx + "px";
      s.style.top = cy + "px";
      s.style.background = colors[i % colors.length];
      document.body.appendChild(s);
      const angle = Math.random() * Math.PI * 2;
      const dist = 60 + Math.random() * 90;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist - 30;
      s.animate(
        [
          { transform: "translate(0,0) scale(1)", opacity: 1 },
          { transform: `translate(${dx}px, ${dy}px) scale(0)`, opacity: 0 },
        ],
        { duration: 750 + Math.random() * 400, easing: "cubic-bezier(.22,1,.36,1)" }
      ).onfinish = () => s.remove();
    }
  }

  /* ---------- Settings modal ---------- */
  function openSettings() {
    el.baseline.value = state.baseline || "";
    el.taperDays.value = state.taperDays;
    el.pricePerPuff.value = state.pricePerPuff;
    el.currency.value = state.currency;
    el.modal.hidden = false;
  }
  function closeSettings() { el.modal.hidden = true; }

  /* ---------- Theme ---------- */
  function applyTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    state.theme = t;
  }

  /* ---------- Wire up ---------- */
  function init() {
    applyTheme(state.theme || "light");

    el.logBtn.addEventListener("click", () => { logPuffs(1); celebrate(el.logBtn); });
    el.undoBtn.addEventListener("click", undoPuff);
    document.querySelectorAll(".chip[data-add]").forEach((b) =>
      b.addEventListener("click", () => logPuffs(parseInt(b.dataset.add, 10)))
    );

    el.settingsBtn.addEventListener("click", openSettings);
    el.modal.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", closeSettings));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !el.modal.hidden) closeSettings(); });

    el.form.addEventListener("submit", (e) => {
      e.preventDefault();
      const baseline = parseInt(el.baseline.value, 10);
      const taper = parseInt(el.taperDays.value, 10);
      if (!baseline || baseline < 1) return;
      const firstTime = !state.startDate;
      state.baseline = baseline;
      state.taperDays = taper || 30;
      state.pricePerPuff = parseFloat(el.pricePerPuff.value) || 0;
      state.currency = (el.currency.value || "$").trim().slice(0, 3) || "$";
      if (firstTime) state.startDate = todayKey();
      closeSettings();
      render();
      toast("Plan saved. Your taper goal is live.");
    });

    el.resetBtn.addEventListener("click", () => {
      if (confirm("Reset all data? This clears your history and plan on this device.")) {
        const theme = state.theme;
        state = { ...DEFAULTS, theme };
        localStorage.removeItem(STORAGE_KEY);
        closeSettings();
        render();
        toast("Fresh start. Whenever you're ready.");
      }
    });

    el.themeToggle.addEventListener("click", () => {
      applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
      save();
    });

    // First-run: open settings to capture baseline
    if (!state.startDate) {
      render();
      setTimeout(openSettings, 400);
    } else {
      render();
    }

    // Re-render at midnight so "today" rolls over if the tab stays open
    scheduleMidnight();
  }

  function scheduleMidnight() {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
    setTimeout(() => { render(); scheduleMidnight(); }, midnight - now);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
