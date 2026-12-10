/**
 * Electricity Consumption Monitor - Analytics, Energy History and Bill Estimator.
 * Totals and cost splits come from the audit API. Day-by-day and monthly series are demo data.
 */

const Analytics = {
  view: "daily",

  init() {
    document.querySelectorAll("#an-view button").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.view = btn.dataset.view;
        document.querySelectorAll("#an-view button").forEach((b) => {
          const on = b === btn;
          b.classList.toggle("active", on);
          b.setAttribute("aria-selected", String(on));
        });
        this.render(App.state);
      });
    });
    document.getElementById("an-range").addEventListener("change", () => this.render(App.state));
  },

  render(state) {
    const audit = state.audit;
    const empty = !audit || (audit.appliances || []).length === 0;
    document.querySelector('[data-empty-for="analytics"]').hidden = !empty;
    document.querySelector("#page-analytics .analytics-content").hidden = empty;
    if (empty) return;

    const s = audit.summary;
    const h = audit.household;
    const cur = h.currency_symbol || "₹";
    const days = parseInt(document.getElementById("an-range").value, 10) || 30;
    const series = DemoData.dailySeries({
      dailyKwh: s.total_daily_kwh,
      days,
      householdId: h.id,
      emissionFactor: h.emission_factor_kg_per_kwh,
      tariff: h.tariff_rate
    });

    // Trend (daily / weekly / monthly totals for the selected range)
    const trendTitle = document.getElementById("an-trend-title");
    const trendSub = document.getElementById("an-trend-sub");
    let labels;
    let values;
    if (this.view === "daily") {
      trendTitle.textContent = "Daily consumption trend";
      trendSub.textContent = `kWh per day, last ${days} days`;
      labels = series.map((p) => p.label);
      values = series.map((p) => p.kwh);
    } else {
      const groups = DemoData.aggregate(series, this.view);
      trendTitle.textContent = this.view === "weekly" ? "Weekly consumption" : "Monthly consumption (range)";
      trendSub.textContent = this.view === "weekly" ? "kWh per 7-day block in the selected range" : "kWh per calendar month in the selected range";
      labels = groups.map((g) => g.label);
      values = groups.map((g) => g.kwh);
    }
    Charts.bars(document.getElementById("chart-trend"), {
      labels,
      values,
      decimals: this.view === "daily" ? 2 : 1,
      unit: " kWh",
      height: 250,
      highlight: labels.length - 1,
      highlightColor: Charts.GREEN,
      color: Charts.BLUE,
      ariaLabel: "Consumption trend (demo data)",
      emptyText: "No data for this range."
    });

    // Monthly usage, past 12 months (demo)
    const monthly = DemoData.monthly({ monthlyKwh: s.total_monthly_kwh, householdId: h.id });
    Charts.bars(document.getElementById("chart-monthly"), {
      labels: monthly.labels,
      values: monthly.values,
      decimals: 0,
      unit: " kWh",
      height: 230,
      color: Charts.VIOLET,
      ariaLabel: "Monthly usage (demo data)",
      emptyText: "No monthly data yet."
    });

    // Bill analysis by category (real)
    const cats = (audit.category_breakdown || []).filter((c) => c.monthly_cost > 0);
    Charts.hbars(document.getElementById("chart-bill-cats"), {
      items: cats
        .sort((a, b) => b.monthly_cost - a.monthly_cost)
        .map((c) => ({
          label: c.category.charAt(0).toUpperCase() + c.category.slice(1),
          value: c.monthly_cost,
          display: `${cur}${App.fmt(c.monthly_cost, 2)}/mo`,
          sub: `${App.fmt(c.share_pct, 1)}%`,
          color: Charts.CATEGORY_COLORS[c.category] || Charts.CATEGORY_COLORS.other
        })),
      emptyText: "Log appliances to see cost by category."
    });

    // Efficiency comparison, per household per day (real)
    const loc = audit.locality_comparison || {};
    const target = 3.0 * h.occupants;
    const localityAvg = Number(loc.locality_daily_avg_kwh) || 0;
    const areaWord = h.locality_type === "rural" ? "rural" : "urban";
    const items = [
      { label: "Your household", value: s.total_daily_kwh, display: `${App.fmt(s.total_daily_kwh, 2)} kWh/day`, color: Charts.CYAN },
      { label: `Typical ${areaWord} home`, value: localityAvg, display: `${App.fmt(localityAvg, 2)} kWh/day`, color: Charts.BLUE },
      { label: "Sustainable target", value: target, display: `${App.fmt(target, 2)} kWh/day`, color: Charts.GREEN }
    ];
    document.getElementById("eff-caption").textContent =
      `${App.fmt(s.daily_kwh_per_capita, 2)} kWh per person per day. Target is 3.0 kWh per person.`;
    Charts.hbars(document.getElementById("chart-efficiency"), {
      items,
      max: Math.max(...items.map((i) => i.value), 1) * 1.05,
      emptyText: "Log appliances to compare efficiency."
    });

    // Period summary table
    const rows = DemoData.aggregate(series, this.view === "daily" ? "monthly" : this.view);
    const tbody = document.getElementById("an-summary-body");
    if (this.view === "daily") {
      tbody.innerHTML = series
        .slice(-12)
        .reverse()
        .map((p) => this.row(p.label, p.kwh, p.cost, p.carbon, cur))
        .join("");
    } else {
      tbody.innerHTML = rows
        .slice(-12)
        .reverse()
        .map((g) => this.row(g.label, g.kwh, g.cost, g.carbon, cur))
        .join("");
    }
  },

  row(label, kwh, cost, carbon, cur) {
    return `<tr>
      <td>${App.esc(label)}</td>
      <td class="num kwh">${App.fmt(kwh, 2)}</td>
      <td class="num">${cur}${App.fmt(cost, 2)}</td>
      <td class="num">${App.fmt(carbon, 2)}</td>
    </tr>`;
  }
};

