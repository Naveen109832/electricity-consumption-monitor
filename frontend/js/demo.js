/**
 * Electricity Consumption Monitor - Demo series generator.
 *
 * The backend has no smart-meter or history feed, so day-by-day, weekly and monthly series are
 * generated here from the user's current estimate. Every chart or table built on these series is
 * labeled "Demo data" in the UI. Output is seeded by household and date, so values stay stable
 * on reload and change only when the day or the household changes.
 */

const DemoData = {
  // Seasonal index for Jan..Dec (rough Indian residential pattern: summer cooling peaks).
  SEASONAL: [0.95, 0.92, 1.0, 1.12, 1.25, 1.22, 1.0, 0.98, 0.96, 1.0, 0.9, 0.92],
  MONTHS: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  WEEKDAYS: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],

  hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  },

  /** mulberry32 PRNG: returns a function that yields floats in [0, 1). */
  rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },

  dayKey(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  },

  /** Daily series for the last `days` days, oldest first. */
  dailySeries({ dailyKwh, days, householdId, emissionFactor = 0, tariff = 0 }) {
    const out = [];
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const rand = this.rng(this.hash(`${householdId}|day|${this.dayKey(d)}`));
      const weekendBoost = d.getDay() === 0 || d.getDay() === 6 ? 1.07 : 1.0;
      const kwh = Math.max(0, dailyKwh * weekendBoost * (0.9 + rand() * 0.2));
      out.push({
        date: d,
        key: this.dayKey(d),
        label: `${String(d.getDate()).padStart(2, "0")} ${this.MONTHS[d.getMonth()]}`,
        weekday: this.WEEKDAYS[d.getDay()],
        kwh,
        cost: kwh * tariff,
        carbon: kwh * emissionFactor
      });
    }
    return out;
  },

  /** Group a daily series into calendar weeks (7-day chunks) or months. */
  aggregate(series, mode) {
    const groups = new Map();
    series.forEach((p) => {
      let key;
      let label;
      if (mode === "weekly") {
        const idx = Math.floor(series.indexOf(p) / 7);
        key = `w${idx}`;
        label = `Wk ${idx + 1}`;
      } else {
        key = `${p.date.getFullYear()}-${p.date.getMonth()}`;
        label = `${this.MONTHS[p.date.getMonth()]} ${String(p.date.getFullYear()).slice(2)}`;
      }
      if (!groups.has(key)) groups.set(key, { label, kwh: 0, cost: 0, carbon: 0, days: 0 });
      const g = groups.get(key);
      g.kwh += p.kwh;
      g.cost += p.cost;
      g.carbon += p.carbon;
      g.days += 1;
    });
    return [...groups.values()];
  },

  /** This week vs last week, Monday to Sunday, average kWh per day. */
  weeklyComparison({ dailyKwh, householdId }) {
    const today = new Date();
    const monday = new Date(today);
    const offset = (today.getDay() + 6) % 7;
    monday.setDate(today.getDate() - offset);
    const build = (weekStart) => {
      const rand = this.rng(this.hash(`${householdId}|week|${this.dayKey(weekStart)}`));
      return Array.from({ length: 7 }, (_, i) => {
        const weekend = i >= 5 ? 1.07 : 1.0;
        return Math.max(0, dailyKwh * weekend * (0.9 + rand() * 0.2));
      });
    };
    const lastMonday = new Date(monday);
    lastMonday.setDate(monday.getDate() - 7);
    return {
      labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
      thisWeek: build(monday),
      lastWeek: build(lastMonday)
    };
  },

  /** Last 12 calendar months of kWh, using the seasonal index. */
  monthly({ monthlyKwh, householdId }) {
    const today = new Date();
    const values = [];
    const labels = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const rand = this.rng(this.hash(`${householdId}|month|${d.getFullYear()}-${d.getMonth()}`));
      labels.push(`${this.MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`);
      values.push(Math.max(0, monthlyKwh * this.SEASONAL[d.getMonth()] * (0.95 + rand() * 0.1)));
    }
    return { labels, values };
  }
};
