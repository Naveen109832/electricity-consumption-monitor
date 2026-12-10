/**
 * Electricity Consumption Monitor - Settings
 * Profile, household configuration (tariff, locality, carbon grid region), appearance and sign out.
 */

const Household = {
  regions: {},

  init() {
    document.getElementById("household-form").addEventListener("submit", (e) => this.handleSave(e));
    document.getElementById("set-region").addEventListener("change", (e) => this.handleRegionChange(e.target.value));

    document.querySelectorAll("#st-theme button").forEach((btn) => {
      btn.addEventListener("click", () => App.setTheme(btn.dataset.themeSet));
    });
    const motion = document.getElementById("st-reduce-motion");
    motion.checked = App.reduceMotion;
    motion.addEventListener("change", () => App.setReduceMotion(motion.checked));

    document.getElementById("st-logout").addEventListener("click", () => Auth.handleLogout());
  },

  async enter() {
    try {
      const res = await API.getHousehold();
      this.regions = res.available_regions || {};
      this.fillRegions(res.household.grid_region);
    } catch (err) {
      App.toast("Could not load regions. Some settings may be unavailable.", "warning");
    }
  },

  render(state) {
    const user = Auth.currentUser || {};
    document.getElementById("st-profile-name").textContent = user.full_name || "—";
    document.getElementById("st-profile-email").textContent = user.email || "—";
    const audit = state.audit;
    document.getElementById("st-profile-household").textContent = audit ? audit.household.household_name : "—";

    this.syncThemeButtons();
    if (!audit) return;
    const h = audit.household;
    document.getElementById("set-name").value = h.household_name || "";
    document.getElementById("set-dwelling").value = h.dwelling_type || "apartment";
    document.getElementById("set-occupants").value = h.occupants || 3;
    document.getElementById("set-tariff").value = h.tariff_rate || 7.5;
    document.getElementById("set-currency").value = h.currency_symbol || "₹";
    document.getElementById("set-locality").value = h.locality_type || "urban";
    this.fillRegions(h.grid_region);
  },

  onEnter() {
    return this.enter();
  },

  fillRegions(selected) {
    const select = document.getElementById("set-region");
    const keys = Object.keys(this.regions);
    if (!keys.length) return;
    select.innerHTML = keys
      .map((k) => `<option value="${App.esc(k)}">${App.esc(this.regions[k].region_name || k)}</option>`)
      .join("");
    if (selected && this.regions[selected]) select.value = selected;
    this.handleRegionChange(select.value);
  },

  handleRegionChange(key) {
    const info = this.regions[key];
    const note = document.getElementById("set-region-note");
    const custom = document.getElementById("set-custom-wrap");
    custom.hidden = key !== "custom";
    note.textContent = info
      ? `Factor ${info.factor_kg_per_kwh} kg CO₂e/kWh · Source: ${info.source}`
      : "";
  },

  syncThemeButtons() {
    const current = App.theme;
    document.querySelectorAll("#st-theme button").forEach((btn) => {
      const on = btn.dataset.themeSet === current;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-checked", String(on));
    });
  },

  async handleSave(e) {
    e.preventDefault();
    const valid = App.validate([
      { id: "set-name", ok: (v) => v.trim().length > 0 && v.trim().length <= 80, message: "Enter a household name (up to 80 characters)." },
      { id: "set-occupants", ok: (v) => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 50, message: "Members must be a whole number from 1 to 50." },
      { id: "set-tariff", ok: (v) => Number(v) > 0 && Number(v) <= 100, message: "Tariff must be between 0.1 and 100." },
      { id: "set-currency", ok: (v) => v.trim().length > 0 && v.trim().length <= 5, message: "Enter a currency symbol (up to 5 characters)." },
      {
        id: "set-custom-factor",
        ok: (v) => document.getElementById("set-region").value !== "custom" || (Number(v) >= 0 && Number(v) <= 2 && v !== ""),
        message: "Enter a factor between 0 and 2 kg CO₂e/kWh."
      }
    ]);
    if (!valid) return;

    const region = document.getElementById("set-region").value;
    const customRaw = document.getElementById("set-custom-factor").value;
    const payload = {
      household_name: document.getElementById("set-name").value.trim(),
      dwelling_type: document.getElementById("set-dwelling").value,
      occupants: parseInt(document.getElementById("set-occupants").value, 10),
      tariff_rate: parseFloat(document.getElementById("set-tariff").value),
      currency_symbol: document.getElementById("set-currency").value.trim() || "₹",
      locality_type: document.getElementById("set-locality").value,
      grid_region: region,
      custom_emission_factor: region === "custom" && customRaw !== "" ? parseFloat(customRaw) : null
    };

    const btn = e.target.querySelector('button[type="submit"]');
    try {
      btn.disabled = true;
      btn.textContent = "Saving…";
      const res = await API.updateHousehold(payload);
      Auth.currentHousehold = res.household;
      App.toast("Household settings saved.", "success");
      await App.loadUserData();
    } catch (err) {
      App.toast(err.message || "Failed to save settings", "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Save configuration";
    }
  }
};
