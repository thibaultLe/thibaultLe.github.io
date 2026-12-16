/* Interactive figures for the mass-transfer page (Lechien et al. 2025, arXiv:2505.14780).
   Data: data/binaries.json, written by 01_BeSubdwarf/scripts/export_web_binaries.py. */
(function () {
  "use strict";

  const SUN = "☉";
  const MSUN = `M<sub>${SUN}</sub>`;
  const CONFIG = {
    responsive: true, displaylogo: false,
    modeBarButtonsToRemove: ["select2d", "lasso2d", "autoScale2d", "toggleSpikelines"],
  };
  const ROT = "#FF4A4A", THERM = "#FF9551";

  /* ------------------------------------------------------------------ theme */
  const PALETTES = {
    dark: {
      bg: "#0b1020", fg: "#f2f4f8", grid: "rgba(90,99,128,0.40)", muted: "#a8b0c0", labelBg: "rgba(11,16,32,0.75)",
      err: "rgba(200,205,215,0.75)", point: "#ffffff", pointEdge: "#0b1020", star: "#ffa21f", starEdge: "#f2f4f8",
      disk: "#c46f00", he: "#4aa8ff", bad: "#ff4d4d", good: "#3ccf5a", arrow: "#f2f4f8",
    },
    light: {
      bg: "#ffffff", fg: "#0f172a", grid: "#e2e8f0", muted: "#64748b", labelBg: "rgba(255,255,255,0.8)",
      err: "rgba(110,110,110,0.85)", point: "#ffffff", pointEdge: "#555555", star: "#ff9e1b", starEdge: "#111111",
      disk: "#c46f00", he: "#4aa8ff", bad: "#d62728", good: "#2ca02c", arrow: "#111111",
    },
  };
  const theme = () => (document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light");
  const P = () => PALETTES[theme()];

  function axis(p, title, extra) {
    return Object.assign({
      title: { text: title, standoff: 8, font: { size: 19 } }, showline: true, linecolor: p.fg, linewidth: 1.5,
      mirror: true, ticks: "outside", tickcolor: p.fg, gridcolor: p.grid, zeroline: false, color: p.fg,
    }, extra || {});
  }
  function layout(p, extra) {
    return Object.assign({
      font: { family: "Inter, sans-serif", size: 16, color: p.fg }, paper_bgcolor: p.bg, plot_bgcolor: p.bg,
      margin: { l: 78, r: 14, t: 10, b: 66 }, showlegend: false, hovermode: "closest",
      hoverlabel: { font: { family: "Inter, sans-serif" } },
    }, extra || {});
  }
  function setTicks(el, items) {
    el.innerHTML = items.map(([pos, txt]) => `<span style="left:${(pos * 100).toFixed(2)}%">${txt}</span>`).join("");
  }
  // run `start` whenever the element is (almost) fully on screen, until the user takes over
  function whenVisible(el, ratio, start) {
    if (!("IntersectionObserver" in window)) return false;
    new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.intersectionRatio >= ratio) start(); });
    }, { threshold: [ratio] }).observe(el);
    return true;
  }
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x));
  // items that fade in one after another: alpha(k) goes 0 -> 1 over `fade` ms after item k's start time
  function Fader(n, fade) { this.t = new Array(n).fill(-Infinity); this.now = 0; this.end = 0; this.fade = fade; this.running = false; }
  Fader.prototype.alpha = function (k) { return clamp((this.now - this.t[k]) / this.fade, 0, 1); };
  Fader.prototype.visible = function (k) { return this.now >= this.t[k]; };
  Fader.prototype.hideAll = function () { this.t.fill(Infinity); };
  Fader.prototype.stop = function () { this.running = false; this.t.fill(-Infinity); };
  Fader.prototype.schedule = function (keys, start, dur) {
    keys.forEach((k, r) => { this.t[k] = start + (keys.length > 1 ? r / keys.length : 0) * dur; });
    this.end = Math.max(this.end, start + dur);
  };
  Fader.prototype.run = function (render) {
    const self = this;
    this.running = true;
    (function frame() {
      if (!self.running) return;
      self.now = performance.now();
      render();
      if (self.now > self.end + self.fade) self.running = false; else requestAnimationFrame(frame);
    })();
  };
  // group keys by (rounded) opacity, so each group can be one trace
  function byAlpha(keys, fader) {
    const g = new Map();
    keys.forEach((k) => { if (!fader.visible(k)) return; const a = Math.ceil(fader.alpha(k) * 10) / 10; if (!g.has(a)) g.set(a, []); g.get(a).push(k); });
    return g;
  }
  const label = (s) => s.name + (s.tier ? ` ${s.tier}` : "");
  const CASE_A = new Set(["HR 2142", "HR 6819"]);

  /* Paper relations (Appendix B): initial mass from stripped mass, and the beta_min approximation */
  const REL = {
    cons: {
      minit: (m) => 10.046 * Math.pow(m, 0.494) - 0.634 * m - 2.820,
      m1: (m) => 8.52 * Math.sqrt(m - 0.11) - 1.97 + 1.09 / (1 + m),
      dm: (m) => 9.69 * (1 + 0.09 * m) - 10.00 / (1 + m),
    },
    best: {
      minit: (m) => 9.335 * Math.pow(m, 0.457) - 0.263 * m - 3.236,
      m1: (m) => 8.62 * Math.sqrt(m - 0.13) - 3.63 + 2.82 / (1 + m),
      dm: (m) => 9.22 * (1 + 0.06 * m) - 9.86 / (1 + m),
    },
  };
  const betaMin = (r, ms, mbe) => (mbe - r.m1(ms)) / r.dm(ms);

  /* ------------------------------------------------------------------ 1. cartoon */
  function Cartoon(d) {
    const svg = document.getElementById("cartoon"), sel = document.getElementById("cartoon-system");
    const slider = document.getElementById("cartoon-beta"), readout = document.getElementById("cartoon-readout");
    const systems = d.systems.slice().sort((a, b) => a.m_sd - b.m_sd);
    sel.innerHTML = systems.map((s, k) => `<option value="${k}">${s.name}</option>`).join("");
    let sys = systems.findIndex((s) => /Persei/.test(s.name));
    if (sys < 0) sys = 0;
    sel.value = sys;
    let beta = 1;

    const R = (m) => 15 * Math.pow(Math.max(m, 0.05), 0.5);
    const fmt = (m) => `${m.toFixed(1)} M<tspan baseline-shift="sub" font-size="70%">${SUN}</tspan>`;
    const XD = 280, XA = 620, YB = 120, YM = 315, YT = 520, L1 = 450;

    function arrow(x1, y1, x2, y2, color, w) {
      const a = Math.atan2(y2 - y1, x2 - x1), h = 10;
      const p1 = [x2 - h * Math.cos(a - 0.45), y2 - h * Math.sin(a - 0.45)], p2 = [x2 - h * Math.cos(a + 0.45), y2 - h * Math.sin(a + 0.45)];
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${w || 2.5}"/>` +
        `<polygon points="${x2},${y2} ${p1[0]},${p1[1]} ${p2[0]},${p2[1]}" fill="${color}"/>`;
    }
    const minmark = document.getElementById("cartoon-minmark");
    function draw() {
      const p = P(), s = systems[sys];
      const dM = s.m_sd_init - s.m_sd, acc = beta * dM, lost = dM - acc;
      const ma0 = s.m_be - acc, md0 = s.m_sd_init, q = ma0 / md0;
      const bmin = clamp((s.m_be - md0) / dM, 0, 1);
      minmark.style.left = `${bmin * 100}%`;
      const tooHeavy = ma0 > md0 + 1e-9, unstable = q < 0.25;
      const ok = !tooHeavy && !unstable;
      let o = "";
      // verdict
      const verdict = tooHeavy
        ? `<tspan class="bad">✗ Not possible:</tspan> the companion would have started out heavier than the donor`
        : unstable ? `<tspan class="bad">✗ Unlikely:</tspan> such an extreme mass ratio (q &lt; 0.25) gives unstable mass transfer`
          : `<tspan class="good">✓ Possible</tspan>`;
      o += `<text x="450" y="34" text-anchor="middle" font-size="23" font-weight="600">${verdict}</text>`;
      // row labels
      o += `<text x="40" y="${YB + 6}" class="muted" font-size="21" font-weight="600">At birth</text>`;
      o += `<text x="40" y="${YM + 6}" class="muted" font-size="21" font-weight="600">Mass transfer</text>`;
      o += `<text x="40" y="${YT + 6}" class="muted" font-size="21" font-weight="600">Today</text>`;
      // birth
      o += `<circle cx="${XD}" cy="${YB}" r="${R(md0)}" fill="${p.star}"/>`;
      o += `<text x="${XD}" y="${YB + R(md0) + 24}" text-anchor="middle" font-size="20">${fmt(md0)}</text>`;
      const rA = R(Math.max(ma0, 0.05));
      o += `<circle cx="${XA}" cy="${YB}" r="${rA}" fill="${p.star}" stroke="${p.starEdge}" stroke-width="2"/>`;
      if (tooHeavy) { // red cross through the impossible companion
        const c = rA * 0.95;
        o += `<line x1="${XA - c}" y1="${YB - c}" x2="${XA + c}" y2="${YB + c}" stroke="${p.bad}" stroke-width="7" stroke-linecap="round"/>`;
        o += `<line x1="${XA - c}" y1="${YB + c}" x2="${XA + c}" y2="${YB - c}" stroke="${p.bad}" stroke-width="7" stroke-linecap="round"/>`;
      }
      o += `<text x="${XA}" y="${YB + R(Math.max(ma0, 0.05)) + 24}" text-anchor="middle" font-size="20"${tooHeavy ? ` fill="${p.bad}"` : ""}>${fmt(ma0)}</text>`;
      o += `<text x="${(XD + XA) / 2}" y="${YB + 6}" text-anchor="middle" font-size="19" class="${ok ? "muted" : "bad"}">q = ${q.toFixed(2)}</text>`;
      // mass transfer: the donor overflows its Roche lobe through L1 onto the accretor (shown halfway through)
      const maM = Math.max(ma0 + acc / 2, 0.05), rd = 1.25 * R(md0), ra = R(maM), rl = ra + 16;
      const lobe = (x0, r, tip, fill, stroke) => {
        const D = tip - x0, sg = Math.sign(D);
        return `<path d="M ${tip} ${YM} C ${x0 + 0.55 * D} ${YM - 0.3 * r}, ${x0 + 0.45 * sg * r} ${YM - r}, ${x0} ${YM - r} ` +
          `A ${r} ${r} 0 0 ${sg > 0 ? 0 : 1} ${x0} ${YM + r} C ${x0 + 0.45 * sg * r} ${YM + r}, ${x0 + 0.55 * D} ${YM + 0.3 * r}, ${tip} ${YM} Z" ` +
          `fill="${fill}" stroke="${stroke}" stroke-width="2.5"/>`;
      };
      o += lobe(XD, rd, L1, p.star, "none");
      o += `<circle cx="${XD}" cy="${YM}" r="${R(s.m_sd)}" fill="${p.he}"/>`;
      o += `<text x="${XD}" y="${YM + 5}" text-anchor="middle" font-size="${clamp(R(s.m_sd) * 0.8, 9, 16)}" style="fill:#0b1020">He</text>`;
      o += lobe(XA, rl, L1, "none", p.star);
      o += `<circle cx="${XA}" cy="${YM}" r="${ra}" fill="${p.star}" stroke="${p.starEdge}" stroke-width="2"/>`;
      if (lost > 0.05) {
        o += arrow(XA + rl + 10, YM - 16, XA + rl + 50, YM - 42, p.star, 3);
        o += arrow(XA + rl + 10, YM + 16, XA + rl + 50, YM + 42, p.star, 3);
        o += `<text x="${XA + rl + 58}" y="${YM + 5}" font-size="19">${lost.toFixed(1)} M<tspan baseline-shift="sub" font-size="70%">${SUN}</tspan> lost</text>`;
      }
      // arrows between the stages, with how much each star lost or gained in total
      o += arrow(XD, YB + R(md0) + 32, XD, YM - rd - 10, p.arrow);
      o += arrow(XA, YB + R(Math.max(ma0, 0.05)) + 32, XA, YM - rl - 10, p.arrow);
      o += arrow(XD, YM + rd + 10, XD, YT - R(s.m_sd) - 14, p.arrow);
      o += arrow(XA, YM + rl + 10, XA, YT - R(s.m_be) - 12, p.arrow);
      const yl = (YM + YT) / 2 + 5;
      o += `<text x="${XD - 16}" y="${yl}" text-anchor="end" font-size="19">loses ${dM.toFixed(1)} M<tspan baseline-shift="sub" font-size="70%">${SUN}</tspan></text>`;
      o += `<text x="${XA - 16}" y="${yl}" text-anchor="end" font-size="19">gains ${acc.toFixed(1)} M<tspan baseline-shift="sub" font-size="70%">${SUN}</tspan></text>`;
      // today: sdOB and Be star with its disk
      const rs = R(s.m_sd), rb = R(s.m_be);
      o += `<circle cx="${XD}" cy="${YT}" r="${rs + 3}" fill="${p.star}"/><circle cx="${XD}" cy="${YT}" r="${rs}" fill="${p.he}"/>`;
      o += `<text x="${XD}" y="${YT + 5}" text-anchor="middle" font-size="${clamp(rs * 0.8, 9, 16)}" style="fill:#0b1020">He</text>`;
      o += `<text x="${XD}" y="${YT + rs + 26}" text-anchor="middle" font-size="20">sdOB ${fmt(s.m_sd)}</text>`;
      o += `<ellipse cx="${XA}" cy="${YT}" rx="${rb * 1.7}" ry="${rb * 0.28}" fill="${p.disk}"/>`;
      o += `<circle cx="${XA}" cy="${YT}" r="${rb}" fill="${p.star}"/>`;
      o += `<path d="M ${XA - rb * 1.7} ${YT} A ${rb * 1.7} ${rb * 0.28} 0 0 0 ${XA + rb * 1.7} ${YT} A ${rb * 1.7} ${rb * 0.16} 0 0 1 ${XA - rb * 1.7} ${YT} Z" fill="${p.disk}"/>`;
      o += `<text x="${XA}" y="${YT + rb + 26}" text-anchor="middle" font-size="20">Be ${fmt(s.m_be)}</text>`;
      svg.innerHTML = o;
      readout.textContent = beta.toFixed(2);
      slider.value = beta;
    }

    // autoplay: sweep beta from 1 down to 0, then settle on the minimum
    const SWEEP = 6, SETTLE = 1.5;
    let running = false, t0 = null, touched = false;
    function step(ts) {
      if (!running) return;
      if (t0 === null) t0 = ts;
      const el = (ts - t0) / 1000, s = systems[sys];
      const bmin = clamp((s.m_be - s.m_sd_init) / (s.m_sd_init - s.m_sd), 0, 1);
      if (el < SWEEP) beta = 1 - el / SWEEP;
      else if (el < SWEEP + SETTLE) beta = ease((el - SWEEP) / SETTLE) * bmin;
      else { beta = bmin; running = false; }
      draw();
      if (running) requestAnimationFrame(step);
    }
    whenVisible(svg, 0.9, () => { if (touched || running) return; touched = true; running = true; t0 = null; requestAnimationFrame(step); }); // once
    const takeOver = () => { touched = true; running = false; };
    slider.addEventListener("input", () => { takeOver(); beta = +slider.value; draw(); });
    sel.addEventListener("change", () => { takeOver(); sys = +sel.value; draw(); });
    document.getElementById("cartoon-min").addEventListener("click", () => {
      takeOver(); const s = systems[sys]; beta = clamp((s.m_be - s.m_sd_init) / (s.m_sd_init - s.m_sd), 0, 1); draw();
    });
    setTicks(document.getElementById("cartoon-ticks"), [0, 0.25, 0.5, 0.75, 1].map((v) => [v, v.toFixed(2)]));
    this.render = draw;
  }

  /* ------------------------------------------------------------------ 2. sample */
  function Sample(d) {
    const div = document.getElementById("sample");
    const X = [0.2, 2.0], Y = [2, 18];
    const order = d.systems.map((_, k) => k).sort((a, b) => d.systems[a].m_sd - d.systems[b].m_sd);
    let rel = "best";
    const fader = new Fader(order.length, 300);
    const grids = {};
    function grid(key) {
      if (grids[key]) return grids[key];
      const r = REL[key], xs = [], ys = [], z = [];
      for (let x = X[0]; x <= X[1] + 1e-9; x += 0.01) xs.push(+x.toFixed(3));
      for (let y = Y[0]; y <= Y[1] + 1e-9; y += 0.05) ys.push(+y.toFixed(3));
      ys.forEach((y) => z.push(xs.map((x) => clamp(betaMin(r, x, y), 0, 1))));
      return (grids[key] = { xs, ys, z });
    }
    const self = this;
    const LABELS = { "HR 2142": [-70, 25], "κ Aps": [-40, -45], "HR 6819": [25, -90], "Φ Persei": [15, 70] };

    function figure(p) {
      const r = REL[rel], { xs, ys, z } = grid(rel);
      const tr = [{
        type: "heatmap", x: xs, y: ys, z, zmin: 0, zmax: 1, colorscale: "Viridis", zsmooth: "best",
        colorbar: { title: { text: "Minimum fraction accreted (β)", side: "right", font: { color: p.fg, size: 17 } }, tickfont: { color: p.fg, size: 15 },
          dtick: 0.2, thickness: 14, len: 1, outlinewidth: 0 },
        hovertemplate: `M<sub>sdOB</sub> = %{x:.2f} ${MSUN}<br>M<sub>Be</sub> = %{y:.1f} ${MSUN}<br>minimum β = %{z:.2f}<extra></extra>`,
      }, {
        type: "contour", x: xs, y: ys, z, autocontour: false, contours: { start: 0.2, end: 0.8, size: 0.2, coloring: "none" },
        line: { color: "rgba(255,255,255,0.45)", width: 1 }, showscale: false, hoverinfo: "skip",
      }];
      // forbidden: needs beta > 1
      const fx = xs.filter((x) => r.m1(x) + r.dm(x) < Y[1]), fy = fx.map((x) => r.m1(x) + r.dm(x));
      tr.push({ x: [...fx, fx[fx.length - 1], X[1], X[1], X[0], X[0]], y: [...fy, Y[1], Y[1], Y[1], Y[1], fy[0]], mode: "lines", fill: "toself",
        fillcolor: "rgba(0,0,0,0)", fillpattern: { shape: "/", fgcolor: theme() === "dark" ? "rgba(11,16,32,0.8)" : "rgba(0,0,0,0.6)", size: 9, solidity: 0.12 },
        line: { color: "rgba(0,0,0,0.6)", width: 1 }, hoverinfo: "skip" });
      // invisible trace that carries the top axis (initial mass)
      tr.push({ x: X, y: [Y[0], Y[0]], xaxis: "x2", mode: "markers", marker: { opacity: 0 }, hoverinfo: "skip" });
      // observed systems
      byAlpha(order, fader).forEach((keys, a) => {
        const vis = keys.map((k) => d.systems[k]);
        tr.push({
          x: vis.map((s) => s.m_sd), y: vis.map((s) => s.m_be), mode: "markers", opacity: a,
          customdata: vis.map((s) => [label(s), s.period, rel === "cons" ? s.beta_min : s.best_lo]),
          marker: { size: 13, color: p.point, line: { color: p.pointEdge, width: 2.5 } },
          error_x: { type: "data", array: vis.map((s) => s.m_sd_err), color: p.err, thickness: 2.8, width: 4 },
          error_y: { type: "data", array: vis.map((s) => s.m_be_err), color: p.err, thickness: 2.8, width: 4 },
          hovertemplate: `<b>%{customdata[0]}</b><br>M<sub>sdOB</sub> = %{x:.2f} ${MSUN}<br>M<sub>Be</sub> = %{y:.2f} ${MSUN}` +
            `<br>P = %{customdata[1]:.1f} d<br>minimum β = %{customdata[2]:.2f}<extra></extra>`,
        });
      });
      const ann = order.filter((k) => fader.visible(k) && LABELS[d.systems[k].name]).map((k) => d.systems[k]).map((s) => ({
        opacity: fader.alpha(d.systems.indexOf(s)),
        x: s.m_sd, y: s.m_be, text: s.name, ax: LABELS[s.name][0], ay: LABELS[s.name][1], showarrow: true, arrowhead: 2,
        arrowcolor: p.fg, arrowwidth: 1.2, bgcolor: p.labelBg, bordercolor: p.fg, borderwidth: 1, borderpad: 5, font: { size: 17, color: p.fg },
      }));
      // top axis ticks: where the initial mass is a round number
      const inv = (M) => { let lo = 0.12, hi = 3; for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (r.minit(m) < M) lo = m; else hi = m; } return (lo + hi) / 2; };
      const tops = [3, 4, 5, 6, 7, 8, 9, 10].map((M) => [inv(M), M]).filter(([m]) => m >= X[0] && m <= X[1]);
      return {
        data: tr,
        layout: layout(p, {
          xaxis: axis(p, `Mass of the stripped star (sdOB) [${MSUN}]`, { range: X, dtick: 0.2 }),
          xaxis2: axis(p, `Initial mass of the stripped star [${MSUN}]`, { overlaying: "x", side: "top", range: X, mirror: false,
            tickvals: tops.map((t) => t[0]), ticktext: tops.map((t) => `${t[1]}`), showgrid: false }),
          yaxis: axis(p, `Mass of the accretor (Be star) [${MSUN}]`, { range: Y, dtick: 2 }),
          annotations: ann, margin: { l: 78, r: 14, t: 60, b: 66 },
        }),
      };
    }

    // autoplay (once): systems fade in from low to high stripped mass
    let touched = false;
    if (whenVisible(div, 0.9, () => {
      if (touched) return;
      touched = true;
      fader.schedule(order, performance.now(), 1200);
      fader.run(() => self.render());
    })) fader.hideAll();
    document.querySelectorAll("[data-relation]").forEach((btn) => btn.addEventListener("click", () => {
      touched = true; fader.stop(); rel = btn.dataset.relation;
      document.querySelectorAll("[data-relation]").forEach((b) => b.classList.toggle("active", b === btn));
      self.render();
    }));
    this.render = function () { const f = figure(P()); Plotly.react(div, f.data, f.layout, CONFIG); };
  }

  /* ------------------------------------------------------------------ 3. allowed ranges */
  function Ranges(d) {
    const div = document.getElementById("ranges");
    // as in the paper: widest allowed range at the bottom
    const sys = d.systems.slice().sort((a, b) => (1 - b.beta_min) - (1 - a.beta_min));
    const n = sys.length, NB = 200, bx = [...Array(NB).keys()].map((k) => (k + 0.5) / NB);
    const on = { sig: true, best: true, models: true };
    const fader = new Fader(n + 1, 300); // rows 0..n-1, then the model histograms (key n)
    const self = this;

    function figure(p) {
      const tr = [], ann = [];
      // one heatmap row per system (y given as bin edges), so each can fade in on its own
      const row = (i, lo, hi, opacity) => ({ type: "heatmap", x: bx, y: [i - 0.36, i + 0.36], zmin: 0, zmax: 1, colorscale: "Viridis",
        z: [bx.map((b) => (b >= lo - 0.5 / NB && b <= hi + 0.5 / NB ? b : null))], opacity, showscale: false,
        hovertemplate: `${sys[i].name}: β = %{x:.2f}<extra></extra>` });
      sys.forEach((s, i) => {
        if (!fader.visible(i)) return;
        const a = fader.alpha(i);
        if (on.sig) tr.push(row(i, s.beta_min_1sig, 1, 0.3 * a));
        tr.push(row(i, s.beta_min, s.beta_max, a));
      });
      // colour bar, carried by a heatmap outside the axis range so it is always there
      tr.push({ type: "heatmap", x: [2, 3], y: [100, 101], z: [[0, 1]], zmin: 0, zmax: 1, colorscale: "Viridis", hoverinfo: "skip",
        colorbar: { title: { text: "Fraction of mass accreted (β)", side: "right", font: { color: p.fg, size: 17 } },
          tickfont: { color: p.fg, size: 15 }, thickness: 14, len: 0.85, y: 0, yanchor: "bottom", outlinewidth: 0 } });
      if (on.best) {
        sys.forEach((s, i) => {
          if (!fader.visible(i) || CASE_A.has(s.name) || s.best_lo === null) return;
          const lo = Math.max(s.best_lo, 0.0), hi = s.best_hi;
          tr.push({ x: [lo, hi], y: [i, i], mode: "lines+markers", line: { color: p.fg, width: 1.6 },
            marker: { symbol: ["triangle-right", hi < 0.99 ? "triangle-left" : "line-ns"], size: [11, hi < 0.99 ? 11 : 0.1], color: p.fg },
            opacity: 0.85 * fader.alpha(i), hovertemplate: `${s.name}: best guess β = ${lo.toFixed(2)}–${hi.toFixed(2)}<extra></extra>` });
        });
      }
      if (on.models && fader.visible(n)) {
        const a = fader.alpha(n);
        const h = d.hist, c = h.edges.slice(0, -1).map((e, k) => (e + h.edges[k + 1]) / 2), w = h.edges[1] - h.edges[0];
        tr.push({ type: "bar", x: c, y: h.rotational, width: w, yaxis: "y2", marker: { color: ROT }, opacity: 0.75 * a, hoverinfo: "skip" });
        tr.push({ type: "bar", x: c, y: h.thermal, width: w, yaxis: "y2", marker: { color: THERM }, opacity: 0.6 * a, hoverinfo: "skip" });
        ann.push({ xref: "x", yref: "y2", x: 0.1, y: 6200, xanchor: "left", text: "<b>Rotationally limited</b>", showarrow: false, opacity: a, font: { color: ROT, size: 16 } });
        ann.push({ xref: "x", yref: "y2", x: 0.55, y: 1400, xanchor: "center", text: "<b>Thermally limited</b>", showarrow: false, opacity: a, font: { color: THERM, size: 16 } });
      }
      return {
        data: tr,
        layout: layout(p, {
          barmode: "overlay", annotations: ann,
          xaxis: axis(p, "Fraction of mass accreted (β)", { range: [0, 1], dtick: 0.2, showgrid: false }),
          yaxis: axis(p, "", { domain: [0, 0.85], range: [-0.5, n - 0.5], tickvals: sys.map((_, i) => i), showgrid: false,
            ticktext: sys.map((s) => (CASE_A.has(s.name) ? `<span style="color:${p.muted}">${label(s)}</span>` : label(s))), ticks: "" }),
          yaxis2: { domain: [0.85, 1], range: [0, 8500], showticklabels: false, showgrid: false, zeroline: false, showline: true,
            linecolor: p.fg, linewidth: 1.5, mirror: true, ticks: "" },
          margin: { l: 135, r: 14, t: 6, b: 66 },
        }),
      };
    }

    // autoplay (once): systems fade in from the top down, then the model predictions
    let touched = false;
    if (whenVisible(div, 0.9, () => {
      if (touched) return;
      touched = true;
      const t = performance.now();
      fader.schedule(sys.map((_, i) => n - 1 - i), t, 1200);
      fader.schedule([n], t + 1500, 0);
      fader.run(() => self.render());
    })) fader.hideAll();
    document.querySelectorAll("[data-layer]").forEach((btn) => btn.addEventListener("click", () => {
      touched = true; fader.stop();
      on[btn.dataset.layer] = !on[btn.dataset.layer];
      btn.classList.toggle("active", on[btn.dataset.layer]);
      self.render();
    }));
    this.render = function () {
      const f = figure(P());
      Plotly.react(div, f.data, f.layout, CONFIG);
      document.querySelectorAll(".cite").forEach((el) => { el.style.color = el.dataset.c === "rot" ? ROT : THERM; });
    };
  }

  /* ------------------------------------------------------------------ boot */
  const figs = [];
  const renderAll = () => figs.forEach((f) => f.render());
  document.getElementById("theme-toggle").addEventListener("click", () => {
    const next = theme() === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("theme", next);
    renderAll();
  });
  fetch("data/binaries.json").then((r) => r.json())
    .then((d) => { figs.push(new Cartoon(d), new Sample(d), new Ranges(d)); renderAll(); })
    .catch((e) => console.error("Failed to load figure data", e));
})();
