"""Thin fb-idb + simctl driver shared by the stress run and the sign-in step.

The `idb` console script is broken on Python 3.14 (no event loop in the main
thread), so this talks to idb's gRPC client directly, through ONE persistent
connection (a few ms per gesture instead of ~0.7 s per `idb` process).
Coordinates are points on a 390x844 reference screen, scaled to the device.
"""
from __future__ import annotations

import asyncio
import json
import struct
import subprocess
from dataclasses import dataclass
from typing import Optional

from idb.grpc.management import ClientManager  # fb-idb

REF_W, REF_H = 390.0, 844.0
BUNDLE_ID = "com.elorated.mobile"


@dataclass
class Screen:
    w: float  # points
    h: float
    scale: float


def booted_udid() -> str:
    out = json.loads(subprocess.check_output(["xcrun", "simctl", "list", "devices", "booted", "-j"]))
    for devs in out["devices"].values():
        for d in devs:
            if d.get("state") == "Booted":
                return d["udid"]
    raise SystemExit("no booted simulator")


def screenshot_bmp(udid: str, path: str) -> None:
    subprocess.run(["xcrun", "simctl", "io", udid, "screenshot", "--type=bmp", path], check=True, capture_output=True)


def read_bmp(path: str):
    """Minimal BMP reader (simctl writes 32-bit BGRA, bottom-up or top-down)."""
    with open(path, "rb") as f:
        data = f.read()
    off = struct.unpack_from("<I", data, 10)[0]
    w, h = struct.unpack_from("<ii", data, 18)
    bpp = struct.unpack_from("<H", data, 28)[0]
    top_down = h < 0
    h = abs(h)
    bpp_bytes = bpp // 8
    row = ((w * bpp + 31) // 32) * 4
    return data, off, w, h, bpp_bytes, row, top_down


def region_luma(img, fx: float, fy: float, fw: float, fh: float, step: int = 6) -> float:
    """Mean luma (0..255) of a box given as fractions of the image."""
    data, off, w, h, bpp, row, top_down = img
    x0, x1 = int(fx * w), int((fx + fw) * w)
    y0, y1 = int(fy * h), int((fy + fh) * h)
    tot = n = 0
    for y in range(y0, y1, step):
        ry = y if top_down else (h - 1 - y)
        base = off + ry * row
        for x in range(x0, x1, step):
            p = base + x * bpp
            b, g, r = data[p], data[p + 1], data[p + 2]
            tot += 0.299 * r + 0.587 * g + 0.114 * b
            n += 1
    return tot / max(n, 1)


def to_jpeg(bmp: str, jpg: str) -> None:
    subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "60", "-Z", "900", bmp, "--out", jpg], check=True, capture_output=True)


class Driver:
    def __init__(self, udid: str):
        self.udid = udid
        self._cm = None
        self.client = None
        self.screen = Screen(402, 874, 3)

    async def __aenter__(self):
        self._cm = ClientManager().from_udid(udid=self.udid)
        self.client = await self._cm.__aenter__()
        # Screen size in points from a screenshot (pixels / scale 3 on Pro phones).
        tmp = f"/tmp/simdrive-{self.udid}.bmp"
        screenshot_bmp(self.udid, tmp)
        _, _, w, h, *_ = read_bmp(tmp)
        self.screen = Screen(w / 3.0, h / 3.0, 3.0)
        return self

    async def __aexit__(self, *exc):
        await self._cm.__aexit__(*exc)

    def pt(self, x: float, y: float):
        return (round(x / REF_W * self.screen.w), round(y / REF_H * self.screen.h))

    async def tap(self, x: float, y: float, duration: Optional[float] = None):
        px, py = self.pt(x, y)
        await self.client.tap(px, py, duration)

    async def swipe(self, x0, y0, x1, y1, duration: float, delta: Optional[int] = None):
        await self.client.swipe(self.pt(x0, y0), self.pt(x1, y1), duration, delta)

    async def text(self, s: str):
        await self.client.text(s)

    async def ax(self) -> list:
        info = await self.client.accessibility_info(point=None, nested=False)
        return json.loads(info.json)

    async def find(self, uid: Optional[str] = None, label: Optional[str] = None):
        for el in await self.ax():
            if uid and el.get("AXUniqueId") == uid:
                return el
            if label and (el.get("AXLabel") or "").lower().startswith(label.lower()):
                return el
        return None

    async def tap_el(self, el):
        f = el["frame"]
        await self.client.tap(f["x"] + f["width"] / 2, f["y"] + f["height"] / 2)
