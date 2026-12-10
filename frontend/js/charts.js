/**
 * Electricity Consumption Monitor - Zero-dependency SVG chart renderers.
 * Every chart is drawn as inline SVG (or simple HTML bars) and shares one tooltip per container.
 * Charts animate in with CSS and degrade to an empty-state message when there is no data.
 */

const Charts = {
  CATEGORY_COLORS: {
    climate: "#06B6D4",
    kitchen: "#F59E0B",
    lighting: "#FACC15",
    entertainment: "#8B5CF6",
    electronics: "#3B82F6",
    laundry: "#14B8A6",
    other: "#64748B"
  },

  BLUE: "#3B82F6",
  CYAN: "#06B6D4",
  GREEN: "#22C55E",
  AMBER: "#F59E0B",
  ROSE: "#F43F5E",
  VIOLET: "#8B5CF6",

  _uid: 0,

  esc(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  },

  fmt(value, decimals = 2) {
    const n = Number(value) || 0;
    return n.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  },

  /** Round a maximum up to a "nice" axis value (1, 2, 2.5, 5 x 10^n). */
  niceMax(value) {
    if (!value || value <= 0) return 1;
    const raw = value * 1.08;
    const exp = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / exp;
    const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return nice * exp;
  },

  empty(container, message) {
    container.innerHTML = `<div class="chart-empty">${this.esc(message || "No data to display yet.")}</div>`;
  },

  /** One delegated listener per container; the tooltip is re-created after each render. */
  _ensureTooltip(container) {
    if (!container._tipBound) {
      container._tipBound = true;
      container.addEventListener("pointermove", (e) => this._showTip(container, e));
      container.addEventListener("pointerdown", (e) => this._showTip(container, e));
      container.addEventListener("pointerleave", () => this._hideTip(container));
    }
  },

  _attachTooltipBox(container) {
    const tip = document.createElement("div");
    tip.className = "chart-tip";
    tip.setAttribute("role", "status");
    container.appendChild(tip);
    this._ensureTooltip(container);
  },

  _showTip(container, e) {
    const target = e.target && e.target.closest ? e.target.closest("[data-tip-t]") : null;
    const tip = container.querySelector(".chart-tip");
    if (!tip) return;
    if (!target || !container.contains(target)) {
      this._hideTip(container);
      return;
    }
    tip.innerHTML = `<b>${target.dataset.tipT}</b><span>${target.dataset.tipV}</span>`;
    const box = container.getBoundingClientRect();
    const r = target.getBoundingClientRect();
    const x = r.left + r.width / 2 - box.left;
    const y = r.top - box.top;
    tip.style.left = `${Math.min(Math.max(x, 70), box.width - 70)}px`;
    tip.style.top = `${Math.max(y, 0)}px`;
    tip.classList.add("show");
  },

  _hideTip(container) {
    const tip = container.querySelector(".chart-tip");
    if (tip) tip.classList.remove("show");
  },

  /** Bar chart (vertical). highlight: index to emphasise (others dimmed). */
  bars(container, opts) {
    const { labels, values, decimals = 2, unit = "", height = 240, color = this.BLUE, highlight = -1, highlightColor = this.CYAN, emptyText, ariaLabel } = opts;
    const maxVal = Math.max(0, ...values.map((v) => Number(v) || 0));
    if (!values.length || maxVal <= 0) {
      this.empty(container, emptyText);
      return;
    }

    const W = 640, H = height;
    const pad = { l: 46, r: 10, t: 14, b: 30 };
    const plotW = W - pad.l - pad.r;
    const plotH = H - pad.t - pad.b;
    const axisMax = this.niceMax(maxVal);
    const n = values.length;
    const slot = plotW / n;
    const bw = Math.max(4, slot * 0.64);
    const labelEvery = Math.ceil(n / 12);
    const uid = ++this._uid;

    let s = `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${this.esc(ariaLabel || "Bar chart")}">`;
    for (let i = 0; i <= 4; i++) {
      const y = pad.t + plotH - (plotH * i) / 4;
      s += `<line class="grid-line" x1="${pad.l}" x2="${W - pad.r}" y1="${y}" y2="${y}"></line>`;
      s += `<text class="axis-label" x="${pad.l - 8}" y="${y + 4}" text-anchor="end">${this.fmt((axisMax * i) / 4, axisMax < 10 ? 1 : 0)}</text>`;
    }
    values.forEach((raw, i) => {
      const v = Number(raw) || 0;
      const h = (plotH * v) / axisMax;
      const x = pad.l + i * slot + (slot - bw) / 2;
      const y = pad.t + plotH - h;
      const fill = i === highlight ? highlightColor : color;
      const dim = highlight >= 0 && i !== highlight ? " dim" : "";
      s += `<rect class="bar${dim}" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${bw.toFixed(2)}" height="${Math.max(0, h).toFixed(2)}" rx="4" fill="${fill}" style="animation-delay:${i * 35}ms" data-tip-t="${this.esc(labels[i] ?? "")}" data-tip-v="${this.fmt(v, decimals)}${this.esc(unit)}"></rect>`;
      if (i % labelEvery === 0) {
        s += `<text class="axis-label" x="${(x + bw / 2).toFixed(2)}" y="${H - 8}" text-anchor="middle">${this.esc(labels[i] ?? "")}</text>`;
      }
    });
    s += "</svg>";
    container.innerHTML = s;
    this._attachTooltipBox(container);
  },

  /**
   * Line / area chart with one or more series.
   * series: [{ name, values, color, area, dashed }]
   */
  line(container, opts) {
    const { labels, series, decimals = 2, unit = "", height = 240, emptyText, ariaLabel, showLegend = true } = opts;
    const all = series.flatMap((s) => s.values.map((v) => Number(v) || 0));
    const maxVal = Math.max(0, ...all);
    if (!labels.length || maxVal <= 0) {
      this.empty(container, emptyText);
      return;
    }

    const W = 640, H = height;
    const pad = { l: 46, r: 14, t: 14, b: 30 };
    const plotW = W - pad.l - pad.r;
    const plotH = H - pad.t - pad.b;
    const axisMax = this.niceMax(maxVal);
    const n = labels.length;
    const xAt = (i) => (n > 1 ? pad.l + (i * plotW) / (n - 1) : pad.l + plotW / 2);
    const yAt = (v) => pad.t + plotH - (plotH * (Number(v) || 0)) / axisMax;
    const baseY = pad.t + plotH;
    const uid = ++this._uid;
    const labelEvery = Math.ceil(n / 10);

    let s = `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${this.esc(ariaLabel || "Line chart")}">`;
    s += `<defs>`;
    series.forEach((ser, si) => {
      s += `<linearGradient id="lg-${uid}-${si}" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="${ser.color}" stop-opacity="0.35"></stop><stop offset="100%" stop-color="${ser.color}" stop-opacity="0"></stop></linearGradient>`;
    });
    s += `</defs>`;
    for (let i = 0; i <= 4; i++) {
      const y = pad.t + plotH - (plotH * i) / 4;
      s += `<line class="grid-line" x1="${pad.l}" x2="${W - pad.r}" y1="${y}" y2="${y}"></line>`;
      s += `<text class="axis-label" x="${pad.l - 8}" y="${y + 4}" text-anchor="end">${this.fmt((axisMax * i) / 4, axisMax < 10 ? 1 : 0)}</text>`;
    }

    series.forEach((ser, si) => {
      const pts = ser.values.map((v, i) => [xAt(i), yAt(v)]);
      if (!pts.length) return;
      const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
      if (ser.area) {
        const area = `${d} L${pts[pts.length - 1][0].toFixed(1)},${baseY} L${pts[0][0].toFixed(1)},${baseY} Z`;
        s += `<path class="area-path" d="${area}" fill="url(#lg-${uid}-${si})"></path>`;
      }
      const dash = ser.dashed ? ` stroke-dasharray="6 6"` : "";
      s += `<path class="line-path" d="${d}" fill="none" stroke="${ser.color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"${dash}></path>`;
      pts.forEach((p, i) => {
        const tipV = `${this.fmt(ser.values[i], decimals)}${this.esc(unit)}`;
        const tipT = `${this.esc(labels[i] ?? "")}${series.length > 1 ? " · " + this.esc(ser.name) : ""}`;
        s += `<circle class="hit" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="11" data-tip-t="${tipT}" data-tip-v="${tipV}"></circle>`;
        if (n <= 40 || i === pts.length - 1) {
          s += `<circle class="dot" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i === pts.length - 1 ? 4.5 : 3}" fill="${ser.color}" stroke="var(--card)" stroke-width="1.5" style="pointer-events:none"></circle>`;
        }
      });
      if (si === 0) {
        const last = pts[pts.length - 1];
        s += `<circle class="pulse-dot" cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="8" fill="${ser.color}" opacity="0.25" style="pointer-events:none"></circle>`;
      }
    });

    labels.forEach((lab, i) => {
      if (i % labelEvery === 0 || i === n - 1) {
        s += `<text class="axis-label" x="${xAt(i).toFixed(1)}" y="${H - 8}" text-anchor="middle">${this.esc(lab)}</text>`;
      }
    });
    s += "</svg>";

    if (showLegend && series.length > 1) {
      s += `<div class="legend">${series.map((ser) => `<span><i style="background:${ser.color}"></i>${this.esc(ser.name)}</span>`).join("")}</div>`;
    }
    container.innerHTML = s;
    this._attachTooltipBox(container);
  },

  /** Donut chart with legend. items: [{ label, value, color, display }] */
  donut(container, opts) {
    const { items, centerTop = "", centerBottom = "", emptyText, format = (v) => this.fmt(v, 2) } = opts;
    const total = items.reduce((acc, it) => acc + (Number(it.value) || 0), 0);
    if (total <= 0) {
      this.empty(container, emptyText);
      return;
    }

    const size = 200, stroke = 26, r = (size - stroke) / 2, c = size / 2;
    const circ = 2 * Math.PI * r;
    let offset = 0;
    let segs = "";
    items.forEach((it) => {
      const frac = (Number(it.value) || 0) / total;
      if (frac <= 0) return;
      const len = frac * circ;
      const rot = (offset / total) * 360 - 90;
      const pct = (frac * 100).toFixed(1);
      segs += `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${it.color}" stroke-width="${stroke}" stroke-dasharray="${len} ${circ - len}" transform="rotate(${rot} ${c} ${c})" data-tip-t="${this.esc(it.label)}" data-tip-v="${this.esc(format(it.value))} · ${pct}%" style="cursor:pointer"></circle>`;
      offset += Number(it.value) || 0;
    });

    const legend = items
      .filter((it) => (Number(it.value) || 0) > 0)
      .map((it) => `<div><span><i style="background:${it.color}"></i>${this.esc(it.label)}</span><strong>${((it.value / total) * 100).toFixed(1)}%</strong></div>`)
      .join("");

    container.innerHTML = `
      <div class="donut-wrap">
        <svg class="chart-svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="Category share" style="width:${size}px;max-width:70%">
          <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="var(--border)" stroke-width="${stroke}"></circle>
          ${segs}
          <text x="${c}" y="${c - 4}" text-anchor="middle" fill="var(--text)" font-size="20" font-weight="800">${this.esc(centerTop)}</text>
          <text x="${c}" y="${c + 16}" text-anchor="middle" fill="var(--text-muted)" font-size="11">${this.esc(centerBottom)}</text>
        </svg>
        <div class="donut-legend">${legend}</div>
      </div>`;
    this._attachTooltipBox(container);
  },

  /** Horizontal bars as HTML (responsive, animated). items: [{ label, value, color, display, sub }] */
  hbars(container, opts) {
    const { items, emptyText, max } = opts;
    const top = Math.max(0, ...items.map((i) => Number(i.value) || 0));
    if (!items.length || top <= 0) {
      this.empty(container, emptyText);
      return;
    }
    const ceiling = max || top;
    container.innerHTML = `<div class="hbar-list">${items
      .map((it) => {
        const pct = Math.max(2, Math.min(100, ((Number(it.value) || 0) / ceiling) * 100));
        return `
          <div class="hbar-row">
            <div class="hbar-head">
              <strong>${this.esc(it.label)}</strong>
              <span>${this.esc(it.display)}${it.sub ? ` · ${this.esc(it.sub)}` : ""}</span>
            </div>
            <div class="hbar-track"><div class="hbar-fill" data-w="${pct.toFixed(1)}" style="background:${it.color || this.BLUE}"></div></div>
          </div>`;
      })
      .join("")}</div>`;
    // Animate widths after layout so the CSS transition runs.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        container.querySelectorAll(".hbar-fill").forEach((el) => {
          el.style.width = `${el.dataset.w}%`;
        });
      });
    });
  }
};
