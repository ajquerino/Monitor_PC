"""Game FPS from RTSS (RivaTuner Statistics Server), on Windows.

RTSS hooks a game's own present calls (the way driver-level overlays do) instead of
reading Windows' frame-event tracing (ETW). So it still reports FPS for games whose
anti-cheat blocks ETW, and thus blocks PresentMon (Battlefield's Javelin, for one).

RTSS is a separate, free program the user installs and runs (it comes with MSI
Afterburner, or on its own). SpareScreen only reads its shared memory, read-only, and
never asks it to draw anything or starts it. When RTSS isn't running, this reads nothing
and FPS falls back to PresentMon.
"""

from __future__ import annotations

import struct
import sys

MAPPING = "RTSSSharedMemoryV2"
SIGNATURE = 0x52545353  # the DWORD RTSS writes at the start of its shared memory

# Fields inside each RTSS_SHARED_MEMORY_APP_ENTRY. The entry is larger and its tail
# changes between RTSS versions, so the entry size comes from the header and only these
# first, stable fields are read (checked against RTSS 7.3's shared memory).
_PID = 0      # DWORD dwProcessID
_TIME0 = 268  # DWORD dwTime0:  start of RTSS's framerate window (ms)
_TIME1 = 272  # DWORD dwTime1:  end of that window (ms)
_FRAMES = 276  # DWORD dwFrames: frames counted in the window


def _mapping() -> bytes | None:
    """The RTSS shared-memory block, or None when RTSS isn't running (Windows only)."""
    if sys.platform != "win32":
        return None
    import ctypes
    from ctypes import wintypes

    kernel32 = ctypes.windll.kernel32
    kernel32.OpenFileMappingW.restype = wintypes.HANDLE
    kernel32.MapViewOfFile.restype = ctypes.c_void_p
    handle = kernel32.OpenFileMappingW(0x0004, False, MAPPING)  # FILE_MAP_READ
    if not handle:
        return None  # RTSS not running (or its memory not created yet)
    try:
        view = kernel32.MapViewOfFile(handle, 0x0004, 0, 0, 0)
        if not view:
            return None
        try:
            sig, _ver, entry_size, arr_off, arr_size = struct.unpack("<5I", ctypes.string_at(view, 20))
            if sig != SIGNATURE or not entry_size or not arr_size:
                return None  # not the shared memory we expect
            return ctypes.string_at(view, arr_off + arr_size * entry_size)
        finally:
            kernel32.UnmapViewOfFile(ctypes.c_void_p(view))
    finally:
        kernel32.CloseHandle(handle)


def fps_for(pid: int) -> float | None:
    """The FPS RTSS reports for this process (the game's), or None when RTSS isn't
    running or hasn't hooked it. A single read gives the current rate: RTSS keeps a
    rolling window, so FPS is its frames over (dwTime1 - dwTime0)."""
    data = _mapping()
    if not data:
        return None
    try:
        _sig, _ver, entry_size, arr_off, arr_size = struct.unpack_from("<5I", data, 0)
    except struct.error:
        return None
    for i in range(arr_size):
        base = arr_off + i * entry_size
        if base + _FRAMES + 4 > len(data):
            break
        if struct.unpack_from("<I", data, base + _PID)[0] != pid:
            continue
        t0, t1 = struct.unpack_from("<II", data, base + _TIME0)
        frames = struct.unpack_from("<I", data, base + _FRAMES)[0]
        if t1 > t0 and frames:
            return float(frames * 1000.0 / (t1 - t0))
        return None  # hooked, but no frames in the current window (paused, menu...)
    return None


def available() -> bool:
    """True when RTSS is running and its shared memory can be read."""
    return _mapping() is not None
