  // ---- Music screen & game media bar -----------------------------------------

  var musicStatus = "";  // "playing" or "paused", from the last reading (or the last press)

  // All play/pause icons (Music screen and the game media bar) follow the status.
  function setPlayIcon() {
    var href = musicStatus === "paused" ? "#i-play" : "#i-pause";
    var uses = document.getElementsByClassName("mc-play-icon");
    for (var i = 0; i < uses.length; i++) {
      uses[i].setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", href);
    }
  }

  // Previous, play/pause and next: sent to the PC, which passes them to the player.
  function pressMusic(action) {
    request("POST", "media", { action: action }, function () {});
    if (action === "play_pause") {  // show it right away; the next reading confirms it
      musicStatus = musicStatus === "paused" ? "playing" : "paused";
      setPlayIcon();
    }
    startRotation();  // pressing a button means staying here: start the countdown again
  }

  // Every media button, on the Music screen and on the game media bar.
  var allMediaButtons = document.getElementsByClassName("mc");
  for (var mb = 0; mb < allMediaButtons.length; mb++) {
    (function (button) {
      button.addEventListener("click", function (e) {
        e.stopPropagation();  // not a tap on the screen (next screen)
        if (!button.disabled) pressMusic(button.getAttribute("data-action"));
      });
      // Nor the start of a long press (next theme).
      button.addEventListener("touchstart", function (e) { e.stopPropagation(); });
      button.addEventListener("mousedown", function (e) { e.stopPropagation(); });
    })(allMediaButtons[mb]);
  }

  // Enable/disable a container's buttons from the player's "controls"; returns if any are on.
  function applyControls(container, controls) {
    controls = controls || {};
    var buttons = container.getElementsByTagName("button"), any = false;
    for (var i = 0; i < buttons.length; i++) {
      var on = !!controls[buttons[i].getAttribute("data-action")];
      buttons[i].disabled = !on;
      any = any || on;
    }
    return any;
  }

  function renderMusic(media) {
    if (!media || !media.playing || !media.title) return;
    var card = $("music-art").parentNode.parentNode;
    card.className = "card music" + (media.status === "paused" ? " paused" : "");
    setImage($("music-art"), $("music-art").parentNode, "has-art", media.art);
    setImage($("music-app-icon"), $("music-app-icon").parentNode, "has-icon", media.app_icon);
    $("music-app").textContent = media.app || "";
    $("music-title").textContent = media.title;
    $("music-artist").textContent = media.artist || "";
    $("music-album").textContent = media.album || "";
    var hasTime = known(media.position) && media.duration;
    $("music-bar").parentNode.style.display = hasTime ? "" : "none";
    $("music-bar").style.width = hasTime ? Math.min(100, 100 * media.position / media.duration) + "%" : "0";
    $("music-pos").textContent = hasTime ? minutes(media.position) : "";
    $("music-dur").textContent = hasTime ? minutes(media.duration) : (media.status === "paused" ? "pausado" : "");
    musicStatus = media.status;
    var any = applyControls($("music-controls"), media.controls);
    $("music-controls").style.display = any ? "" : "none";
    setPlayIcon();
  }

  // Compact media controls on the Jogo screen: pause the movie/Spotify without leaving the game.
  function renderGameMedia(media) {
    var bar = $("game-media");
    if (!bar) return;
    var on = !!(media && media.playing && media.title);
    bar.style.display = on ? "" : "none";
    if (!on) return;
    bar.className = "card game-media" + (media.status === "paused" ? " paused" : "");
    setImage($("gm-art"), $("gm-art").parentNode, "has-art", media.art);
    $("gm-title").textContent = media.title;
    $("gm-app").textContent = media.app || "";
    musicStatus = media.status;
    applyControls($("game-media-controls"), media.controls);
    setPlayIcon();
  }
