"""The Deck screen: buttons on the phone that act on this PC.

Built-in buttons (volume, media keys, lock, screenshot, sleep) plus the user's own
custom buttons (added in the PC window): open a program/file/URL, or send a keyboard
shortcut.

Security: the phone only names a button *id*; the PC runs the one fixed action mapped
to it (built-in here, custom from the config, which only the PC window can edit). A
device allowed to press buttons can't run anything else and never sends a path or a
key combo over the network. Windows only for now (OS virtual keys and power API).
"""

from __future__ import annotations

import ctypes
import os
import subprocess
import sys
import webbrowser

from .shapes import Json

# Windows virtual-key codes for the media/volume keys. These are global: they work
# even while a game is in the foreground, which is the whole point.
_VK = {
    "vol_down": 0xAE,    # VK_VOLUME_DOWN
    "vol_up": 0xAF,      # VK_VOLUME_UP
    "mute": 0xAD,        # VK_VOLUME_MUTE
    "prev": 0xB1,        # VK_MEDIA_PREV_TRACK
    "play_pause": 0xB3,  # VK_MEDIA_PLAY_PAUSE
    "next": 0xB0,        # VK_MEDIA_NEXT_TRACK
}
_KEYEVENTF_EXTENDEDKEY = 0x0001
_KEYEVENTF_KEYUP = 0x0002
_VK_LWIN = 0x5B
_VK_SHIFT = 0x10
_VK_S = 0x53

# For custom "hotkey" buttons: modifier and named keys -> virtual-key codes.
_MODS = {"ctrl": 0x11, "control": 0x11, "alt": 0x12, "shift": 0x10, "win": 0x5B, "cmd": 0x5B, "meta": 0x5B}
_NAMED = {"enter": 0x0D, "return": 0x0D, "esc": 0x1B, "escape": 0x1B, "tab": 0x09, "space": 0x20,
          "backspace": 0x08, "delete": 0x2E, "del": 0x2E, "home": 0x24, "end": 0x23,
          "pageup": 0x21, "pagedown": 0x22, "up": 0x26, "down": 0x28, "left": 0x25, "right": 0x27,
          "prtsc": 0x2C, "printscreen": 0x2C}
for _i in range(1, 13):
    _NAMED["f" + str(_i)] = 0x70 + (_i - 1)

# Built-in buttons, in grid order: id (the action), label (pt-BR) and icon (#i-<icon>).
# "confirm" marks the ones that need a second tap on the phone (they power the PC off).
BUTTONS: list[Json] = [
    {"id": "vol_down", "label": "Volume -", "icon": "vol-down"},
    {"id": "mute", "label": "Mudo", "icon": "vol-mute"},
    {"id": "vol_up", "label": "Volume +", "icon": "vol-up"},
    {"id": "prev", "label": "Anterior", "icon": "prev"},
    {"id": "play_pause", "label": "Play/Pause", "icon": "play"},
    {"id": "next", "label": "Próxima", "icon": "next"},
    {"id": "snip", "label": "Print", "icon": "camera"},
    {"id": "lock", "label": "Bloquear", "icon": "lock"},
    {"id": "sleep", "label": "Suspender", "icon": "moon"},
    {"id": "restart", "label": "Reiniciar", "icon": "restart", "confirm": True},
    {"id": "shutdown", "label": "Desligar", "icon": "power", "confirm": True},
]


def _tap(vk: int) -> None:
    """Press and release a single virtual key."""
    if sys.platform != "win32":
        return
    user32 = ctypes.windll.user32
    user32.keybd_event(vk, 0, _KEYEVENTF_EXTENDEDKEY, 0)
    user32.keybd_event(vk, 0, _KEYEVENTF_EXTENDEDKEY | _KEYEVENTF_KEYUP, 0)


def _snip() -> None:
    """Win+Shift+S: the Windows screenshot / region tool."""
    if sys.platform != "win32":
        return
    user32 = ctypes.windll.user32
    for vk in (_VK_LWIN, _VK_SHIFT, _VK_S):
        user32.keybd_event(vk, 0, 0, 0)
    for vk in (_VK_S, _VK_SHIFT, _VK_LWIN):
        user32.keybd_event(vk, 0, _KEYEVENTF_KEYUP, 0)


def _press_combo(vks: list[int]) -> None:
    """Press all keys down (in order) then release them (reverse order): a shortcut."""
    if sys.platform != "win32":
        return
    user32 = ctypes.windll.user32
    for vk in vks:
        user32.keybd_event(vk, 0, 0, 0)
    for vk in reversed(vks):
        user32.keybd_event(vk, 0, _KEYEVENTF_KEYUP, 0)


def _parse_hotkey(spec: str) -> list[int]:
    """'ctrl+shift+m' -> [VK_CONTROL, VK_SHIFT, 0x4D]. Unknown parts are ignored."""
    vks: list[int] = []
    for part in spec.lower().split("+"):
        part = part.strip()
        if not part:
            continue
        if part in _MODS:
            vks.append(_MODS[part])
        elif part in _NAMED:
            vks.append(_NAMED[part])
        elif len(part) == 1:
            vks.append(ord(part.upper()))  # a-z, 0-9 map straight to their virtual key
    return vks


def _shutdown(restart: bool) -> None:
    """Power the PC off (or reboot it). Immediate: the phone asks for a second tap first."""
    if sys.platform != "win32":
        return
    flag = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    subprocess.Popen(["shutdown", "/r" if restart else "/s", "/t", "0"], creationflags=flag)


def _launch(target: str) -> None:
    """Open a program, file, folder or URL."""
    if sys.platform == "win32":
        os.startfile(target)  # Windows handles exe/file/folder/URL
    elif target[:4].lower() == "http":
        webbrowser.open(target)
    else:
        subprocess.Popen(["open" if sys.platform == "darwin" else "xdg-open", target])


class Deck:
    """A data source (its button list rides in every snapshot, as data.deck) that also
    runs a button press for POST /deck. `config` supplies the user's custom buttons."""

    name = "deck"

    def __init__(self, config: object = None) -> None:
        self.config = config

    def _custom(self) -> list[Json]:
        try:
            return self.config.deck_buttons() if self.config else []  # type: ignore[attr-defined]
        except Exception:
            return []

    def read(self) -> Json:
        buttons = list(BUTTONS)
        for b in self._custom():
            buttons.append({"id": b["id"], "label": b["label"], "icon": b["icon"]})  # no target over the wire
        return {"available": sys.platform == "win32", "buttons": buttons}

    def press(self, action: str) -> bool:
        if sys.platform != "win32":
            return False
        try:
            if action in _VK:
                _tap(_VK[action])
            elif action == "snip":
                _snip()
            elif action == "lock":
                ctypes.windll.user32.LockWorkStation()
            elif action == "sleep":
                ctypes.windll.powrprof.SetSuspendState(False, False, False)
            elif action == "shutdown":
                _shutdown(False)
            elif action == "restart":
                _shutdown(True)
            else:
                return self._press_custom(action)
        except Exception:
            return False
        return True

    def _press_custom(self, action: str) -> bool:
        found = next((b for b in self._custom() if b["id"] == action), None)
        if not found:
            return False
        try:
            if found["type"] == "launch":
                _launch(found["target"])
            elif found["type"] == "hotkey":
                vks = _parse_hotkey(found["target"])
                if not vks:
                    return False
                _press_combo(vks)
            else:
                return False
        except Exception:
            return False
        return True