const History = {
  init() {
    document.getElementById("hs-range").addEventListener("change", () => this.render(App.state));
    document.getElementById("hs-export").addEventListener("click", () => this.exportCsv());
  },

  series(state) {
    const audit = state.audit;
    const days = parseInt(document.getElementById("hs-range").value, 10) || 30;
    const h = audit.household;
    return DemoData.dailySeries({
      dailyKwh: audit.summary.total_daily_kwh,
      days,
      householdId: h.id,
      emissionFactor: h.emission_factor_kg_per_kwh,
      tariff: h.tariff_rate
    });
  },

  render(state) {
    const audit = state.audit;
    const empty = !audit || (audit.appliances || []).length === 0;
    document.querySelector('[data-empty-for="history"]').hidden = !empty;
    document.querySelector("#page-history .history-content").hidden = empty;
    if (empty) return;

    const cur = audit.household.currency_symbol || "₹";
    const series = this.series(state);
    const total = series.reduce((a, p) => a + p.kwh, 0);
    const cost = series.reduce((a, p) => a + p.cost, 0);
    const carbon = series.reduce((a, p) => a + p.carbon, 0);
    document.getElementById("hs-total").textContent = `${App.fmt(total, 1)} kWh`;
    document.getElementById("hs-avg").textContent = `${App.fmt(total / series.length, 2)} kWh`;
    document.getElementById("hs-cost").textContent = `${cur}${App.fmt(cost, 0)}`;
    document.getElementById("hs-carbon").textContent = `${App.fmt(carbon, 1)} kg`;

    document.getElementById("hs-body").innerHTML = series
      .slice()
      .reverse()
      .map(
        (p) => `<tr>
          <td>${App.esc(p.label)} ${p.date.getFullYear()}</td>
          <td class="muted">${p.weekday}</td>
          <td class="num kwh">${App.fmt(p.kwh, 2)}</td>
          <td class="num">${cur}${App.fmt(p.cost, 2)}</td>
          <td class="num">${App.fmt(p.carbon, 2)}</td>
        </tr>`
      )
      .join("");
  },

  exportCsv() {
    if (!App.state.audit) return;
    const series = this.series(App.state);
    const rows = [
      ["Date", "Weekday", "kWh", "Cost", "CO2e (kg)"],
      ...series.map((p) => [p.key, p.weekday, p.kwh.toFixed(3), p.cost.toFixed(2), p.carbon.toFixed(3)])
    ];
    App.download(`energy-history-demo-${App.todayKey()}.csv`, "text/csv;charset=utf-8", App.csv(rows, "Demo data generated from the current daily estimate"));
    App.toast("History exported as CSV (demo data).", "success");
  }
};

