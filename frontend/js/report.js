/**
 * Electricity Consumption Monitor - Reports
 * Audit certificate preview, CSV and JSON downloads, and print / save-as-PDF.
 */

const Report = {
  init() {
    document.getElementById("rp-csv-appliances").addEventListener("click", () => this.downloadAppliancesCsv());
    document.getElementById("rp-csv-history").addEventListener("click", () => this.downloadHistoryCsv());
    document.getElementById("rp-json").addEventListener("click", () => this.downloadJson());
    document.getElementById("rp-print").addEventListener("click", () => window.print());
  },

  render(state) {
    const audit = state.audit;
    const empty = !audit || (audit.appliances || []).length === 0;
    document.querySelector('[data-empty-for="reports"]').hidden = !empty;
    document.querySelector("#page-reports .reports-content").hidden = empty;
    if (empty) return;
    document.getElementById("rp-certificate").innerHTML = this.certificateHtml(audit, state.detective || {});
  },

  certificateHtml(audit, dc) {
    const h = audit.household;
    const s = audit.summary;
    const cur = h.currency_symbol || "₹";
    const dateStr = new Date().toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" });
    const recs = (dc.recommendations || []).slice(0, 5);
    const culprits = (dc.top_culprits || []).slice(0, 3);

    const applianceRows = audit.appliances
      .map(
        (a, i) => `<tr>
          <td>${i + 1}</td>
          <td><strong>${App.esc(a.name)}</strong></td>
          <td class="cat-cap">${App.esc(a.category)}</td>
          <td class="num">${App.fmt(a.power_watts, 0)} W × ${a.quantity}</td>
          <td class="num">${App.fmt(a.daily_hours, 1)} h</td>
          <td class="num">${App.fmt(a.total_daily_kwh, 3)}</td>
          <td class="num">${App.fmt(a.monthly_kwh, 1)}</td>
          <td class="num">${cur}${App.fmt(a.monthly_cost, 2)}</td>
        </tr>`
      )
      .join("");

    return `
      <div class="report-paper">
        <div class="report-banner">
          <div>
            <span class="eyebrow">Household electricity audit</span>
            <h2>${App.esc(h.household_name)}</h2>
            <p>Generated ${dateStr} · ${App.esc(h.dwelling_type.replace(/_/g, " "))} · ${s.appliance_count} appliance(s) · ${h.occupants} person(s)</p>
          </div>
          <div class="report-grade">
            <span>Efficiency grade</span>
            <strong>${App.esc(dc.efficiency_grade || "—")}</strong>
          </div>
        </div>

        <div class="report-verdict">
          <h4>Verdict</h4>
          <p>${App.esc(dc.detective_verdict || "Verdict pending.")}</p>
        </div>

        <div class="report-kpis">
          <div><span>Daily consumption</span><strong>${App.fmt(s.total_daily_kwh, 2)} kWh</strong></div>
          <div><span>Per person / day</span><strong>${App.fmt(s.daily_kwh_per_capita, 2)} kWh</strong></div>
          <div><span>Monthly bill</span><strong>${cur}${App.fmt(s.total_monthly_cost, 2)}</strong></div>
          <div><span>CO₂e / month</span><strong>${App.fmt(s.total_monthly_carbon_kg, 1)} kg</strong></div>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>#</th><th>Appliance</th><th>Category</th><th class="num">Power × qty</th><th class="num">Hours</th><th class="num">kWh/day</th><th class="num">kWh/mo</th><th class="num">Cost/mo</th></tr>
            </thead>
            <tbody>${applianceRows}</tbody>
          </table>
        </div>

        ${culprits.length ? `
        <div>
          <h4 style="margin-bottom:0.5rem">Largest consumers</h4>
          <ol class="report-list">
            ${culprits.map((c) => `<li><strong>${App.esc(c.name)}</strong> uses ${App.fmt(c.daily_kwh, 2)} kWh/day (${App.fmt(c.share_of_household_pct, 1)}% of the household).<small>Estimated monthly cost ${cur}${App.fmt(c.monthly_cost, 2)}.</small></li>`).join("")}
          </ol>
        </div>` : ""}

        ${recs.length ? `
        <div>
          <h4 style="margin-bottom:0.5rem">Action plan</h4>
          <ol class="report-list">
            ${recs.map((r) => `<li><strong>${App.esc(r.action_title)}</strong> (${App.esc(r.impact_tier)})<small>${App.esc(r.description)} Estimated saving ${cur}${App.fmt(r.estimated_monthly_cost_savings, 2)}/mo (${App.fmt(r.estimated_monthly_kwh_savings, 1)} kWh).</small></li>`).join("")}
          </ol>
        </div>` : ""}

        <p class="form-hint">Figures are estimates from the appliances you entered. Carbon uses the ${App.esc(h.grid_region_name || h.grid_region)} factor of ${App.fmt(h.emission_factor_kg_per_kwh, 3)} kg CO₂e/kWh. No smart meter data is used in this report.</p>
      </div>`;
  },

  downloadAppliancesCsv() {
    if (!App.state.audit || !App.state.audit.appliances.length) {
      App.toast("Add appliances before downloading this report.", "warning");
      return;
    }
    const cur = App.state.audit.household.currency_symbol || "₹";
    const rows = [
      ["Appliance", "Category", "Quantity", "Power (W)", "Standby (W)", "Hours per day", "Daily kWh", "Monthly kWh", "Annual kWh", `Monthly cost (${cur})`, "Monthly CO2e (kg)"],
      ...App.state.audit.appliances.map((a) => [
        a.name, a.category, a.quantity, a.power_watts, a.standby_watts, a.daily_hours,
        a.total_daily_kwh.toFixed(3), a.monthly_kwh.toFixed(2), a.annual_kwh.toFixed(2),
        a.monthly_cost.toFixed(2), a.monthly_carbon_kg.toFixed(3)
      ])
    ];
    App.download(`appliance-breakdown-${App.todayKey()}.csv`, "text/csv;charset=utf-8", App.csv(rows));
    App.toast("Appliance breakdown downloaded.", "success");
  },

  downloadHistoryCsv() {
    if (!App.state.audit || !App.state.audit.appliances.length) {
      App.toast("Add appliances before downloading history.", "warning");
      return;
    }
    const days = parseInt(document.getElementById("rp-range").value, 10) || 30;
    const audit = App.state.audit;
    const series = DemoData.dailySeries({
      dailyKwh: audit.summary.total_daily_kwh,
      days,
      householdId: audit.household.id,
      emissionFactor: audit.household.emission_factor_kg_per_kwh,
      tariff: audit.household.tariff_rate
    });
    const rows = [
      ["Date", "Weekday", "kWh", `Cost (${audit.household.currency_symbol || "₹"})`, "CO2e (kg)"],
      ...series.map((p) => [p.key, p.weekday, p.kwh.toFixed(3), p.cost.toFixed(2), p.carbon.toFixed(3)])
    ];
    App.download(`consumption-history-demo-${App.todayKey()}.csv`, "text/csv;charset=utf-8", App.csv(rows, "DEMO DATA: generated from your current daily estimate, not from a meter."));
    App.toast("History downloaded (demo data).", "success");
  },

  downloadJson() {
    if (!App.state.audit) {
      App.toast("Nothing to export yet.", "warning");
      return;
    }
    const payload = {
      exported_at: new Date().toISOString(),
      app: "Electricity Consumption Monitor",
      note: "Estimates from declared appliances. No smart meter data is included.",
      household: App.state.audit.household,
      summary: App.state.audit.summary,
      locality_comparison: App.state.audit.locality_comparison,
      environmental_safety: App.state.audit.environmental_safety,
      appliances: App.state.audit.appliances,
      category_breakdown: App.state.audit.category_breakdown,
      detective_case: App.state.detective || null
    };
    App.download(`energy-audit-${App.todayKey()}.json`, "application/json;charset=utf-8", JSON.stringify(payload, null, 2));
    App.toast("Full audit downloaded as JSON.", "success");
  }
};
