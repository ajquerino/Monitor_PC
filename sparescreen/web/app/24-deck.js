  // ---- Deck: botões que controlam o PC --------------------------------------
  // A lista de botões vem do PC (data.deck.buttons). Cada toque manda o id do
  // botão pro PC, que executa a ação fixa dele (ver deck.py). Botões marcados com
  // "confirm" (desligar/reiniciar) pedem um segundo toque, pra não acionar sem querer.

  var deckSig = null;            // assinatura da lista atual: só reconstrói quando muda
  var deckPending = null;        // botão esperando o segundo toque de confirmação
  var deckPendingTimer = null;

  function deckClearConfirm() {
    if (deckPendingTimer) { clearTimeout(deckPendingTimer); deckPendingTimer = null; }
    if (deckPending) {
      deckPending.className = "deck-btn";
      var lbl = q(deckPending, ".deck-label");
      if (lbl) lbl.textContent = deckPending.getAttribute("data-label") || lbl.textContent;
      deckPending = null;
    }
  }

  function deckArmConfirm(btn) {
    deckClearConfirm();
    deckPending = btn;
    btn.className = "deck-btn confirm";
    var lbl = q(btn, ".deck-label");
    if (lbl) lbl.textContent = "Confirmar?";
    deckPendingTimer = setTimeout(deckClearConfirm, 3000);  // desarma sozinho em 3 s
    startRotation();
  }

  function pressDeck(action, btn, needConfirm) {
    if (needConfirm && deckPending !== btn) { deckArmConfirm(btn); return; }  // 1º toque: pede confirmação
    deckClearConfirm();
    request("POST", "deck", { action: action }, function () {});
    if (btn) {  // um feedbackzinho visual no toque
      btn.className = "deck-btn pressed";
      setTimeout(function () { btn.className = "deck-btn"; }, 180);
    }
    startRotation();  // tocar num botão = ficar aqui: reinicia a contagem
  }

  function renderDeck(deck) {
    var grid = $("deck-grid");
    if (!grid) return;
    if (!deck || !deck.buttons || !deck.buttons.length) return;
    var sig = "";
    for (var k = 0; k < deck.buttons.length; k++) {
      sig += deck.buttons[k].id + ":" + deck.buttons[k].label + ":" + deck.buttons[k].icon + "|";
    }
    if (sig === deckSig) return;  // nada mudou: não reconstrói (evita piscar a cada leitura)
    deckSig = sig;
    deckClearConfirm();
    grid.innerHTML = "";
    for (var i = 0; i < deck.buttons.length; i++) {
      (function (b) {
        var btn = el("button", "deck-btn");
        btn.setAttribute("data-label", b.label);  // guardado p/ restaurar depois do "Confirmar?"
        btn.appendChild(icon(b.icon));
        btn.appendChild(el("span", "deck-label", b.label));
        btn.addEventListener("click", function (e) { e.stopPropagation(); pressDeck(b.id, btn, b.confirm); });
        // Não deixa o toque virar "próxima tela" nem "próximo tema".
        btn.addEventListener("touchstart", function (e) { e.stopPropagation(); });
        btn.addEventListener("mousedown", function (e) { e.stopPropagation(); });
        grid.appendChild(btn);
      })(deck.buttons[i]);
    }
  }
