  // ---- Timer / Pomodoro -----------------------------------------------------
  // Um cronômetro de foco/pausa. Roda por HORÁRIO DE TÉRMINO (endsAt), não por
  // contagem de ticks: assim fica certo mesmo quando a tela gira pra outra ou
  // quando a página recarrega sozinha (o agente recarrega ao atualizar). O estado
  // fica no localStorage. No fim: som + aviso na tela + vibração (se o celular tiver).

  var TIMER_KEY = "ss-timer";
  var timer = { duration: 25 * 60, remaining: 25 * 60, running: false, endsAt: 0, label: "Foco", cycles: 0 };

  function timerSave() {
    try { localStorage.setItem(TIMER_KEY, JSON.stringify(timer)); } catch (e) {}
  }

  function timerLoad() {
    try {
      var raw = localStorage.getItem(TIMER_KEY);
      if (!raw) return;
      var s = JSON.parse(raw);
      if (!s || typeof s.duration !== "number") return;
      timer = {
        duration: s.duration, remaining: s.remaining, running: !!s.running,
        endsAt: s.endsAt || 0, label: s.label || "Foco", cycles: s.cycles || 0
      };
      if (timer.running) {  // recarregou com o timer rodando: acerta pelo relógio real
        timer.remaining = Math.max(0, Math.round((timer.endsAt - Date.now()) / 1000));
        if (timer.remaining <= 0) { timer.running = false; timer.remaining = 0; }
      }
    } catch (e) {}
  }

  function timerFmt(secs) {
    var m = Math.floor(secs / 60), s = secs % 60;
    return pad(m) + ":" + pad(s);
  }

  function timerTick() {
    if (timer.running) {
      timer.remaining = Math.max(0, Math.round((timer.endsAt - Date.now()) / 1000));
      if (timer.remaining <= 0) timerDone();
    }
    renderTimer();
  }

  function timerDone() {
    timer.running = false;
    timer.remaining = 0;
    if (timer.label === "Foco") timer.cycles = (timer.cycles || 0) + 1;  // conta os focos
    timerSave();
    chime();
    toast("done", timer.label + " terminou!", "Toque em Iniciar pra repetir", "check", 20);
    // Vibra no celular, se o navegador suportar (celulares antigos podem não ter).
    if (navigator.vibrate) { try { navigator.vibrate([250, 120, 250]); } catch (e) {} }
  }

  function timerToggle() {
    if (timer.running) {  // pausar: guarda o que falta
      timer.remaining = Math.max(0, Math.round((timer.endsAt - Date.now()) / 1000));
      timer.running = false;
    } else {  // iniciar/continuar (se zerou, volta pro tempo cheio)
      if (timer.remaining <= 0) timer.remaining = timer.duration;
      timer.endsAt = Date.now() + timer.remaining * 1000;
      timer.running = true;
    }
    timerSave();
    renderTimer();
    startRotation();
  }

  function timerReset() {
    timer.running = false;
    timer.remaining = timer.duration;
    timerSave();
    renderTimer();
    startRotation();
  }

  function timerPreset(min, label) {
    timer.duration = min * 60;
    timer.remaining = min * 60;
    timer.running = false;
    timer.label = label;
    timerSave();
    renderTimer();
    startRotation();
  }

  function renderTimer() {
    var disp = $("timer-display");
    if (!disp) return;  // a tela não existe nesta página
    disp.textContent = timerFmt(timer.remaining);
    disp.className = "timer-display" + (timer.running ? " running" : "") + (timer.remaining <= 0 ? " done" : "");
    var lbl = $("timer-label");
    if (lbl) lbl.textContent = timer.label + (timer.running ? "" : (timer.remaining <= 0 ? " • fim" : " • pausado"));
    var toggle = $("timer-toggle");
    if (toggle) toggle.textContent = timer.running ? "Pausar" : (timer.remaining <= 0 ? "Repetir" : "Iniciar");
    var cyc = $("timer-cycles");
    if (cyc) cyc.textContent = timer.cycles ? ("Focos concluídos: " + timer.cycles) : "";
    var presets = document.querySelectorAll(".timer-preset");
    for (var i = 0; i < presets.length; i++) {
      var on = Number(presets[i].getAttribute("data-min")) * 60 === timer.duration;
      presets[i].className = "timer-preset" + (on ? " on" : "");
    }
  }

  // Os toques nos botões não podem virar "próxima tela" nem "próximo tema".
  function bindTimerBtn(btn, fn) {
    btn.addEventListener("click", function (e) { e.stopPropagation(); fn(); });
    btn.addEventListener("touchstart", function (e) { e.stopPropagation(); });
    btn.addEventListener("mousedown", function (e) { e.stopPropagation(); });
  }

  function wireTimer() {
    var toggle = $("timer-toggle");
    if (!toggle) return;  // tela ausente
    bindTimerBtn(toggle, timerToggle);
    var reset = $("timer-reset");
    if (reset) bindTimerBtn(reset, timerReset);
    var presets = document.querySelectorAll(".timer-preset");
    for (var i = 0; i < presets.length; i++) {
      (function (p) {
        bindTimerBtn(p, function () { timerPreset(Number(p.getAttribute("data-min")), p.getAttribute("data-label")); });
      })(presets[i]);
    }
  }

  // O script roda no fim do <body>, então o DOM já existe aqui. O intervalo de 1 s
  // roda sempre (mesmo fora da tela do timer) pra atualizar o visor e disparar o fim.
  timerLoad();
  wireTimer();
  renderTimer();
  setInterval(timerTick, 1000);
