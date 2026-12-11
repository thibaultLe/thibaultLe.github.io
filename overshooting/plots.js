/* Interactive figures for the overshooting page; styled after the Arizona 2026 talk slides.
   Data: data/*.json, written by presentations/arizona_2026/data_prep/export_web_overshooting.py. */
(function () {
  "use strict";

  const SUN = "☉";
  const MSUN = `M<sub>${SUN}</sub>`;
  const CONFIG = {
    responsive: true, displaylogo: false,
    modeBarButtonsToRemove: ["select2d", "lasso2d", "autoScale2d", "toggleSpikelines"],
  };

  /* ------------------------------------------------------------------ theme */
  const PALETTES = {
    dark: {
      bg: "#0b1020", fg: "#f2f4f8", grid: "rgba(90,99,128,0.40)", muted: "#a8b0c0",
      star: "#c3c9d6", red: "#ff4d4d", track: "#e6e9f0", gold: "#ffb000", blue: "#648fff",
      green: "#2ca02c", grey: "#c0c0c0", cmap: ["#f0434a", "#a35bf0", "#6e9bff"], labelBg: "rgba(11,16,32,0.7)",
      bandFill: "rgba(0,0,0,0)", sigma: "rgba(255,176,0,0.22)",
    },
    light: {
      bg: "#ffffff", fg: "#0f172a", grid: "#e2e8f0", muted: "#64748b",
      star: "#8a94a6", red: "#d62728", track: "#334155", gold: "#e69f00", blue: "#3b6fe0",
      green: "#2ca02c", grey: "#8c8c8c", cmap: ["#d62728", "#6a0dad", "#648fff"], labelBg: "rgba(255,255,255,0.75)",
      bandFill: "rgba(79,70,229,0.05)", sigma: "rgba(230,159,0,0.22)",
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
  const TEFF_TICKS = [20000, 30000, 40000, 50000];
  function teffAxis(p, range) {
    return axis(p, "Effective temperature [K]", {
      range, tickvals: TEFF_TICKS, ticktext: TEFF_TICKS.map((t) => `${t / 1000} 000`),
    });
  }
  function layout(p, extra) {
    return Object.assign({
      font: { family: "Inter, sans-serif", size: 16, color: p.fg }, paper_bgcolor: p.bg, plot_bgcolor: p.bg,
      margin: { l: 78, r: 14, t: 10, b: 66 }, showlegend: false, hovermode: "closest",
      hoverlabel: { font: { family: "Inter, sans-serif" } },
    }, extra || {});
  }
  function interp(x, xs, ys) {
    const n = xs.length;
    if (x <= xs[0]) return ys[0] + (ys[1] - ys[0]) * (x - xs[0]) / (xs[1] - xs[0]);
    if (x >= xs[n - 1]) return ys[n - 1] + (ys[n - 1] - ys[n - 2]) * (x - xs[n - 1]) / (xs[n - 1] - xs[n - 2]);
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
    return ys[lo] + (ys[hi] - ys[lo]) * (x - xs[lo]) / (xs[hi] - xs[lo]);
  }
  function setTicks(el, items) {
    el.innerHTML = items.map(([pos, txt]) => `<span style="left:${(pos * 100).toFixed(2)}%">${txt}</span>`).join("");
  }
  const getJSON = (path) => fetch(path).then((r) => r.json());

  /* ------------------------------------------------------------------ 1. population */
  function Population(d) {
    const X = [50000, 12000], Y = [3.9, 6.2];
    const n = d.birth.length, nMs = d.n_ms, nPost = d.n_post, last = nMs + nPost - 1;
    const tamsT = d.sim_tams.T, tamsL = d.sim_tams.L;
    const simDiv = document.getElementById("pop-sim"), obsDiv = document.getElementById("pop-obs");
    const clock = document.getElementById("pop-clock");
    const slider = document.getElementById("pop-time"), playBtn = document.getElementById("pop-play");
    const PLAY_SECONDS = 12; // same pace as the slide
    let t = 0, playing = false, lastTs = null, iStars = 0, touched = false;

    function starsAt(time, p) {
      const xs = [], ys = [], cs = [], tx = [];
      for (let i = 0; i < n; i++) {
        const age = time - d.birth[i];
        if (age < 0 || age >= d.t_end[i]) continue;
        let fi = age < d.t_tams[i]
          ? (age / d.t_tams[i]) * (nMs - 1)
          : (nMs - 1) + Math.min(1, (age - d.t_tams[i]) / (d.t_end[i] - d.t_tams[i])) * nPost;
        fi = Math.min(fi, last);
        const i0 = Math.floor(fi), i1 = Math.min(i0 + 1, last), w = fi - i0;
        const T = 10 * ((1 - w) * d.T10[i][i0] + w * d.T10[i][i1]);
        const L = 0.001 * ((1 - w) * d.L1000[i][i0] + w * d.L1000[i][i1]);
        if (T > X[0] || T < X[1] || L < Y[0] || L > Y[1]) continue;
        xs.push(T); ys.push(L);
        cs.push(T < interp(L, tamsL, tamsT) ? p.red : p.star);
        tx.push(`${d.mass[i]} ${MSUN}`);
      }
      return { xs, ys, cs, tx };
    }

    function simFigure(p) {
      const tr = [], ann = [];
      d.examples.forEach((e) => {
        tr.push({ x: e.T, y: e.L, mode: "lines", line: { color: p.track, width: 2.2, shape: "spline" }, opacity: 0.55, hoverinfo: "skip" });
        ann.push({ x: e.T[0], y: e.L[0], text: `${e.m} ${MSUN}`, showarrow: false, xanchor: "right", xshift: -4,
          font: { size: 16, color: p.track } });
      });
      tr.push({ x: tamsT, y: tamsL, mode: "lines", line: { color: p.fg, width: 3.5, dash: "dash" }, hoverinfo: "skip" });
      let iTop = 0;
      tamsL.forEach((l, k) => { if (l <= Y[1] && tamsT[k] >= X[1] && l > tamsL[iTop]) iTop = k; });
      ann.push({ x: tamsT[iTop], y: tamsL[iTop], text: "<b>TAMS</b>", showarrow: false, xanchor: "left", xshift: 6,
        font: { size: 16, color: p.fg } });
      const s = starsAt(t, p);
      iStars = tr.length;
      tr.push({ type: "scattergl", mode: "markers", x: s.xs, y: s.ys, text: s.tx,
        marker: { size: 6, color: s.cs, opacity: 0.9 }, hovertemplate: "%{text}<extra></extra>" });
      return { data: tr, layout: layout(p, { xaxis: teffAxis(p, X), yaxis: axis(p, `Luminosity [log L/L<sub>${SUN}</sub>]`, { range: Y, dtick: 0.5 }), annotations: ann }) };
    }

    function obsFigure(p) {
      const tr = [], ann = [], show = true;
      if (show) {
        const model = (tracks, color) => tracks.forEach((m) => tr.push({ x: m.T, y: m.L, mode: "lines",
          line: { color, width: 2.4 }, opacity: 0.85, hoverinfo: "skip" }));
        model(d.ek_tracks, p.gold);
        model(d.ch_tracks, p.blue);
        d.ek_tracks.forEach((m) => {
          if (m.T[0] <= X[0] && m.L[0] >= Y[0]) ann.push({ x: m.T[0], y: m.L[0], text: `${m.m} ${MSUN}`, showarrow: false,
            xanchor: "right", xshift: -4, font: { size: 15, color: p.track } });
        });
        tr.push({ x: d.ek_tams.T, y: d.ek_tams.L, mode: "lines", line: { color: p.gold, width: 5, dash: "dash" }, hoverinfo: "skip" });
        tr.push({ x: d.ch_tams.T, y: d.ch_tams.L, mode: "lines", line: { color: p.blue, width: 5, dash: "dashdot" }, hoverinfo: "skip" });
        const top = (c) => c.L.reduce((b, l, k) => (l > c.L[b] ? k : b), 0);
        const ie = top(d.ek_tams), ic = top(d.ch_tams);
        ann.push({ x: d.ek_tams.T[ie], y: d.ek_tams.L[ie], text: "<b>Ekström+12</b>", showarrow: false, yanchor: "bottom",
          xshift: 46, yshift: 14, font: { size: 17, color: p.gold }, bgcolor: p.labelBg, borderpad: 3 });
        ann.push({ x: d.ch_tams.T[ic], y: d.ch_tams.L[ic], text: "<b>Choi+16</b>", showarrow: false, yanchor: "bottom",
          xshift: -46, yshift: 4, font: { size: 17, color: p.blue }, bgcolor: p.labelBg, borderpad: 3 });
      }
      tr.push({ type: "scattergl", mode: "markers", x: d.iacob.T, y: d.iacob.L,
        marker: { size: 6, opacity: 0.9, color: d.iacob.red.map((r) => (r && show ? p.red : p.star)) },
        hovertemplate: "T<sub>eff</sub> = %{x:,.0f} K<br>log L = %{y:.2f}<extra></extra>" });
      return { data: tr, layout: layout(p, { xaxis: teffAxis(p, X), yaxis: axis(p, `Luminosity [log L/L<sub>${SUN}</sub>]`, { range: Y, dtick: 0.5 }), annotations: ann }) };
    }

    function drawStars() {
      const s = starsAt(t, P());
      Plotly.restyle(simDiv, { x: [s.xs], y: [s.ys], "marker.color": [s.cs], text: [s.tx] }, [iStars]);
      clock.textContent = `t = ${t.toFixed(1).padStart(4, " ")} Myr`;
      slider.value = t;
    }
    function stop() { playing = false; lastTs = null; playBtn.innerHTML = "&#9654; Play"; }
    function frame(ts) {
      if (!playing) return;
      if (lastTs !== null) t = Math.min(d.t_end_myr, t + ((ts - lastTs) / 1000) * (d.t_end_myr / PLAY_SECONDS));
      lastTs = ts;
      drawStars();
      if (t >= d.t_end_myr) { stop(); return; }
      requestAnimationFrame(frame);
    }
    function play(fromStart) {
      if (playing) return;
      if (fromStart || t >= d.t_end_myr - 1e-6) t = 0;
      playing = true;
      playBtn.innerHTML = "&#10074;&#10074; Pause";
      requestAnimationFrame(frame);
    }
    playBtn.addEventListener("click", () => { touched = true; if (playing) stop(); else play(false); });
    slider.max = d.t_end_myr;
    slider.addEventListener("input", () => { touched = true; stop(); t = +slider.value; drawStars(); });
    // autoplay (once) from t = 0 when the simulated panel comes fully into view
    if ("IntersectionObserver" in window) {
      new IntersectionObserver((entries) => {
        entries.forEach((e) => { if (e.intersectionRatio >= 0.98 && !touched) { touched = true; play(true); } });
      }, { threshold: [0.98] }).observe(simDiv);
    }
    setTicks(document.getElementById("pop-ticks"), [0, 5, 10, 15, 20].map((v) => [v / d.t_end_myr, v === 20 ? "20 Myr" : `${v}`]));

    this.render = function () {
      const p = P(), a = simFigure(p), b = obsFigure(p);
      Plotly.react(simDiv, a.data, a.layout, CONFIG);
      Plotly.react(obsDiv, b.data, b.layout, CONFIG);
      drawStars();
    };
  }

  /* ------------------------------------------------------------------ 2. sweep */
  function Sweep(d) {
    const X = [d.x_lim[0], d.x_lim[1]], Y = [d.y_lim[0], d.y_lim[1]];
    const n = d.alphas.length, ln10 = Math.log(10), lmax = Math.max(...d.logl_tot);
    const rel = d.logl_tot.map((v) => (v - lmax) / ln10);
    const yMin = Math.min(...rel) - 1;
    const near = (a) => d.alphas.reduce((b, x, k) => (Math.abs(x - a) < Math.abs(d.alphas[b] - a) ? k : b), 0);
    const iBest = near(d.alpha_best);
    const hrdDiv = document.getElementById("sweep-hrd"), likDiv = document.getElementById("sweep-lik");
    const slider = document.getElementById("sweep-alpha"), readout = document.getElementById("sweep-readout");
    const inLik = d.L.map((l) => l > d.logl_min);
    const sT = d.T.filter((_, j) => inLik[j]), sL = d.L.filter((_, j) => inLik[j]);
    // everything is blended linearly between neighbouring grid values, so the index f can be fractional
    const split = (f) => { const i0 = Math.max(0, Math.min(n - 1, Math.floor(f))), i1 = Math.min(i0 + 1, n - 1); return [i0, i1, f - i0]; };
    const mix = (a, b, w) => (w === 0 ? a.slice() : a.map((v, k) => v + w * (b[k] - v)));
    const mixAt = (arr, f) => { const [i0, i1, w] = split(f); return mix(arr[i0], arr[i1], w); };
    const valAt = (arr, f) => { const [i0, i1, w] = split(f); return arr[i0] + w * (arr[i1] - arr[i0]); };
    const pFor = (f) => mixAt(d.p_ms, f).filter((_, j) => inLik[j]);
    const tracksAt = (f) => { const [i0, i1, w] = split(f);
      return { T: d.track_T[i0].map((tr, k) => mix(tr, d.track_T[i1][k], w)), L: d.track_L[i0].map((tr, k) => mix(tr, d.track_L[i1][k], w)) }; };
    const nTr = d.track_masses.length;
    let idx = 0;

    function tams(f) {
      const T = [], L = [], tv = mixAt(d.tams, f), lmin = valAt(d.tams_lmin, f), lmax = valAt(d.tams_lmax, f);
      d.logl_grid.forEach((l, k) => {
        if (l >= lmin - 1e-9 && l <= Math.min(lmax, Y[1]) + 1e-9) { T.push(tv[k]); L.push(l); }
      });
      return { T, L };
    }
    function band(i) {
      const t = tams(i), lo = t.L[0], hi = t.L[t.L.length - 1], zT = [], zL = [];
      d.logl_grid.forEach((l, k) => { if (l >= lo && l <= hi && d.zams[k] !== null) { zT.push(d.zams[k]); zL.push(l); } });
      return { x: zT.concat(t.T.slice().reverse()), y: zL.concat(t.L.slice().reverse()) };
    }
    const zk = d.logl_grid.map((_, k) => k).filter((k) => d.zams[k] !== null);

    function hrdFigure(p, i) {
      const tr = [], b = band(i), t = tams(i);
      tr.push({ x: b.x, y: b.y, fill: "toself", fillcolor: p.bandFill, line: { width: 0 }, mode: "lines", hoverinfo: "skip" });
      const trk = tracksAt(i);
      for (let k = 0; k < nTr; k++) {
        tr.push({ x: trk.T[k], y: trk.L[k], mode: "lines", line: { color: p.track, width: 1.6 }, opacity: 0.6,
          hoverinfo: "text", text: `${d.track_masses[k]} M${SUN}` });
      }
      tr.push({ x: zk.map((k) => d.zams[k]), y: zk.map((k) => d.logl_grid[k]), mode: "lines", line: { color: p.track, width: 2.5 }, hoverinfo: "skip" });
      tr.push({ x: t.T, y: t.L, mode: "lines", line: { color: p.track, width: 3, dash: "dash" }, hoverinfo: "skip" });
      tr.push({ type: "scattergl", mode: "markers", x: sT, y: sL,
        marker: { size: 7.5, color: pFor(i), cmin: 0, cmax: 1, opacity: 0.95,
          colorscale: [[0, p.cmap[0]], [0.5, p.cmap[1]], [1, p.cmap[2]]],
          colorbar: { title: { text: "Probability (MS)", side: "right", font: { color: p.fg, size: 17 } }, tickfont: { color: p.fg, size: 15 },
            thickness: 12, len: 0.9, outlinewidth: 0, tickvals: [0, 0.5, 1] } },
        hovertemplate: "P(MS) = %{marker.color:.2f}<extra></extra>" });
      return { data: tr, layout: layout(p, { xaxis: teffAxis(p, X), yaxis: axis(p, `Luminosity [log L/L<sub>${SUN}</sub>]`, { range: Y, dtick: 0.5 }), margin: { l: 78, r: 6, t: 10, b: 66 } }) };
    }
    function likFigure(p, i) {
      return {
        data: [
          { x: d.alphas, y: rel, mode: "lines", line: { color: p.fg, width: 3 },
            hovertemplate: "α<sub>ov</sub> = %{x:.3f}<br>log<sub>10</sub>(L/L<sub>max</sub>) = %{y:.1f}<extra></extra>" },
          { x: [valAt(d.alphas, i)], y: [valAt(rel, i)], mode: "markers", hoverinfo: "skip",
            marker: { size: 15, color: p.gold, line: { color: p.bg, width: 2 } } },
        ],
        layout: layout(p, {
          xaxis: axis(p, "Overshooting value α<sub>ov</sub>", { range: [0.09, 0.51], dtick: 0.1 }),
          yaxis: axis(p, "Likelihood [log<sub>10</sub>(L / L<sub>max</sub>)]", { range: [yMin, 1.5], dtick: 5 }),
          shapes: [{ type: "rect", xref: "x", yref: "paper", x0: d.alpha_lo, x1: d.alpha_hi, y0: 0, y1: 1, fillcolor: p.sigma, line: { width: 0 } }],
          annotations: [{ x: d.alpha_best, y: 1, yref: "paper", yanchor: "bottom", text: "best fit", showarrow: false, font: { color: p.gold, size: 16 } }],
          margin: { l: 78, r: 14, t: 24, b: 66 },
        }),
      };
    }
    const lineIdx = [...Array(nTr + 3).keys()].filter((k) => k !== nTr + 1); // band, tracks, TAMS (ZAMS is fixed)
    function show(f) {
      idx = f;
      const b = band(f), t = tams(f), trk = tracksAt(f);
      Plotly.restyle(hrdDiv, { x: [b.x, ...trk.T, t.T], y: [b.y, ...trk.L, t.L] }, lineIdx);
      Plotly.restyle(hrdDiv, { "marker.color": [pFor(f)] }, [nTr + 3]);
      const a = valAt(d.alphas, f);
      Plotly.restyle(likDiv, { x: [[a]], y: [[valAt(rel, f)]] }, [1]);
      readout.textContent = a.toFixed(2);
    }
    slider.max = n - 1;
    // autoplay (once): scan through all alpha values, then settle on the best fit, when the HRD comes fully into view
    const SCAN_SECONDS = 7, SETTLE_SECONDS = 1.5;
    const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x));
    let scanning = false, t0 = null, touched = false;
    function stopScan() { scanning = false; }
    function step(ts) {
      if (!scanning) return;
      if (t0 === null) t0 = ts;
      const el = (ts - t0) / 1000;
      let f;
      if (el < SCAN_SECONDS) f = (el / SCAN_SECONDS) * (n - 1);                          // sweep up
      else if (el < SCAN_SECONDS + SETTLE_SECONDS) f = (n - 1) + ease((el - SCAN_SECONDS) / SETTLE_SECONDS) * (iBest - (n - 1)); // glide back
      else { f = iBest; scanning = false; }
      slider.value = f; show(f);
      if (scanning) requestAnimationFrame(step);
    }
    function scan() {
      if (scanning) return;
      scanning = true; t0 = null;
      requestAnimationFrame(step);
    }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver((entries) => {
        entries.forEach((e) => { if (e.intersectionRatio >= 0.98 && !touched) { touched = true; scan(); } });
      }, { threshold: [0.98] }).observe(hrdDiv);
    }
    slider.addEventListener("input", () => { touched = true; stopScan(); show(+slider.value); });
    document.getElementById("sweep-best").addEventListener("click", () => { touched = true; stopScan(); slider.value = iBest; show(iBest); });
    setTicks(document.getElementById("sweep-ticks"), [0.1, 0.2, 0.3, 0.4, 0.5].map((a) => [near(a) / (n - 1), a.toFixed(1)]));

    this.render = function () {
      const p = P(), a = hrdFigure(p, idx), b = likFigure(p, idx);
      Plotly.react(hrdDiv, a.data, a.layout, CONFIG);
      Plotly.react(likDiv, b.data, b.layout, CONFIG);
      show(idx);
    };
  }

  /* ------------------------------------------------------------------ 3. constraints */
  function Constraints(d) {
    const div = document.getElementById("constraints");
    const on = { obs: true, tw: true, sims: false, codes: false };
    // observations are revealed in order of mass: eclipsing binaries, then asteroseismology, then the rotation drop
    const KINDS = ["eb", "astro", "brott"];
    const FADE = 450; // ms for a point to fade in
    const order = {}, appear = {};
    KINDS.forEach((k) => { order[k] = d[k].M.map((_, j) => j).sort((a, b) => d[k].M[a] - d[k].M[b]); appear[k] = order[k].map(() => -Infinity); });
    let now = 0;
    const visible = (k) => order[k].filter((j) => now >= appear[k][j]);
    const alphaOf = (k, j) => Math.max(0, Math.min(1, (now - appear[k][j]) / FADE));
    const pick = (arr, idx) => idx.map((j) => arr[j]);
    const lg = Math.log10;
    const self = this;

    function figure(p) {
      const tr = [], ann = [];
      const add = (group, t) => { if (on[group]) tr.push(t); };
      const hov = (lab) => `${lab}<br>M = %{x:.1f} M${SUN}<br>α<sub>ov</sub> = %{y:.2f}<extra></extra>`;

      // histogram strip of the observed masses (top panel, as on the slide)
      const h = d.hist;
      const counts = (k) => {
        const c = new Array(h.edges.length - 1).fill(0);
        visible(k).forEach((j) => { const m = d[k].M[j]; for (let b = 0; b < c.length; b++) if (m >= h.edges[b] && (m < h.edges[b + 1] || (b === c.length - 1 && m <= h.edges[b + 1]))) { c[b]++; break; } });
        return c;
      };
      const step = (vals, color) => add("obs", { x: h.edges, y: vals.concat([vals[vals.length - 1]]), yaxis: "y2",
        mode: "lines", line: { shape: "hv", color, width: 1.5 }, fill: "tozeroy", fillcolor: color + "66", hoverinfo: "skip", showlegend: false });
      const hMax = Math.max(...h.eb, ...h.astro);
      step(counts("eb"), d.colors.eb);
      step(counts("astro"), d.colors.astro);

      // this work: 1-sigma bands first (under everything)
      const tw = d.this_work;
      const bandPair = (lo, hi, fill) => {
        add("tw", { x: tw.M, y: hi, mode: "lines", line: { width: 0 }, hoverinfo: "skip", showlegend: false });
        add("tw", { x: tw.M, y: lo, mode: "lines", line: { width: 0 }, fill: "tonexty", fillcolor: fill, hoverinfo: "skip", showlegend: false });
      };
      bandPair(tw.cmp_lo, tw.cmp_hi, theme() === "dark" ? "rgba(192,192,192,0.32)" : "rgba(140,140,140,0.30)");
      bandPair(tw.lo, tw.hi, "rgba(44,160,44,0.25)");

      // observations
      // points are grouped by how far they have faded in (one trace per opacity step)
      const pts = (k, name, color, size) => {
        if (!on.obs) return;
        tr.push({ x: [null], y: [null], mode: "markers", name, legendrank: 10, marker: { color, size }, hoverinfo: "skip" });
        const groups = new Map();
        visible(k).forEach((j) => { const a = Math.ceil(alphaOf(k, j) * 10) / 10; if (!groups.has(a)) groups.set(a, []); groups.get(a).push(j); });
        groups.forEach((v, a) => {
          const q0 = d[k], q = {};
          ["M", "a", "xlo", "xhi", "ylo", "yhi"].forEach((f) => { q[f] = pick(q0[f], v); });
          tr.push({
            x: q.M, y: q.a, mode: "markers", name, showlegend: false, opacity: a, marker: { color, size, line: { color: p.bg, width: 0.6 } },
            error_x: { type: "data", symmetric: false, array: q.xhi, arrayminus: q.xlo, color, thickness: 1.2, width: 0 },
            error_y: { type: "data", symmetric: false, array: q.yhi, arrayminus: q.ylo, color, thickness: 1.2, width: 0 },
            hovertemplate: hov(name) });
        });
      };
      pts("eb", "Eclipsing binaries", d.colors.eb, 8);
      pts("astro", "Asteroseismology", d.colors.astro, 8);
      pts("brott", "Rotation drop", d.colors.brott, 11);

      // simulations / code prescriptions, labelled as on the slides
      const dashes = { "-": "solid", "--": "dash", "-.": "dashdot", steps: "solid" };
      const curves = (list, group) => list.forEach((c) => add(group, {
        x: c.M, y: c.a, mode: "lines", showlegend: false, hovertemplate: hov(c.name),
        line: { color: c.color, width: 3, dash: dashes[c.style], shape: c.style === "steps" ? "hv" : "linear" } }));
      curves(d.sims, "sims");
      curves(d.codes, "codes");
      const labels = (list, group) => {
        if (!on[group]) return;
        list.forEach((l) => {
          const a = { text: `<b>${l.text.replace(/\n/g, "<br>")}</b>`, font: { color: l.color, size: 16 }, xref: "x", yref: "y",
            x: lg(l.xy[0]), y: l.xy[1] };
          if (l.xytext && l.xytext[0] !== null) {
            Object.assign(a, { ax: lg(l.xytext[0]), ay: l.xytext[1], axref: "x", ayref: "y",
              showarrow: true, arrowhead: 2, arrowsize: 1, arrowwidth: 1.5, arrowcolor: l.color });
          } else {
            Object.assign(a, { showarrow: false, xanchor: l.ha === "left" ? "left" : "center" });
          }
          ann.push(a);
        });
      };
      labels(d.sim_labels, "sims");
      labels(d.code_labels, "codes");
      if (on.sims) {
        d.sim_legend.forEach((s, k) => {
          const c = d.sims[2 * k].color;
          ann.push({ xref: "paper", yref: "paper", x: 0.01 + k * 0.17, y: 0.785, xanchor: "left", yanchor: "top", showarrow: false,
            text: `<b>${s.title}</b><br><span style="color:${c}">━━</span> ${s.line}`, align: "left",
            bgcolor: p.labelBg, bordercolor: p.grid, borderwidth: 1, borderpad: 5, font: { size: 16, color: p.fg } });
        });
      }

      // this-work lines on top
      add("tw", { x: tw.M, y: tw.cmp_med, mode: "lines", name: "This work: mass dependent", legendrank: 2, line: { color: p.grey, width: 5 }, hovertemplate: hov("Mass dependent") });
      add("tw", { x: tw.M, y: tw.med, mode: "lines", name: "This work: constant", legendrank: 1, line: { color: p.green, width: 6 }, hovertemplate: hov("Constant") });
      add("tw", { x: d.proposed.M, y: d.proposed.a, mode: "lines", name: "This work: proposed", legendrank: 3, line: { color: p.green, width: 4, dash: "dash" }, hovertemplate: hov("Proposed") });

      const xTicks = [1, 2, 3, 4, 5, 7, 10, 20, 30, 40, 50];
      return {
        data: tr,
        layout: layout(p, {
          showlegend: true,
          legend: { orientation: "h", x: 0.5, xanchor: "center", y: -0.14, font: { size: 16 }, bgcolor: "rgba(0,0,0,0)" },
          xaxis: axis(p, `Mass [M<sub>${SUN}</sub>]`, { type: "log", range: [0, lg(60)], tickvals: xTicks, ticktext: xTicks.map(String), anchor: "y" }),
          yaxis: axis(p, "Overshoot α<sub>ov</sub>", { range: [0, 0.5], dtick: 0.1, domain: [0, 0.8] }),
          yaxis2: { domain: [0.83, 1], range: [0, hMax * 1.05], showticklabels: false, showgrid: false, zeroline: false, showline: true, linecolor: p.fg,
            linewidth: 1.5, mirror: true, ticks: "", rangemode: "tozero" },
          annotations: ann,
          margin: { l: 78, r: 14, t: 6, b: 90 },
        }),
      };
    }
    // autoplay (once): the observations fade in when the figure comes into view
    const PHASES = [["eb", 2.5], [null, 0.6], ["astro", 3.0], [null, 0.6], ["brott", 0.4]];
    let revealing = false, touched = false, tEnd = 0;
    const showAll = () => { revealing = false; KINDS.forEach((k) => { appear[k] = order[k].map(() => -Infinity); }); };
    function stepReveal() {
      if (!revealing) return;
      now = performance.now();
      self.render();
      if (now > tEnd + FADE) revealing = false; else requestAnimationFrame(stepReveal);
    }
    function reveal() {
      let t = performance.now();
      for (const [k, dur] of PHASES) {
        if (k) order[k].forEach((j, r) => { appear[k][j] = t + (r / order[k].length) * dur * 1000; });
        t += dur * 1000;
      }
      tEnd = t; revealing = true;
      requestAnimationFrame(stepReveal);
    }
    if ("IntersectionObserver" in window) {
      KINDS.forEach((k) => { appear[k] = order[k].map(() => Infinity); }); // hidden until revealed
      new IntersectionObserver((entries) => {
        entries.forEach((e) => { if (e.intersectionRatio >= 0.9 && !touched) { touched = true; reveal(); } });
      }, { threshold: [0.9] }).observe(div);
    }
    document.querySelectorAll("[data-group]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (revealing || !touched) { touched = true; showAll(); }
        on[btn.dataset.group] = !on[btn.dataset.group];
        btn.classList.toggle("active", on[btn.dataset.group]);
        self.render();
      });
    });
    this.render = function () {
      const p = P(), f = figure(p);
      Plotly.react(div, f.data, f.layout, CONFIG);
      document.querySelectorAll(".cite").forEach((el) => { el.style.color = d.colors[el.dataset.c]; });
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
  Promise.all([getJSON("data/population.json"), getJSON("data/sweep.json"), getJSON("data/constraints.json")])
    .then(([pop, sw, con]) => {
      figs.push(new Population(pop), new Sweep(sw), new Constraints(con));
      renderAll();
    })
    .catch((e) => console.error("Failed to load figure data", e));
})();
