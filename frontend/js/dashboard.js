/**
 * Electricity Consumption Monitor - Dashboard and Live Monitoring
 * Dashboard values come from the audit API. Weekly and live series are labeled demo data.
 */

const Dashboard = {
  render(state) {
    const audit = state.audit;
    const empty = !audit || !audit.appliances || audit.appliances.length === 0;
    const content = document.querySelector("#page-dashboard .dash-content");
    document.querySelector('[data-empty-for="dashboard"]').hidden = !empty;
    content.dataset.empty = String(empty);
    if (empty) {
      this.clearStats();
      return;
    }

    const s = audit.summary;
    const h = audit.household;
    const cur = h.currency_symbol || "₹";
    const detective = state.detective || {};
    const recs = detective.recommendations || [];
    const profile = audit.hourly_load_profile || [];
    const nowHour = new Date().getHours();
    const currentKw = profile[nowHour] ? profile[nowHour].load_kw : 0;

    // Stat cards
    App.setNumber(document.getElementById("st-total"), s.total_annual_kwh, 0);
    document.getElementById("st-total-sub").textContent = `${App.fmt(s.total_annual_cost, 0)} ${cur} per year · ${s.appliance_count} appliance(s)`;

    App.setNumber(document.getElementById("st-power"), currentKw, 3);
    document.getElementById("st-power-sub").textContent = `Estimated for ${String(nowHour).padStart(2, "0")}:00`;

    App.setNumber(document.getElementById("st-daily"), s.total_daily_kwh, 2);
    document.getElementById("st-daily-sub").textContent = `${App.fmt(s.daily_kwh_per_capita, 2)} kWh per person`;

    App.setNumber(document.getElementById("st-monthly"), s.total_monthly_kwh, 1);
    document.getElementById("st-monthly-sub").textContent = `${App.fmt(s.monthly_kwh_per_capita, 1)} kWh per person`;

    document.getElementById("st-bill-cur").textContent = cur;
    App.setNumber(document.getElementById("st-bill"), s.total_monthly_cost, 2);
    document.getElementById("st-bill-sub").textContent = `per month at ${cur}${App.fmt(h.tariff_rate, 2)} per kWh`;

    const savingKwh = recs.reduce((acc, r) => acc + (Number(r.estimated_monthly_kwh_savings) || 0), 0);
    const savingPct = s.total_monthly_kwh > 0 ? Math.min(100, (savingKwh / s.total_monthly_kwh) * 100) : 0;
    App.setNumber(document.getElementById("st-saving"), savingPct, 1);
    document.getElementById("st-saving-sub").textContent = `About ${App.fmt(savingKwh, 1)} kWh/mo from ${recs.length} action(s)`;

    App.setNumber(document.getElementById("st-carbon"), s.total_monthly_carbon_kg, 1);
    document.getElementById("st-carbon-sub").textContent = `Grid factor ${App.fmt(h.emission_factor_kg_per_kwh, 3)} kg/kWh`;

    const statusCard = document.querySelector(".status-card");
    statusCard.classList.remove("is-idle", "is-demo");
    statusCard.classList.add("is-demo");
    document.getElementById("st-status").textContent = "Estimate only";
    document.getElementById("st-status-sub").textContent = "No smart meter connected. Figures come from your logged appliances.";
    App.setLivePill("Estimate · no meter connected", "demo");

    // Charts
    Charts.bars(document.getElementById("chart-daily"), {
      labels: profile.map((p) => p.label),
      values: profile.map((p) => p.load_kw),
      decimals: 3,
      unit: " kW",
      highlight: nowHour,
      highlightColor: Charts.CYAN,
      height: 230,
      ariaLabel: "Estimated load by hour of day",
      emptyText: "Log appliances to see the hourly load profile."
    });

    this.renderPeak(profile, nowHour);

    const weekly = DemoData.weeklyComparison({ dailyKwh: s.total_daily_kwh, householdId: h.id });
    Charts.line(document.getElementById("chart-weekly"), {
      labels: weekly.labels,
      series: [
        { name: "This week", values: weekly.thisWeek, color: Charts.CYAN, area: true },
        { name: "Last week", values: weekly.lastWeek, color: Charts.VIOLET, dashed: true }
      ],
      decimals: 2,
      unit: " kWh",
      height: 230,
      ariaLabel: "Weekly consumption comparison (demo data)",
      emptyText: "Log appliances to see weekly comparisons."
    });

    const cats = (s && audit.category_breakdown) || [];
    Charts.donut(document.getElementById("chart-category"), {
      items: cats.map((c) => ({
        label: c.category,
        value: c.monthly_kwh,
        color: Charts.CATEGORY_COLORS[c.category] || Charts.CATEGORY_COLORS.other,
        display: `${App.fmt(c.monthly_kwh, 1)} kWh`
      })),
      centerTop: `${App.fmt(s.total_monthly_kwh, 0)}`,
      centerBottom: "kWh / month",
      format: (v) => `${App.fmt(v, 1)} kWh`,
      emptyText: "No category data yet."
    });
  },

  /** Top five hours by estimated load. */
  renderPeak(profile, nowHour) {
    const container = document.getElementById("chart-peak");
    const top = profile
      .map((p) => ({ hour: p.hour, label: p.label, load: p.load_kw }))
      .filter((p) => p.load > 0)
      .sort((a, b) => b.load - a.load)
      .slice(0, 5);
    const peakCaption = document.getElementById("peak-caption");
    if (top.length) {
      peakCaption.textContent = `Peak at ${top[0].label} (${App.fmt(top[0].load, 3)} kW). Top five hours shown.`;
    } else {
      peakCaption.textContent = "Highest estimated load hours";
    }
    Charts.hbars(container, {
      items: top.map((t) => ({
        label: t.label,
        value: t.load,
        display: `${App.fmt(t.load, 3)} kW`,
        sub: t.hour === nowHour ? "now" : "",
        color: t.hour === nowHour ? Charts.CYAN : Charts.BLUE
      })),
      emptyText: "Log appliances to find your peak hours."
    });
  },

  clearStats() {
    ["st-total", "st-power", "st-daily", "st-monthly", "st-bill", "st-saving", "st-carbon"].forEach((id) => {
      const el = document.getElementById(id);
      el.textContent = "0";
      el._v = 0;
    });
    document.getElementById("st-total-sub").textContent = "Add appliances to begin";
    document.getElementById("st-power-sub").textContent = "Estimated for this hour";
    document.getElementById("st-daily-sub").textContent = "—";
    document.getElementById("st-monthly-sub").textContent = "—";
    document.getElementById("st-bill-sub").textContent = "per month at your tariff";
    document.getElementById("st-saving-sub").textContent = "From recommended actions";
    document.getElementById("st-carbon-sub").textContent = "—";
    const statusCard = document.querySelector(".status-card");
    statusCard.classList.remove("is-demo");
    statusCard.classList.add("is-idle");
    document.getElementById("st-status").textContent = "No data";
    document.getElementById("st-status-sub").textContent = "Add appliances to start estimating.";
    App.setLivePill("Add appliances to start", "idle");
    document.getElementById("chart-daily").innerHTML = "";
    document.getElementById("chart-peak").innerHTML = "";
    document.getElementById("chart-weekly").innerHTML = "";
    document.getElementById("chart-category").innerHTML = "";
    Charts.empty(document.getElementById("chart-daily"), "Log appliances to see the hourly load profile.");
    Charts.empty(document.getElementById("chart-peak"), "Log appliances to find your peak hours.");
    Charts.empty(document.getElementById("chart-weekly"), "Log appliances to see weekly comparisons.");
    Charts.empty(document.getElementById("chart-category"), "No category data yet.");
  }
};

