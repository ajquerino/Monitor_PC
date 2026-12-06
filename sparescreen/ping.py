"""Live network latency, for the game screen (and the top bar).

Two legs, so a laggy game can be blamed on the right thing:
- the internet: time to reach a public host (PC -> router -> internet);
- the router (the Wi-Fi/LAN leg): time to reach the default gateway.
A high router number means the Wi-Fi is the problem; a low router number with a
high internet number points at the connection beyond the house.

Measured as the time to open a TCP connection (one SYN/SYN-ACK round trip) -- not
ICMP, so it needs no admin and no locale-specific parsing of a `ping` command, and
no payload is ever sent. For the gateway, a refused connection still measures the
round trip (the RST comes back the same way), so a closed port is fine. A background
thread keeps the latest values so reading the snapshot never blocks.

The public host is a DNS resolver by default; it can be changed in the config
(`ping_host`). The router is discovered from the routing table.
"""

from __future__ import annotations

import socket
import struct
import subprocess
import sys
import threading
import time
from typing import Optional

from .shapes import Json

DEFAULT_HOST = "1.1.1.1"  # Cloudflare: fast and reliable, answers on 443
DEFAULT_PORT = 443
# Ports to try on the router: whether it answers or refuses, the round trip is the same.
GATEWAY_PORTS = (80, 443, 53)
_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)


def _gateway_windows() -> Optional[str]:
    """Default gateway via iphlpapi's GetBestRoute (the next hop to an external address)."""
    if sys.platform != "win32":
        return None
    import ctypes
    from ctypes import wintypes

    class _Row(ctypes.Structure):  # MIB_IPFORWARDROW: only the fields we read matter
        _fields_ = [("dwForwardDest", wintypes.DWORD), ("dwForwardMask", wintypes.DWORD),
                    ("dwForwardPolicy", wintypes.DWORD), ("dwForwardNextHop", wintypes.DWORD),
                    ("dwForwardIfIndex", wintypes.DWORD), ("dwForwardType", wintypes.DWORD),
                    ("dwForwardProto", wintypes.DWORD), ("dwForwardAge", wintypes.DWORD),
                    ("dwForwardNextHopAS", wintypes.DWORD), ("dwForwardMetric1", wintypes.DWORD),
                    ("dwForwardMetric2", wintypes.DWORD), ("dwForwardMetric3", wintypes.DWORD),
                    ("dwForwardMetric4", wintypes.DWORD), ("dwForwardMetric5", wintypes.DWORD)]

    dest = struct.unpack("<I", socket.inet_aton(DEFAULT_HOST))[0]
    row = _Row()
    if ctypes.windll.iphlpapi.GetBestRoute(dest, 0, ctypes.byref(row)) != 0:
        return None
    nh = int(row.dwForwardNextHop)
    return socket.inet_ntoa(struct.pack("<I", nh)) if nh else None


def _gateway_linux() -> Optional[str]:
    """Default gateway from /proc/net/route (hex, so no locale parsing)."""
    with open("/proc/net/route", encoding="ascii", errors="replace") as f:
        for line in f.read().splitlines()[1:]:
            fields = line.split()
            if len(fields) >= 4 and fields[1] == "00000000" and int(fields[3], 16) & 0x2:  # RTF_GATEWAY
                return socket.inet_ntoa(struct.pack("<I", int(fields[2], 16)))
    return None


def _gateway_unix() -> Optional[str]:
    """Default gateway on macOS/BSD: `route -n get default` prints a stable 'gateway:' line."""
    out = subprocess.run(["route", "-n", "get", "default"], capture_output=True, text=True,
                         timeout=2.0, creationflags=_NO_WINDOW)
    for line in out.stdout.splitlines():
        stripped = line.strip()
        if stripped.startswith("gateway:"):
            return stripped.split(":", 1)[1].strip() or None
    return None


def default_gateway() -> Optional[str]:
    """The LAN router's IP (the default route's next hop), or None. No admin needed."""
    try:
        if sys.platform == "win32":
            return _gateway_windows()
        if sys.platform.startswith("linux"):
            return _gateway_linux()
        return _gateway_unix()
    except Exception:
        return None


def _rtt(host: str, ports: tuple, timeout: float) -> Optional[float]:
    """Round trip to host: the time to connect, or to be refused (RST is a round trip too).
    Tries every port and keeps the fastest answer -- a port whose own daemon is slow to
    accept (a router's web admin, say) doesn't skew it. None if they all time out."""
    best: Optional[float] = None
    for port in ports:
        start = time.perf_counter()
        try:
            conn = socket.create_connection((host, port), timeout=timeout)
            conn.close()
        except ConnectionRefusedError:
            pass  # the RST came back: still a full round trip
        except OSError:
            continue  # timed out / unreachable on this port: try the next one
        ms = (time.perf_counter() - start) * 1000.0
        if best is None or ms < best:
            best = ms
    return best


class PingSource:
    name = "ping"
    INTERVAL = 2.0        # seconds between measurements
    TIMEOUT = 2.0         # a connection slower than this counts as a loss
    GATEWAY_EVERY = 15    # re-discover the router every N loops (~30s): it can change

    def __init__(self, host: str = DEFAULT_HOST, port: int = DEFAULT_PORT) -> None:
        self.host = host
        self.port = port
        self._ms: Optional[float] = None
        self._ok = False
        self._gw: Optional[str] = None
        self._gw_ms: Optional[float] = None
        self._lock = threading.Lock()
        threading.Thread(target=self._loop, daemon=True).start()

    def _loop(self) -> None:
        count = 0
        gateway: Optional[str] = None
        recent: list = []  # last few raw router readings; we show the best of them
        while True:
            if count % self.GATEWAY_EVERY == 0:
                gateway = default_gateway()
            count += 1
            ms = _rtt(self.host, (self.port,), self.TIMEOUT)  # internet: only a real connection counts
            # The router answers only on its open ports, whose daemons add scheduling jitter;
            # the best of the last three readings is the honest Wi-Fi/LAN latency.
            recent.append(_rtt(gateway, GATEWAY_PORTS, self.TIMEOUT) if gateway else None)
            recent = recent[-3:]
            vals = [v for v in recent if v is not None]
            gw_ms = min(vals) if vals else None
            with self._lock:
                self._ms = ms
                self._ok = ms is not None
                self._gw = gateway
                self._gw_ms = gw_ms
            time.sleep(self.INTERVAL)

    def read(self) -> Json:
        with self._lock:
            return {"ms": round(self._ms) if self._ms is not None else None,
                    "ok": self._ok, "host": self.host,
                    "gw_ms": round(self._gw_ms) if self._gw_ms is not None else None,
                    "gw": self._gw}
