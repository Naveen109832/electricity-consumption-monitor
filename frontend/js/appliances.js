/**
 * Electricity Consumption Monitor - Appliance Inventory
 * Add, edit and remove appliances. Validation is inline and matches the backend rules.
 */

const Appliances = {
  items: [],

  // Quick presets: name, category, typical watts, typical hours per day.
  PRESETS: [
    { name: "Ceiling Fan", category: "climate", watts: 75, hours: 12 },
    { name: "Inverter Air Conditioner", category: "climate", watts: 1400, hours: 6 },
    { name: "Refrigerator", category: "kitchen", watts: 180, hours: 24 },
    { name: "LED Smart TV", category: "entertainment", watts: 90, hours: 4 },
    { name: "LED Bulb", category: "lighting", watts: 9, hours: 6 },
    { name: "Tube Light", category: "lighting", watts: 40, hours: 6 },
    { name: "Water Geyser", category: "other", watts: 2000, hours: 1.5 },
    { name: "Washing Machine", category: "laundry", watts: 500, hours: 1 },
    { name: "Desktop PC", category: "electronics", watts: 250, hours: 6 },
    { name: "Laptop", category: "electronics", watts: 65, hours: 8 }
  ],

  init() {
    this.renderPresets();
    document.getElementById("add-appliance-form").addEventListener("submit", (e) => this.handleAdd(e));
    document.getElementById("edit-appliance-form").addEventListener("submit", (e) => this.handleSaveEdit(e));
    document.getElementById("app-table-body").addEventListener("click", (e) => this.handleTableClick(e));
  },

  renderPresets() {
    const wrap = document.getElementById("preset-chips");
    wrap.innerHTML = this.PRESETS.map(
      (p, i) => `<button type="button" class="preset-chip" data-preset="${i}">+ ${App.esc(p.name)} (${p.watts}W)</button>`
    ).join("");
    wrap.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-preset]");
      if (!btn) return;
      this.fillPreset(this.PRESETS[Number(btn.dataset.preset)]);
    });
  },

  fillPreset(p) {
    document.getElementById("add-app-name").value = p.name;
    document.getElementById("add-app-category").value = p.category;
    document.getElementById("add-app-quantity").value = 1;
    document.getElementById("add-app-power").value = p.watts;
    document.getElementById("add-app-hours").value = p.hours;
    document.getElementById("add-app-standby").value = 0;
    App.clearErrors(document.getElementById("add-appliance-form"));
    App.toast(`Filled in ${p.name} (${p.watts} W, about ${p.hours} h/day). Review and add it.`, "info");
    document.getElementById("add-app-name").focus();
  },

  /** Appliance fields shared by the add and edit forms. */
  readForm(prefix) {
    const get = (id) => document.getElementById(`${prefix}${id}`);
    return {
      name: get("name").value.trim(),
      category: get("category").value,
      quantity: parseInt(get("quantity").value, 10),
      power_watts: parseFloat(get("power").value),
      daily_hours: parseFloat(get("hours").value),
      standby_watts: parseFloat(get("standby").value) || 0
    };
  },

  validate(prefix) {
    const f = this.readForm(prefix);
    return App.validate([
      { id: `${prefix}name`, ok: () => f.name.length > 0 && f.name.length <= 80, message: "Enter a name (up to 80 characters)." },
      { id: `${prefix}quantity`, ok: () => Number.isInteger(f.quantity) && f.quantity >= 1 && f.quantity <= 100, message: "Quantity must be a whole number from 1 to 100." },
      { id: `${prefix}power`, ok: () => f.power_watts > 0 && f.power_watts <= 50000, message: "Power must be greater than 0 W (max 50,000 W)." },
      { id: `${prefix}hours`, ok: () => f.daily_hours >= 0 && f.daily_hours <= 24, message: "Hours per day must be between 0 and 24." },
      { id: `${prefix}standby`, ok: () => f.standby_watts >= 0 && f.standby_watts <= 1000, message: "Standby power must be between 0 and 1,000 W." }
    ]) ? f : null;
  },

  async handleAdd(e) {
    e.preventDefault();
    const form = e.target;
    const payload = this.validate("add-app-");
    if (!payload) return;

    const submitBtn = form.querySelector('button[type="submit"]');
    try {
      submitBtn.disabled = true;
      await API.createAppliance({
        ...payload,
        room_location: "Home",
        energy_star_rating: 3,
        allow_duplicate: true
      });
      App.toast(`Added ${payload.name} to your household.`, "success");
      form.reset();
      document.getElementById("add-app-quantity").value = 1;
      document.getElementById("add-app-standby").value = 0;
      await App.loadUserData();
    } catch (err) {
      App.toast(err.message || "Failed to add appliance", "error");
    } finally {
      submitBtn.disabled = false;
    }
  },

  handleTableClick(e) {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const id = Number(btn.dataset.id);
    if (btn.dataset.action === "edit") this.openEditModal(id);
    if (btn.dataset.action === "delete") this.confirmDelete(id, btn.dataset.name);
  },

  openEditModal(id) {
    const item = this.items.find((a) => a.id === id);
    if (!item) return;
    document.getElementById("edit-app-id").value = item.id;
    document.getElementById("edit-app-name").value = item.name;
    document.getElementById("edit-app-category").value = item.category;
    document.getElementById("edit-app-quantity").value = item.quantity || 1;
    document.getElementById("edit-app-power").value = item.power_watts;
    document.getElementById("edit-app-hours").value = item.daily_hours;
    document.getElementById("edit-app-standby").value = item.standby_watts || 0;
    App.clearErrors(document.getElementById("edit-appliance-form"));
    App.openModal("edit-modal");
    document.getElementById("edit-app-name").focus();
  },

  async handleSaveEdit(e) {
    e.preventDefault();
    const payload = this.validate("edit-app-");
    if (!payload) return;
    const id = parseInt(document.getElementById("edit-app-id").value, 10);
    try {
      await API.updateAppliance(id, {
        ...payload,
        room_location: "Home",
        energy_star_rating: 3,
        allow_duplicate: true
      });
      App.toast(`Updated ${payload.name}.`, "success");
      App.closeModal("edit-modal");
      await App.loadUserData();
    } catch (err) {
      App.toast(err.message || "Failed to update appliance", "error");
    }
  },

  async confirmDelete(id, name) {
    if (!window.confirm(`Remove "${name}" from your household?`)) return;
    try {
      await API.deleteAppliance(id);
      App.toast(`Removed "${name}".`, "success");
      await App.loadUserData();
    } catch (err) {
      App.toast(err.message || "Failed to remove appliance", "error");
    }
  },

  /** Renders the inventory table from the audit summary. */
  render(state) {
    const items = (state.audit && state.audit.appliances) || [];
    this.items = items;
    document.getElementById("app-count").textContent = items.length;
    const tbody = document.getElementById("app-table-body");

    if (items.length === 0) {
      tbody.innerHTML = `<tr class="table-empty"><td colspan="7">No appliances yet. Use a preset above or fill in the form to add your first one.</td></tr>`;
      return;
    }

    tbody.innerHTML = items
      .map(
        (a) => `
        <tr>
          <td><span class="app-name">${App.esc(a.name)}</span></td>
          <td class="cat-cap muted">${App.esc(a.category)}</td>
          <td>${a.quantity}</td>
          <td>${App.fmt(a.power_watts, 0)} W</td>
          <td>${App.fmt(a.daily_hours, 1)} h</td>
          <td class="kwh">${App.fmt(a.total_daily_kwh, 3)} kWh</td>
          <td>
            <div class="row-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-id="${a.id}">Edit</button>
              <button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${a.id}" data-name="${App.esc(a.name)}">Delete</button>
            </div>
          </td>
        </tr>`
      )
      .join("");
  }
};