const Bill = {
  dirty: { units: false, tariff: false },

  FIELDS: ["bl-units", "bl-tariff", "bl-fixed", "bl-tax"],

  init() {
    this.FIELDS.forEach((id) => {
      document.getElementById(id).addEventListener("input", () => {
        if (id === "bl-units") this.dirty.units = true;
        if (id === "bl-tariff") this.dirty.tariff = true;
        this.calculate();
      });
    });
    document.getElementById("bill-form").addEventListener("submit", (e) => e.preventDefault());
  },

  render(state) {
    const audit = state.audit;
    const empty = !audit || (audit.appliances || []).length === 0;
    document.querySelector("#page-bill .bill-layout").hidden = false;
    if (!audit) return;
    // Pre-fill from the household unless the user has already typed a value.
    if (!this.dirty.units) document.getElementById("bl-units").value = audit.summary.total_monthly_kwh.toFixed(1);
    if (!this.dirty.tariff) document.getElementById("bl-tariff").value = audit.household.tariff_rate;
    this.calculate(empty);
  },

  calculate(noAppliances = false) {
    const cur = (App.state.audit && App.state.audit.household.currency_symbol) || "₹";
    const valid = App.validate([
      { id: "bl-units", ok: (v) => v !== "" && Number(v) >= 0 && Number(v) <= 100000, message: "Units must be between 0 and 100,000 kWh." },
      { id: "bl-tariff", ok: (v) => v !== "" && Number(v) >= 0 && Number(v) <= 100, message: "Rate must be between 0 and 100 per kWh." },
      { id: "bl-fixed", ok: (v) => v === "" || (Number(v) >= 0 && Number(v) <= 100000), message: "Fixed charge must be between 0 and 100,000." },
      { id: "bl-tax", ok: (v) => v === "" || (Number(v) >= 0 && Number(v) <= 100), message: "Tax must be between 0 and 100%." }
    ]);

    const totalEl = document.getElementById("bl-total");
    if (!valid) {
      totalEl.textContent = "—";
      ["bl-per-day", "bl-effective", "bl-after"].forEach((id) => (document.getElementById(id).textContent = "—"));
      Charts.empty(document.getElementById("chart-bill-breakdown"), "Fix the highlighted inputs to see the estimate.");
      return;
    }

    const units = Number(document.getElementById("bl-units").value) || 0;
    const rate = Number(document.getElementById("bl-tariff").value) || 0;
    const fixed = Number(document.getElementById("bl-fixed").value) || 0;
    const taxPct = Number(document.getElementById("bl-tax").value) || 0;

    const energy = units * rate;
    const tax = (energy + fixed) * (taxPct / 100);
    const total = energy + fixed + tax;

    // Savings from recommended actions, if the audit provides them.
    const recs = (App.state.detective && App.state.detective.recommendations) || [];
    const savingKwh = recs.reduce((a, r) => a + (Number(r.estimated_monthly_kwh_savings) || 0), 0);
    const afterUnits = Math.max(0, units - savingKwh);
    const afterTotal = afterUnits * rate + fixed + (afterUnits * rate + fixed) * (taxPct / 100);

    totalEl.textContent = `${cur}${App.fmt(total, 2)}`;
    document.getElementById("bl-per-day").textContent = `${cur}${App.fmt(total / 30, 2)}`;
    document.getElementById("bl-effective").textContent = units > 0 ? `${cur}${App.fmt(total / units, 2)} / kWh` : "—";
    document.getElementById("bl-after").textContent = savingKwh > 0 ? `${cur}${App.fmt(afterTotal, 2)}` : "No savings data";

    Charts.bars(document.getElementById("chart-bill-breakdown"), {
      labels: ["Energy", "Fixed", "Tax", "Total"],
      values: [energy, fixed, tax, total],
      decimals: 2,
      unit: "",
      height: 230,
      color: Charts.BLUE,
      highlight: 3,
      highlightColor: Charts.GREEN,
      ariaLabel: "Bill breakdown",
      emptyText: noAppliances ? "Log appliances or enter units to estimate." : "Enter values to see the breakdown."
    });
  }
};
