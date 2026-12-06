  // ---- Geral: tudo num lugar só, com clima --------------------------------
  //
  // Mostra num relance: CPU, GPU, RAM, disco, rede e tempo ligado (ou FPS num
  // jogo), mais o clima da cidade. O clima usa a localização aproximada por IP
  // (ip-api, sem chave) e a previsão do open-meteo (grátis, sem chave). Só a
  // cidade é usada; nenhum dado pessoal é enviado.

  var weather = null;       // {temp, feels, code, hi, lo, humidity, wind, city}
  var weatherLoc = null;    // {lat, lon, city} — descoberto uma vez
  var weatherTried = 0;     // epoch ms da última tentativa de buscar o clima
  var geralBuilt = false;

  // Códigos WMO do open-meteo -> [emoji, descrição em pt-BR]
  var WMO = {
    0: ["☀️", "Céu limpo"], 1: ["🌤️", "Quase limpo"],
    2: ["⛅", "Parc. nublado"], 3: ["☁️", "Nublado"],
    45: ["🌫️", "Névoa"], 48: ["🌫️", "Névoa gelada"],
    51: ["🌦️", "Garoa fraca"], 53: ["🌦️", "Garoa"],
    55: ["🌦️", "Garoa forte"], 56: ["🌧️", "Garoa gelada"],
    57: ["🌧️", "Garoa gelada"], 61: ["🌧️", "Chuva fraca"],
    63: ["🌧️", "Chuva"], 65: ["🌧️", "Chuva forte"],
    66: ["🌧️", "Chuva gelada"], 67: ["🌧️", "Chuva gelada"],
    71: ["🌨️", "Neve fraca"], 73: ["🌨️", "Neve"],
    75: ["🌨️", "Neve forte"], 77: ["🌨️", "Granizo fino"],
    80: ["🌦️", "Pancadas"], 81: ["🌧️", "Pancadas fortes"],
    82: ["⛈️", "Temporal"], 85: ["🌨️", "Neve"],
    86: ["🌨️", "Neve forte"], 95: ["⛈️", "Trovoada"],
    96: ["⛈️", "Trovoada c/ granizo"], 99: ["⛈️", "Trovoada forte"]
  };

  function jsonGet(url, done) {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open("GET", url);
      xhr.timeout = 8000;
      xhr.onload = function () {
        var d = null;
        try { d = JSON.parse(xhr.responseText); } catch (e) { /* não é JSON */ }
        done(xhr.status === 200 ? d : null);
      };
      xhr.onerror = function () { done(null); };
      xhr.ontimeout = function () { done(null); };
      xhr.send();
    } catch (e) { done(null); }
  }

  function loadForecast(loc) {
    weatherLoc = loc;
    var u = "https://api.open-meteo.com/v1/forecast?latitude=" + loc.lat +
            "&longitude=" + loc.lon +
            "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m" +
            "&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1";
    jsonGet(u, function (d) {
      if (!d || !d.current) return;
      var c = d.current, day = d.daily || {};
      weather = {
        temp: c.temperature_2m, feels: c.apparent_temperature, code: c.weather_code,
        humidity: c.relative_humidity_2m, wind: c.wind_speed_10m,
        hi: day.temperature_2m_max && day.temperature_2m_max[0],
        lo: day.temperature_2m_min && day.temperature_2m_min[0],
        city: loc.city
      };
      renderWeather();
    });
  }

  function fetchWeather() {
    weatherTried = Date.now();
    if (weatherLoc) { loadForecast(weatherLoc); return; }
    // Localização aproximada pela rede (sem chave). ip-api (http) primeiro, ipapi.co (https) de reserva.
    jsonGet("http://ip-api.com/json/?fields=status,city,lat,lon", function (d) {
      if (d && d.status === "success") { loadForecast({ lat: d.lat, lon: d.lon, city: d.city || "" }); return; }
      jsonGet("https://ipapi.co/json/", function (e) {
        if (e && e.latitude) loadForecast({ lat: e.latitude, lon: e.longitude, city: e.city || "" });
      });
    });
  }

  function renderWeather() {
    var temp = $("gr-temp");
    if (!temp) return;
    var desc = $("gr-desc"), emoji = $("gr-emoji"), city = $("gr-city"), rows = $("gr-wrows");
    if (!weather) {
      desc.textContent = weatherTried ? "clima indisponível" : "carregando clima…";
      return;
    }
    var wm = WMO[weather.code] || ["🌡️", "—"];
    emoji.textContent = wm[0];
    temp.textContent = Math.round(weather.temp);
    desc.textContent = wm[1];
    city.textContent = weather.city || "";
    var items = [];
    if (weather.feels !== undefined && weather.feels !== null) items.push(row("Sensação", Math.round(weather.feels) + "°"));
    if (weather.hi !== undefined && weather.hi !== null) items.push(row("Máx / Mín", Math.round(weather.hi) + "° / " + Math.round(weather.lo) + "°"));
    if (weather.humidity !== undefined && weather.humidity !== null) items.push(row("Umidade", Math.round(weather.humidity) + "%"));
    if (weather.wind !== undefined && weather.wind !== null) items.push(row("Vento", Math.round(weather.wind) + " km/h"));
    fillList(rows, items, "");
  }

  // Cada bloco: [id, ícone, rótulo, valorMenor?] — valores longos (rede) usam fonte menor
  var GSTATS = [
    ["cpu", "cpu", "CPU"], ["gpu", "gpu", "GPU"], ["ram", "ram", "RAM"],
    ["disk", "disk", "Disco"], ["net", "net", "Rede", true], ["up", "clock", "Ligado"]
  ];

  function buildGeral() {
    var box = $("gr-stats");
    if (!box) return;
    box.innerHTML = "";
    for (var i = 0; i < GSTATS.length; i++) {
      var g = GSTATS[i];
      var tile = el("div", "gstat");
      tile.id = "gs-" + g[0];
      var h = el("div", "gstat-h");
      h.appendChild(icon(g[1]));
      h.appendChild(el("span", "", g[2]));
      tile.appendChild(h);
      tile.appendChild(el("div", "gstat-v" + (g[3] ? " sm" : ""), "--"));
      tile.appendChild(el("div", "gstat-s detail", ""));
      box.appendChild(tile);
    }
    geralBuilt = true;
  }

  function setTile(id, value, sub, color) {
    var t = $("gs-" + id);
    if (!t) return;
    var v = q(t, ".gstat-v");
    v.textContent = value;
    v.style.color = color || "";
    q(t, ".gstat-s").textContent = sub || "";
  }

  function tempColor(t, limit, warn, hot) {
    var w = known(limit) ? limit - 15 : warn;
    var h = known(limit) ? limit - 5 : hot;
    return t >= h ? "var(--hot)" : t >= w ? "var(--warn)" : "";
  }

  function renderGeral(data) {
    if (!$("gr-stats")) return;
    if (!geralBuilt) buildGeral();
    var sys = (data && data.system) || {};

    if (sys.cpu) {
      var ct = sys.cpu.temp;
      setTile("cpu", ct !== null && ct !== undefined ? Math.round(ct) + "°" : "--",
        Math.round(sys.cpu.percent || 0) + "%" + (sys.cpu.power !== null && sys.cpu.power !== undefined ? " · " + Math.round(sys.cpu.power) + " W" : ""),
        ct !== null && ct !== undefined ? tempColor(ct, sys.cpu.temp_limit, 75, 90) : "");
    }

    var g = sys.gpu;
    if (g) {
      var gt = g.temp;
      setTile("gpu", gt !== null && gt !== undefined ? Math.round(gt) + "°" : "--",
        Math.round(g.percent || 0) + "%" + (g.mem_total ? " · " + gb(g.mem_used) + " GB" : ""),
        gt !== null && gt !== undefined ? tempColor(gt, g.temp_limit, 75, 85) : "");
    } else {
      setTile("gpu", "--", "sem GPU");
    }

    if (sys.ram) setTile("ram", Math.round(sys.ram.percent) + "%",
      gb(sys.ram.used) + " / " + gb(sys.ram.total) + " GB", levelColor(sys.ram.percent));

    var disks = sys.disks || [];
    if (disks.length) {
      var d0 = disks[0];
      setTile("disk", Math.round(d0.percent) + "%", size(d0.free) + " livres · " + d0.name,
        d0.percent >= 95 ? "var(--hot)" : d0.percent >= 85 ? "var(--warn)" : "");
    } else {
      setTile("disk", "--", "");
    }

    if (sys.net) setTile("net", "↓ " + rate(sys.net.down), "↑ " + rate(sys.net.up) + " enviando");

    if (data && data.fps && data.fps.fps) {
      setTile("up", Math.round(data.fps.fps) + " FPS",
        data.activity && data.activity.game ? data.activity.game.name : "jogo", "var(--accent)");
    } else {
      setTile("up", sys.uptime ? duration(sys.uptime) : "--", "PC ligado");
    }

    renderWeather();
    if (!weatherTried || Date.now() - weatherTried > 15 * 60 * 1000) fetchWeather();
  }