/**
 * Live monitoring. There is no meter feed, so readings are simulated around the modelled hourly load.
 * The feed ticks every 2 seconds only while this page is open.
 */
const Live = {
  BUFFER: 60,
  timer: null,
  paused: false,
  buffer: [],
  baseKw: 0,
  standbyKw: 0,
  hour: -1,

  init() {
    document.getElementById("lv-toggle").addEventListener("click", () => this.togglePause());
  },

  hasAppliances() {
    return !!(App.state.audit && (App.state.audit.appliances || []).length);
  },

  /** Safe to call repeatedly: starts the feed once and refreshes the modelled base load. */
  onEnter() {
    if (!this.hasAppliances()) return;
    this.refreshBase();
    if (this.timer || this.paused) return;
    this.seedBuffer();
    this.start();
  },

  onLeave() {
    this.stop();
    this.paused = false;
  },

  refreshBase() {
    const audit = App.state.audit;
    const profile = audit.hourly_load_profile || [];
    this.hour = new Date().getHours();
    this.baseKw = profile[this.hour] ? profile[this.hour].load_kw : 0;
    this.standbyKw = (audit.appliances || []).reduce((acc, a) => acc + (a.standby_watts * a.quantity) / 1000, 0);
    document.getElementById("lv-hour").textContent = `${String(this.hour).padStart(2, "0")}:00`;
    document.getElementById("lv-base").textContent = `${App.fmt(this.baseKw, 3)} kW`;
    document.getElementById("lv-standby").textContent = `${App.fmt(this.standbyKw, 3)} kW`;
  },

  seedBuffer() {
    const now = Date.now();
    this.buffer = [];
    for (let i = this.BUFFER - 1; i >= 0; i--) {
      const t = new Date(now - i * 2000);
      this.buffer.push({ t, v: this.sample() });
    }
    this.draw();
  },

  sample() {
    const noise = 0.88 + Math.random() * 0.24;
    const standbyNoise = this.standbyKw * (0.9 + Math.random() * 0.2);
    return Math.max(0, this.baseKw * noise + standbyNoise);
  },

  tick() {
    if (!App.state.audit) return;
    if (new Date().getHours() !== this.hour) this.refreshBase();
    this.buffer.push({ t: new Date(), v: this.sample() });
    if (this.buffer.length > this.BUFFER) this.buffer.shift();
    this.draw();
  },

  draw() {
    const last = this.buffer[this.buffer.length - 1];
    if (!last) return;
    App.setNumberInstant(document.getElementById("lv-value"), last.v, 3);
    document.getElementById("lv-last").textContent = last.t.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    Charts.line(document.getElementById("chart-live"), {
      labels: this.buffer.map((b) => b.t.toLocaleTimeString("en-IN", { minute: "2-digit", second: "2-digit" })),
      series: [{ name: "Power (kW)", values: this.buffer.map((b) => b.v), color: Charts.CYAN, area: true }],
      decimals: 3,
      unit: " kW",
      height: 260,
      showLegend: false,
      ariaLabel: "Simulated live power readings (demo data)",
      emptyText: "No modelled load for this hour."
    });
  },

  start() {
    this.stop();
    this.paused = false;
    this.updateToggle();
    this.timer = setInterval(() => this.tick(), 2000);
  },

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  },

  togglePause() {
    this.paused = !this.paused;
    if (this.paused) {
      this.stop();
    } else {
      this.timer = setInterval(() => this.tick(), 2000);
    }
    this.updateToggle();
  },

  updateToggle() {
    const btn = document.getElementById("lv-toggle");
    btn.querySelector("span").textContent = this.paused ? "Resume feed" : "Pause feed";
    btn.querySelector("svg use").setAttribute("href", this.paused ? "#i-play" : "#i-pause");
  },

  render(state) {
    const empty = !state.audit || (state.audit.appliances || []).length === 0;
    document.querySelector('[data-empty-for="live"]').hidden = !empty;
    document.querySelector("#page-live .live-content").hidden = empty;
  }
};
