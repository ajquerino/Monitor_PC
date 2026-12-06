  // ---- Ping: latência da internet ao vivo -----------------------------------
  // Mostra em dois lugares: um selo no topo (todas as telas) e um maior sobre a
  // arte do jogo (útil no jogo online, ainda mais quando o FPS está bloqueado).

  function pingClass(ms) {
    if (ms < 50) return "ok";
    if (ms < 100) return "warn";
    return "hot";
  }

  // The Wi-Fi/LAN leg should be tiny; higher means the local network is the slow part.
  function wifiClass(ms) {
    if (ms < 10) return "ok";
    if (ms < 30) return "warn";
    return "hot";
  }

  function renderPing(ping) {
    var ms = ping ? ping.ms : null;
    var has = known(ms);
    var gw = ping ? ping.gw_ms : null;
    var hasGw = known(gw);

    var top = $("ping");
    if (top) {
      top.style.display = has ? "" : "none";
      if (has) { top.textContent = ms + " ms"; top.className = "ping " + pingClass(ms); }
    }

    var g = $("g-ping");
    if (g) {
      g.style.display = has ? "" : "none";
      if (has) { $("g-ping-v").textContent = ms; g.className = "game-ping " + pingClass(ms); }
    }

    // Wi-Fi leg (PC -> router), shown under the internet ping to tell them apart.
    var gwEl = $("g-ping-gw");
    if (gwEl) {
      gwEl.style.display = (has && hasGw) ? "" : "none";
      if (hasGw) { $("g-ping-gw-v").textContent = gw; gwEl.className = "game-ping-wifi " + wifiClass(gw); }
    }
  }
