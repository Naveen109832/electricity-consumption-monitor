/**
 * Electricity Consumption Monitor - Application Coordinator
 * Routing (hash-based, so refresh and back/forward work), landing vs app shell, theme and motion
 * preferences, toasts, inline validation, animated numbers and file downloads.
 */

const App = {
  ROUTES: ["dashboard", "appliances", "live", "analytics", "history", "bill", "tips", "reports", "settings"],
  META: {
    dashboard: ["Dashboard", "Overview of your household electricity use"],
    appliances: ["Appliances", "Add and manage the appliances in your home"],
    live: ["Live Monitoring", "Current power usage, refreshed every 2 seconds (demo feed)"],
    analytics: ["Analytics", "Daily, weekly and monthly consumption reports"],
    history: ["Energy History", "Day-by-day consumption records"],
    bill: ["Bill Estimator", "Estimate your electricity bill from units and tariff"],
    tips: ["Energy Saving Tips", "Ranked actions, standby alerts and what-if simulation"],
    reports: ["Reports", "Download consumption reports and your audit certificate"],
    settings: ["Settings", "Profile, household details and preferences"]
  },

  state: { audit: null, detective: null },
  loggedIn: false,
  currentRoute: null,
  theme: "dark",
  reduceMotion: false,

  get pages() {
    return {
      dashboard: Dashboard,
      appliances: Appliances,
      live: Live,
      analytics: Analytics,
      history: History,
      bill: Bill,
      tips: Detective,
      reports: Report,
      settings: Household
    };
  },

  async init() {
    this.loadPreferences();
    this.bindGlobal();

    Auth.init();
    Appliances.init();
    Live.init();
    Analytics.init();
    History.init();
    Bill.init();
    Detective.init();
    Report.init();
    Household.init();

    window.addEventListener("hashchange", () => this.route());

    const hasSession = await Auth.checkExistingSession();
    if (hasSession) {
      await this.enterApp(this.routeFromHash() || "dashboard");
    } else {
      this.showLanding();
    }
  },

  // ----- Preferences ---------------------------------------------------
  loadPreferences() {
    let storedTheme = null;
    let storedMotion = null;
    try {
      storedTheme = localStorage.getItem("ecm_theme");
      storedMotion = localStorage.getItem("ecm_reduce_motion");
    } catch (e) { /* storage unavailable */ }
    this.setTheme(storedTheme === "light" ? "light" : "dark", false);
    const systemReduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.setReduceMotion(storedMotion === null ? systemReduce : storedMotion === "true", false);
  },

  setTheme(theme, persist = true) {
    this.theme = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", this.theme);
    const toggle = document.getElementById("theme-toggle");
    toggle.setAttribute("aria-label", this.theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
    toggle.title = toggle.getAttribute("aria-label");
    if (persist) {
      try { localStorage.setItem("ecm_theme", this.theme); } catch (e) { /* ignore */ }
    }
    if (typeof Household !== "undefined") Household.syncThemeButtons();
  },

  setReduceMotion(on, persist = true) {
    this.reduceMotion = !!on;
    document.documentElement.setAttribute("data-reduce-motion", String(this.reduceMotion));
    const box = document.getElementById("st-reduce-motion");
    if (box) box.checked = this.reduceMotion;
    if (persist) {
      try { localStorage.setItem("ecm_reduce_motion", String(this.reduceMotion)); } catch (e) { /* ignore */ }
    }
  },

  // ----- Screens -------------------------------------------------------
  showLanding() {
    this.loggedIn = false;
    this.currentRoute = null;
    document.getElementById("landing-page").hidden = false;
    document.getElementById("auth-screen").hidden = true;
    document.getElementById("app-shell").hidden = true;
    document.title = "Electricity Consumption Monitor";
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    window.scrollTo({ top: 0 });
  },

  openAuth(mode) {
    document.getElementById("landing-page").hidden = true;
    document.getElementById("auth-screen").hidden = false;
    document.getElementById("app-shell").hidden = true;
    Auth.setMode(mode === "register" ? "register" : "login");
    window.scrollTo({ top: 0 });
    const first = document.querySelector(mode === "register" ? "#reg-name" : "#login-email");
    if (first) setTimeout(() => first.focus(), 50);
  },

  showAppShell() {
    document.getElementById("landing-page").hidden = true;
    document.getElementById("auth-screen").hidden = true;
    document.getElementById("app-shell").hidden = false;
  },

  /** Called after sign-in or account creation. */
  async enterApp(route = "dashboard") {
    this.loggedIn = true;
    this.showAppShell();
    this.currentRoute = null;
    await this.loadUserData();
    if (this.routeFromHash() === route) {
      this.route();
    } else {
      location.hash = route;
    }
  },

  routeFromHash() {
    const hash = (location.hash || "").replace(/^#\/?/, "");
    return this.ROUTES.includes(hash) ? hash : null;
  },

  navigate(route) {
    if (!this.ROUTES.includes(route)) return;
    if (this.routeFromHash() === route) {
      this.route();
    } else {
      location.hash = route;
    }
  },

  /** Shows the page for the current hash and runs its enter/leave hooks. */
  route() {
    if (!this.loggedIn) return;
    const requested = this.routeFromHash() || "dashboard";
    if (requested === this.currentRoute) return;

    const pages = this.pages;
    const prev = this.currentRoute;
    if (prev && pages[prev] && typeof pages[prev].onLeave === "function") pages[prev].onLeave();

    this.currentRoute = requested;
    document.querySelectorAll(".page").forEach((p) => {
      p.classList.toggle("active", p.dataset.page === requested);
    });
    document.querySelectorAll(".nav-link").forEach((a) => {
      const on = a.dataset.route === requested;
      a.classList.toggle("active", on);
      if (on) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });

    const [title, subtitle] = this.META[requested];
    document.getElementById("page-title").textContent = title;
    document.getElementById("page-subtitle").textContent = subtitle;
    document.title = `${title} · Electricity Consumption Monitor`;

    if (location.hash !== `#${requested}`) history.replaceState(null, "", `#${requested}`);

    const mod = pages[requested];
    if (this.state.audit && typeof mod.render === "function") mod.render(this.state);
    if (typeof mod.onEnter === "function") mod.onEnter();

    this.closeSidebar();
    window.scrollTo({ top: 0, behavior: this.reduceMotion ? "auto" : "smooth" });
  },

  renderAll() {
    const pages = this.pages;
    Object.values(pages).forEach((mod) => {
      if (typeof mod.render === "function") mod.render(this.state);
    });
    if (this.currentRoute && pages[this.currentRoute] && typeof pages[this.currentRoute].onEnter === "function") {
      pages[this.currentRoute].onEnter();
    }
    Auth.updateSidebarProfile();
  },

  async loadUserData() {
    // Show skeleton placeholders in chart areas while the audit loads.
    const bodies = document.querySelectorAll(".chart-body");
    bodies.forEach((el) => el.classList.add("skeleton"));
    try {
      const [summaryRes, caseRes] = await Promise.all([API.getAuditSummary(), API.getDetectiveCase()]);
      this.state.audit = summaryRes.audit;
      this.state.detective = caseRes.detective_case;
      if (this.state.audit && this.state.audit.household) {
        Auth.currentHousehold = this.state.audit.household;
      }
      this.renderAll();
    } catch (err) {
      console.error("Failed to load household data:", err);
      this.toast("Could not load your household data. Please refresh the page.", "error");
    } finally {
      bodies.forEach((el) => el.classList.remove("skeleton"));
    }
  },

  // ----- Sidebar -------------------------------------------------------
  openSidebar() {
    document.getElementById("sidebar").classList.add("open");
    const bd = document.getElementById("sidebar-backdrop");
    bd.hidden = false;
    document.getElementById("menu-toggle").setAttribute("aria-expanded", "true");
  },

  closeSidebar() {
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebar-backdrop").hidden = true;
    document.getElementById("menu-toggle").setAttribute("aria-expanded", "false");
  },

  // ----- Live pill (topbar status) ------------------------------------
  setLivePill(text, kind = "idle") {
    const pill = document.getElementById("live-pill");
    pill.className = `pill ${kind === "demo" ? "pill-amber" : kind === "live" ? "pill-green" : "pill-neutral"}`;
    document.getElementById("live-pill-text").textContent = text;
  },

  // ----- Modals --------------------------------------------------------
  openModal(id) {
    const el = document.getElementById(id);
    el.classList.add("active");
    el.setAttribute("aria-hidden", "false");
  },

  closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove("active");
    el.setAttribute("aria-hidden", "true");
  },

  // ----- Feedback ------------------------------------------------------
  toast(message, type = "info") {
    const container = document.getElementById("toast-container");
    const icon = { success: "i-check", error: "i-alert", warning: "i-alert", info: "i-bolt" }[type] || "i-bolt";
    const el = document.createElement("div");
    el.className = `toast toast-${type}`;
    el.setAttribute("role", type === "error" ? "alert" : "status");
    el.innerHTML = `<svg class="ic"><use href="#${icon}"/></svg><div>${this.esc(message)}</div>`;
    container.appendChild(el);
    while (container.children.length > 4) container.firstElementChild.remove();
    setTimeout(() => {
      el.classList.add("toast-out");
      setTimeout(() => el.remove(), 320);
    }, 4000);
  },

  /**
   * Inline validation. rules: [{ id, ok(value) -> boolean, message }]
   * Shows every failing message, focuses the first invalid field, and returns true only if all pass.
   */
  validate(rules) {
    let valid = true;
    let first = null;
    rules.forEach((rule) => {
      const el = document.getElementById(rule.id);
      if (!el) return;
      const pass = !!rule.ok(el.value);
      el._rule = rule;
      this.setFieldError(el, pass ? "" : rule.message);
      if (!pass) {
        valid = false;
        if (!first) first = el;
      }
    });
    if (first && document.activeElement !== first && !first.closest("[hidden]")) first.focus({ preventScroll: false });
    return valid;
  },

  setFieldError(el, message) {
    el.classList.toggle("is-invalid", !!message);
    el.setAttribute("aria-invalid", String(!!message));
    const slot = document.querySelector(`[data-error-for="${el.id}"]`);
    if (slot) slot.textContent = message;
    if (!el._errBound) {
      el._errBound = true;
      // Clear the message as soon as the value passes its rule; keep it while the value is still invalid.
      const relax = () => {
        if (!el._rule || el._rule.ok(el.value)) this.setFieldError(el, "");
      };
      el.addEventListener("input", relax);
      el.addEventListener("change", relax);
    }
  },

  clearErrors(form) {
    form.querySelectorAll(".is-invalid").forEach((el) => {
      el.classList.remove("is-invalid");
      el.removeAttribute("aria-invalid");
    });
    form.querySelectorAll(".field-error").forEach((el) => (el.textContent = ""));
  },

  // ----- Numbers -------------------------------------------------------
  fmt(value, decimals = 2) {
    const n = Number(value) || 0;
    return n.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  },

  esc(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  },

  /** Animates a number element from its last shown value to `value`. */
  setNumber(el, value, decimals = 2) {
    if (!el) return;
    const target = Number(value) || 0;
    const from = typeof el._v === "number" ? el._v : 0;
    cancelAnimationFrame(el._raf);
    if (this.reduceMotion || Math.abs(target - from) < 1e-9) {
      this.paintNumber(el, target, decimals);
      return;
    }
    const start = performance.now();
    const duration = 900;
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      this.paintNumber(el, from + (target - from) * eased, decimals);
      if (t < 1) el._raf = requestAnimationFrame(step);
      else el._v = target;
    };
    el._raf = requestAnimationFrame(step);
  },

  setNumberInstant(el, value, decimals = 2) {
    if (!el) return;
    cancelAnimationFrame(el._raf);
    this.paintNumber(el, Number(value) || 0, decimals);
  },

  paintNumber(el, value, decimals) {
    el.textContent = this.fmt(value, decimals);
    el._v = value;
  },

  // ----- Files ---------------------------------------------------------
  todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  },

  /** Builds CSV text. Cells beginning with = + - @ are prefixed to block spreadsheet formula injection. */
  csv(rows, note) {
    const cell = (v) => {
      let s = v === null || v === undefined ? "" : String(v);
      if (/^[=+\-@]/.test(s)) s = `'${s}`;
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = rows.map((r) => r.map(cell).join(","));
    if (note) lines.unshift(cell(note));
    return lines.join("\r\n");
  },

  download(filename, mime, text) {
    const bom = mime.startsWith("text/csv") ? "﻿" : "";
    const blob = new Blob([bom + text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  // ----- Global event wiring ------------------------------------------
  bindGlobal() {
    document.getElementById("theme-toggle").addEventListener("click", () => this.setTheme(this.theme === "dark" ? "light" : "dark"));
    document.getElementById("menu-toggle").addEventListener("click", () => this.openSidebar());
    document.getElementById("sidebar-backdrop").addEventListener("click", () => this.closeSidebar());
    document.getElementById("logout-btn").addEventListener("click", () => Auth.handleLogout());

    document.addEventListener("click", (e) => {
      const t = e.target;

      const routeBtn = t.closest("[data-route-link]");
      if (routeBtn) {
        e.preventDefault();
        this.navigate(routeBtn.dataset.routeLink);
        return;
      }

      const authBtn = t.closest("[data-open-auth]");
      if (authBtn) {
        e.preventDefault();
        this.openAuth(authBtn.dataset.openAuth);
        return;
      }

      if (t.closest("[data-open-landing]")) {
        e.preventDefault();
        this.showLanding();
        return;
      }

      const closeBtn = t.closest("[data-close-modal]");
      if (closeBtn) {
        this.closeModal(closeBtn.closest(".modal-overlay").id);
        return;
      }
      if (t.classList && t.classList.contains("modal-overlay")) {
        this.closeModal(t.id);
        return;
      }

      const anchor = t.closest(".landing a[href^='#']");
      if (anchor) {
        const href = anchor.getAttribute("href");
        const target = href.length > 1 ? document.getElementById(href.slice(1)) : null;
        e.preventDefault();
        if (target) target.scrollIntoView({ behavior: this.reduceMotion ? "auto" : "smooth" });
      }
    });

    // Button ripple (skipped when motion is reduced)
    document.addEventListener("pointerdown", (e) => {
      const btn = e.target.closest(".btn");
      if (!btn || btn.disabled || this.reduceMotion) return;
      const rect = btn.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      const span = document.createElement("span");
      span.className = "ripple";
      span.style.width = span.style.height = `${size}px`;
      span.style.left = `${e.clientX - rect.left - size / 2}px`;
      span.style.top = `${e.clientY - rect.top - size / 2}px`;
      btn.appendChild(span);
      span.addEventListener("animationend", () => span.remove());
    });

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      document.querySelectorAll(".modal-overlay.active").forEach((m) => this.closeModal(m.id));
      this.closeSidebar();
    });
  }
};

document.addEventListener("DOMContentLoaded", () => {
  App.init();
});
