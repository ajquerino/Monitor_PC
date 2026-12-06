  // ---- History screen: larger charts over a longer window -------------------
  // A dedicated "Histórico" screen with big line charts of CPU/GPU/RAM usage, the
  // temperatures and FPS. It keeps its own ~30-min buffer from the live stream
  // (seeded once from the 5-min trend already in memory, see 23-history.js), so it
  // shows more than the faint sparklines behind the cards. No backend change.

  var HIST_WINDOW = 30 * 60;      // seconds kept
  var HIST_STEP = 5;              // seconds between points (360 points for 30 min)
  var HIST_GAP = 3 * HIST_STEP;   // a longer hole (PC asleep, away) breaks the line
  var HIST_NAMES = ["cpu", "gpu", "ram", "cpu_temp", "gpu_temp", "fps"];
  var histData = {};              // name -> [[time, value], ...], oldest first
  var histAt = 0;                 // time of the last stored point
  var histSums = {};              // readings since then, averaged into the next point
  var histSeeded = false;

  function histTrim(list, now) {
    while (list.length && list[0][0] < now - HIST_WINDOW) list.shift();
  }

  // Reuse the 5-min trend already fetched so the screen isn't empty on first open. The
  // trend arrives a moment after the stream opens (GET /history is async), so keep trying
  // until it has data; merge it with the points collected live meanwhile (don't drop them).
  function seedHistory() {
    if (histSeeded) return;
    var any = false;
    for (var i = 0; i < HIST_NAMES.length; i++) {
      var name = HIST_NAMES[i];
      if (!trend[name] || !trend[name].length) continue;
      any = true;
      var all = trend[name].concat(histData[name] || []);
      all.sort(function (a, b) { return a[0] - b[0]; });
      var kept = [];
      for (var j = 0; j < all.length; j++) {
        if (!kept.length || all[j][0] - kept[kept.length - 1][0] >= 1) kept.push(all[j]);  // dedup overlaps
      }
      histData[name] = kept;
    }
    if (any) histSeeded = true;  // only lock in once the trend was actually there to copy
  }

  function historyActive() {
    var a = q(document, ".screen.active");
    return !!(a && a.getAttribute("data-name") === "history");
  }

  // Called from render(): accumulate every tick, store one averaged point per HIST_STEP.
  function recordHistory(data) {
    var s = data.system, t = data.time;
    if (!s || s.error || !t) return;
    var values = {
      cpu: s.cpu.percent, gpu: s.gpu ? s.gpu.percent : null, ram: s.ram.percent,
      cpu_temp: s.cpu.temp, gpu_temp: s.gpu ? s.gpu.temp : null,
      fps: (data.fps && data.fps.playing && typeof data.fps.fps === "number") ? data.fps.fps : null
    };
    var name;
    for (name in values) {
      if (!histSums[name]) histSums[name] = [0, 0];
      if (typeof values[name] === "number") { histSums[name][0] += values[name]; histSums[name][1] += 1; }
    }
    if (t - histAt >= HIST_STEP) {
      histAt = t;
      for (name in values) {
        var sum = histSums[name];
        var avg = sum[1] ? sum[0] / sum[1] : null;
        histSums[name] = [0, 0];
        if (avg !== null) {
          if (!histData[name]) histData[name] = [];
          histData[name].push([t, avg]);
          histTrim(histData[name], t);
        }
      }
    }
    if (historyActive()) drawHistory(t);  // keep it live while it's on screen
  }

  // The oldest point across all series, so every chart shares one time axis that fills
  // the width (from the first reading on the left to "now" on the right).
  function histStart(now) {
    var oldest = now;
    for (var i = 0; i < HIST_NAMES.length; i++) {
      var p = histData[HIST_NAMES[i]];
      if (p && p.length) oldest = Math.min(oldest, p[0][0]);
    }
    return Math.max(oldest, now - HIST_WINDOW);
  }

  // Points as an SVG path in the 100 x 100 box; a long time hole starts a new stretch.
  function histPath(points, start, xspan, lo, hi) {
    var d = "", lastT = null, span = hi - lo || 1;
    for (var i = 0; i < points.length; i++) {
      var x = Math.round((points[i][0] - start) / xspan * 1000) / 10;
      var v = Math.max(lo, Math.min(hi, points[i][1]));
      var y = Math.round((100 - (v - lo) / span * 100) * 10) / 10;
      d += (lastT === null || points[i][0] - lastT > HIST_GAP ? "M" : "L") + x + " " + y;
      lastT = points[i][0];
    }
    return d;
  }

  function histStats(points) {
    if (!points || !points.length) return null;
    var lo = Infinity, hi = -Infinity;
    for (var i = 0; i < points.length; i++) { lo = Math.min(lo, points[i][1]); hi = Math.max(hi, points[i][1]); }
    return { last: points[points.length - 1][1], lo: lo, hi: hi };
  }

  function histSet(id, d) { var p = $(id); if (p) p.setAttribute("d", d); }

  function histLegend(id, points, unit) {
    var node = $(id);
    if (node) node.textContent = (points && points.length) ? (Math.round(points[points.length - 1][1]) + unit) : "--";
  }

  function histSpanLabel() {
    var longest = 0;
    for (var i = 0; i < HIST_NAMES.length; i++) {
      var p = histData[HIST_NAMES[i]];
      if (p && p.length) longest = Math.max(longest, p[p.length - 1][0] - p[0][0]);
    }
    var mins = Math.round(longest / 60);
    return mins >= 1 ? "últimos " + mins + " min" : "começando...";
  }

  function drawHistory(now) {
    var start = histStart(now), xspan = (now - start) || 1;  // one time axis for every chart

    // Usage: CPU / GPU / RAM on a fixed 0-100 scale.
    histSet("hl-cpu", histPath(histData.cpu || [], start, xspan, 0, 100));
    histSet("hl-gpu", histPath(histData.gpu || [], start, xspan, 0, 100));
    histSet("hl-ram", histPath(histData.ram || [], start, xspan, 0, 100));
    histLegend("hs-cpu", histData.cpu, "%");
    histLegend("hs-gpu", histData.gpu, "%");
    histLegend("hs-ram", histData.ram, "%");
    var span = $("hist-span");
    if (span) span.textContent = histSpanLabel();

    // Temperature: one scale shared by CPU and GPU, at least 10 °C tall.
    var tr = histStats((histData.cpu_temp || []).concat(histData.gpu_temp || []));
    var tlo = 30, thi = 90;
    if (tr) { var mid = (tr.lo + tr.hi) / 2, half = Math.max((tr.hi - tr.lo) / 2 + 1, 5); tlo = mid - half; thi = mid + half; }
    histSet("hl-cput", histPath(histData.cpu_temp || [], start, xspan, tlo, thi));
    histSet("hl-gput", histPath(histData.gpu_temp || [], start, xspan, tlo, thi));
    histLegend("hs-cput", histData.cpu_temp, "°");
    histLegend("hs-gput", histData.gpu_temp, "°");
    var trEl = $("hist-temp-range");
    if (trEl) trEl.textContent = tr ? (Math.round(tr.lo) + "°–" + Math.round(tr.hi) + "°") : "--";

    // FPS: only when a game has reported it; its own scale, at least ~30 FPS tall.
    var fpts = histData.fps || [], fcard = $("hist-fps-card");
    if (fcard) fcard.style.display = fpts.length ? "" : "none";
    if (fpts.length) {
      var fr = histStats(fpts), fmid = (fr.lo + fr.hi) / 2, fhalf = Math.max((fr.hi - fr.lo) / 2 + 2, 15);
      histSet("hl-fps", histPath(fpts, start, xspan, fmid - fhalf, fmid + fhalf));
      histLegend("hs-fps", histData.fps, "");
      var frEl = $("hist-fps-range");
      if (frEl) frEl.textContent = Math.round(fr.lo) + "–" + Math.round(fr.hi);
    }
  }
