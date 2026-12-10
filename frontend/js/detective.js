/**
 * Electricity Consumption Monitor - Energy Saving Tips
 * Efficiency verdict, standby ("vampire") drain alerts, ranked recommendations and the what-if simulator.
 * All figures come from the audit and detective APIs.
 */

const Detective = {
  simulatedMods: {},
  debounceTimer: null,

  init() {
    document.getElementById("tp-sim-reset").addEventListener("click", () => {
      this.setupSimulator(App.state.audit ? App.state.audit.appliances : []);
      App.toast("Simulator reset to your current baseline.", "info");
    });
  },

  render(state) {
    const audit = state.audit;
    const empty = !audit || (audit.appliances || []).length === 0;
    document.querySelector('[data-empty-for="tips"]').hidden = !empty;
    document.querySelector("#page-tips .tips-content").hidden = empty;
    if (empty) return;

    const s = audit.summary;
    const cur = audit.household.currency_symbol || "₹";
    const dc = state.detective || {};

    this.renderVerdict(dc, s);
    this.renderVampires(dc.vampire_drains || [], cur);
    this.renderRecommendations(dc.recommendations || [], cur);
    this.setupSimulator(audit.appliances);
  },

  renderVerdict(dc, s) {
    const banner = document.getElementById("tp-verdict");
    const color = String(dc.rating_color || "green").toLowerCase();
    banner.classList.remove("grade-amber", "grade-rose", "grade-gray");
    if (/red|rose/.test(color)) banner.classList.add("grade-rose");
    else if (/amber|yellow|orange/.test(color)) banner.classList.add("grade-amber");
    else if (/gray|grey/.test(color)) banner.classList.add("grade-gray");

    document.getElementById("tp-grade").textContent = dc.efficiency_grade || "Assessment pending";
    document.getElementById("tp-verdict-text").textContent = dc.detective_verdict || "Log appliances to get your efficiency verdict.";
    document.getElementById("tp-pc").textContent = `${App.fmt(s.daily_kwh_per_capita, 2)} kWh`;
    document.getElementById("tp-standby").textContent = `${App.fmt(s.vampire_share_pct, 1)}%`;
  },

  renderVampires(drains, cur) {
    const box = document.getElementById("tp-vampire");
    if (!drains.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const annual = drains.reduce((a, v) => a + (Number(v.annual_standby_cost) || 0), 0);
    const top = drains[0];
    document.getElementById("tp-vampire-title").textContent = `Standby drain alert: ${drains.length} phantom load${drains.length > 1 ? "s" : ""} detected`;
    document.getElementById("tp-vampire-desc").innerHTML =
      `Standby drains cost about <strong>${cur}${App.fmt(annual, 0)} a year</strong>. ` +
      `The biggest is <strong>${App.esc(top.name)}</strong> (${App.fmt(top.standby_watts, 1)} W while idle for ${App.fmt(top.idle_hours, 1)} h a day).`;
  },

  renderRecommendations(recs, cur) {
    const container = document.getElementById("tp-recs");
    const zero = document.getElementById("tp-recs-zero");
    document.getElementById("tp-recs-count").textContent = recs.length;
    if (!recs.length) {
      container.innerHTML = "";
      zero.hidden = false;
      return;
    }
    zero.hidden = true;
    container.innerHTML = recs
      .map((r) => {
        const tier = String(r.impact_tier || "Low").toLowerCase();
        const tierClass = tier.includes("high") ? "tier-high" : tier.includes("medium") ? "tier-medium" : "";
        return `
          <article class="rec-card">
            <div>
              <div class="rec-head">
                <span class="rec-tier ${tierClass}">${App.esc(r.impact_tier)}</span>
                <span class="rec-difficulty">${App.esc(r.difficulty)}</span>
              </div>
              <h4 class="rec-title">${App.esc(r.action_title)}</h4>
              <p class="rec-desc">${App.esc(r.description)}</p>
            </div>
            <div>
              <div class="rec-saving">
                <span>Estimated monthly savings</span>
                <strong>${cur}${App.fmt(r.estimated_monthly_cost_savings, 2)}</strong>
                <small>${App.fmt(r.estimated_monthly_kwh_savings, 1)} kWh / month</small>
              </div>
              <p class="rec-disclaimer">${App.esc(r.disclaimer || "")}</p>
            </div>
          </article>`;
      })
      .join("");
  },

  setupSimulator(appliances) {
    const controls = document.getElementById("tp-sim-controls");
    if (!appliances || !appliances.length) {
      controls.innerHTML = `<div class="empty-inline">Log appliances to use the what-if simulator.</div>`;
      document.getElementById("tp-sim-body").innerHTML = "";
      return;
    }

    this.simulatedMods = {};
    controls.innerHTML = appliances
      .map((a) => {
        this.simulatedMods[a.id] = { id: a.id, daily_hours: a.daily_hours, standby_watts: a.standby_watts };
        const standbyMax = Math.max(20, a.standby_watts * 2);
        return `
          <div class="sim-item">
            <div class="sim-item-head">
              <span>${App.esc(a.name)} · ${App.fmt(a.power_watts, 0)} W</span>
              <span>${App.esc(a.category)}</span>
            </div>
            <label class="sim-row-label" for="sim-h-${a.id}"><span>Daily operating hours</span><strong id="sim-h-val-${a.id}">${App.fmt(a.daily_hours, 1)} h</strong></label>
            <input type="range" id="sim-h-${a.id}" min="0" max="24" step="0.5" value="${a.daily_hours}" data-sim-hours="${a.id}">
            ${
              a.standby_watts > 0
                ? `<label class="sim-row-label" for="sim-s-${a.id}"><span>Standby draw</span><strong id="sim-s-val-${a.id}">${App.fmt(a.standby_watts, 1)} W</strong></label>
                   <input type="range" id="sim-s-${a.id}" min="0" max="${standbyMax}" step="0.5" value="${a.standby_watts}" data-sim-standby="${a.id}">`
                : ""
            }
          </div>`;
      })
      .join("");

    controls.querySelectorAll("input[type=range]").forEach((input) => {
      input.addEventListener("input", () => this.handleSlider(input));
    });
    this.runSimulation();
  },

  handleSlider(input) {
    const hoursId = input.dataset.simHours;
    const standbyId = input.dataset.simStandby;
    if (hoursId) {
      this.simulatedMods[hoursId].daily_hours = parseFloat(input.value);
      document.getElementById(`sim-h-val-${hoursId}`).textContent = `${App.fmt(parseFloat(input.value), 1)} h`;
    }
    if (standbyId) {
      this.simulatedMods[standbyId].standby_watts = parseFloat(input.value);
      document.getElementById(`sim-s-val-${standbyId}`).textContent = `${App.fmt(parseFloat(input.value), 1)} W`;
    }
    clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => this.runSimulation(), 120);
  },

  async runSimulation() {
    const mods = Object.values(this.simulatedMods);
    if (!mods.length) return;
    try {
      const res = await API.simulateScenario(mods);
      this.renderSimulation(res.simulation);
    } catch (err) {
      App.toast("Simulation could not be calculated. Try again.", "error");
    }
  },

  renderSimulation(sim) {
    if (!sim) return;
    const cur = (App.state.audit && App.state.audit.household.currency_symbol) || "₹";
    const sv = sim.estimated_savings;
    const base = sim.baseline;
    const after = sim.simulated;

    const pctEl = document.getElementById("tp-sim-pct");
    pctEl.textContent = `${App.fmt(sv.reduction_percentage, 1)}%`;
    pctEl.className = sv.reduction_percentage > 0 ? "delta-good" : sv.reduction_percentage < 0 ? "delta-bad" : "";
    document.getElementById("tp-sim-cost").textContent = `${cur}${App.fmt(sv.saved_monthly_cost, 2)}`;
    document.getElementById("tp-sim-kwh").textContent = `${App.fmt(sv.saved_monthly_kwh, 1)} kWh`;
    document.getElementById("tp-sim-carbon").textContent = `${App.fmt(sv.saved_monthly_carbon_kg, 1)} kg`;

    const row = (label, b, a, delta, unit, money) => {
      const pre = money ? cur : "";
      const cls = delta > 0 ? "delta-good" : delta < 0 ? "delta-bad" : "";
      return `<tr>
        <td>${label}</td>
        <td class="num">${pre}${App.fmt(b, money ? 2 : 1)}${unit}</td>
        <td class="num">${pre}${App.fmt(a, money ? 2 : 1)}${unit}</td>
        <td class="num ${cls}">${delta > 0 ? "−" : delta < 0 ? "+" : ""}${pre}${App.fmt(Math.abs(delta), money ? 2 : 1)}${unit}</td>
      </tr>`;
    };
    document.getElementById("tp-sim-body").innerHTML =
      row("Monthly consumption", base.total_monthly_kwh, after.total_monthly_kwh, sv.saved_monthly_kwh, " kWh", false) +
      row("Estimated monthly bill", base.total_monthly_cost, after.total_monthly_cost, sv.saved_monthly_cost, "", true) +
      row("Scope 2 carbon", base.total_monthly_carbon_kg, after.total_monthly_carbon_kg, sv.saved_monthly_carbon_kg, " kg", false);
  }
};
