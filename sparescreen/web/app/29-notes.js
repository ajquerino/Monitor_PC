  // ---- Notas + Checklist ----------------------------------------------------
  // Um bloco de recado e uma lista de tarefas, guardados só no celular
  // (localStorage): nada vai pro PC nem pra internet. Enquanto a pessoa digita,
  // a rotação de telas fica parada pra não virar sozinha no meio da frase.

  var NOTES_TEXT_KEY = "ss-notes-text";
  var NOTES_LIST_KEY = "ss-notes-list";
  var notesList = [];  // [{ text: "...", done: false }]

  function notesLoad() {
    try {
      var t = localStorage.getItem(NOTES_TEXT_KEY);
      var box = $("notes-text");
      if (box && t) box.value = t;
    } catch (e) {}
    try {
      var raw = localStorage.getItem(NOTES_LIST_KEY);
      var arr = raw ? JSON.parse(raw) : null;
      if (arr && arr.length) {
        notesList = [];
        for (var i = 0; i < arr.length; i++) {
          if (arr[i] && typeof arr[i].text === "string") {
            notesList.push({ text: arr[i].text, done: !!arr[i].done });
          }
        }
      }
    } catch (e) {}
  }

  function notesSaveText() {
    try {
      var box = $("notes-text");
      if (box) localStorage.setItem(NOTES_TEXT_KEY, box.value);
    } catch (e) {}
  }

  function notesSaveList() {
    try { localStorage.setItem(NOTES_LIST_KEY, JSON.stringify(notesList)); } catch (e) {}
  }

  function notesAdd() {
    var input = $("notes-input");
    if (!input) return;
    var text = (input.value || "").replace(/^\s+|\s+$/g, "");  // trim (sem String.trim p/ navegador velho)
    if (!text) return;
    notesList.push({ text: text.slice(0, 120), done: false });
    input.value = "";
    notesSaveList();
    renderNotes();
  }

  function notesToggle(i) {
    if (notesList[i]) { notesList[i].done = !notesList[i].done; notesSaveList(); renderNotes(); }
  }

  function notesRemove(i) {
    notesList.splice(i, 1);
    notesSaveList();
    renderNotes();
  }

  function renderNotes() {
    var box = $("notes-list");
    if (!box) return;  // a tela não existe nesta página
    while (box.firstChild) box.removeChild(box.firstChild);
    for (var i = 0; i < notesList.length; i++) {
      (function (idx, item) {
        var li = document.createElement("li");
        li.className = "notes-item" + (item.done ? " done" : "");

        var mark = document.createElement("span");
        mark.className = "notes-mark";
        mark.textContent = item.done ? "✓" : "○";

        var label = document.createElement("span");
        label.className = "notes-label";
        label.textContent = item.text;  // textContent: texto da pessoa nunca vira HTML

        var del = document.createElement("button");
        del.className = "notes-del";
        del.textContent = "×";

        // Tocar no item marca/desmarca; tocar no × remove. Nenhum dos dois pode
        // virar "próxima tela" (por isso o stopPropagation).
        bindTimerBtn(li, function () { notesToggle(idx); });
        bindTimerBtn(del, function () { notesRemove(idx); });

        li.appendChild(mark);
        li.appendChild(label);
        li.appendChild(del);
        box.appendChild(li);
      })(i, notesList[i]);
    }
    var empty = $("notes-empty");
    if (empty) empty.style.display = notesList.length ? "none" : "block";
  }

  // Um toque num campo de texto não pode virar troca de tela, e a rotação para
  // enquanto o campo está em foco (senão giraria no meio da digitação).
  function wireNotesField(el) {
    if (!el) return;
    el.addEventListener("touchstart", function (e) { e.stopPropagation(); });
    el.addEventListener("mousedown", function (e) { e.stopPropagation(); });
    el.addEventListener("focus", function () { stopRotation(); });
    el.addEventListener("blur", function () { startRotation(); });
  }

  function wireNotes() {
    var box = $("notes-text");
    if (!box) return;  // tela ausente
    wireNotesField(box);
    box.addEventListener("input", notesSaveText);

    var input = $("notes-input");
    wireNotesField(input);
    if (input) {
      input.addEventListener("keydown", function (e) {
        if (e.keyCode === 13) { e.preventDefault(); notesAdd(); }  // Enter adiciona
      });
    }
    var add = $("notes-add-btn");
    if (add) bindTimerBtn(add, notesAdd);
  }

  // O script roda no fim do <body>, então o DOM já existe aqui.
  notesLoad();
  wireNotes();
  renderNotes();
