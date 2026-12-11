"""Stories viewer stress run (iOS simulator, Release build, local stack).

    python3.14 stress.py --label shipped --minutes 5 [--app path/to/ELORATED.app] [--seed 7]

Opens the first Home reel tile, then for N minutes mixes right taps (next),
left taps (prev), cube swipes both ways at varied speeds, fast double flicks
and short watches. Records, under .runs/<stamp>-<label>/:

- screen.mp4         the whole run (simctl recordVideo), analysed afterwards
                     for black faces and for how long the poster stays up
- shots/             a screenshot every ~7 s, plus every post-swipe sample
                     whose centre was black (black-*.jpg)
- memory.csv         phys footprint every 5 s (footprint)
- heap.csv           live object counts every 30 s (heap): AVPlayerViewController,
                     AVPlayerItem, AVPlayer, VideoView, CGImage, UIImage, ...
- device.log         simctl log stream for the app process
- events.jsonl       every gesture with its time on the recording clock
- crashes/           any ELORATED .ips written during the run
- summary.json/.md   numbers (see analyse.py)

The app is relaunched at start (cold start, Home tab). With --app the build
is installed first (the run then needs a fresh signin.py). A crash (pid gone)
is recorded with its .ips and the run stops (time to first crash); with
--relaunch-on-crash the app is relaunched and the run continues (each crash
also opens a macOS "quit unexpectedly" window on the host).
"""
from __future__ import annotations

import argparse
import asyncio
import glob
import json
import os
import random
import re
import signal
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import simdrive as sd  # noqa: E402
import analyse  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
REPORTS = os.path.expanduser("~/Library/Logs/DiagnosticReports")
HEAP_CLASSES = [
    "OrientationAVPlayerViewController",
    "AVPlayerViewController",
    "AVPlayerItemInternal",
    "AVPlayerInternal",
    "AVPlayerLayerInternal",
    "VideoView",
    "VideoPlayer",
    "CGImage",
    "UIImage",
    "_UIImageCGImageContent",
    "RCTImageView",
    "ExpoImage.ImageView",
    "SDAnimatedImageView",
]


def app_pid(udid: str) -> int | None:
    out = subprocess.run(["pgrep", "-f", f"{udid}/data/Containers/Bundle/Application/.*/ELORATED.app/ELORATED"], capture_output=True, text=True).stdout.split()
    return int(out[0]) if out else None


def footprint_mb(pid: int) -> float | None:
    out = subprocess.run(["footprint", "-p", str(pid)], capture_output=True, text=True).stdout
    m = re.search(r"Footprint:\s+([\d.]+)\s+(KB|MB|GB)", out)
    if not m:
        return None
    v = float(m.group(1))
    return v / 1024 if m.group(2) == "KB" else v * 1024 if m.group(2) == "GB" else v


def heap_counts(pid: int) -> dict:
    out = subprocess.run(["heap", str(pid)], capture_output=True, text=True, timeout=120).stdout
    counts = {c: 0 for c in HEAP_CLASSES}
    for line in out.splitlines():
        parts = line.split()
        if len(parts) < 4 or not parts[0].isdigit():
            continue
        name = parts[3]
        for c in HEAP_CLASSES:
            # Exact class, or a Swift/KVO subclass name ending in it.
            if name == c or name.endswith("." + c) or name.endswith("_" + c) and c.startswith("AV"):
                counts[c] += int(parts[0])
    return counts


class Run:
    def __init__(self, args):
        self.args = args
        self.udid = args.udid or sd.booted_udid()
        stamp = time.strftime("%Y%m%d-%H%M%S")
        self.dir = os.path.join(HERE, ".runs", f"{stamp}-{args.label}")
        os.makedirs(os.path.join(self.dir, "shots"), exist_ok=True)
        os.makedirs(os.path.join(self.dir, "crashes"), exist_ok=True)
        self.rng = random.Random(args.seed)
        self.t0 = 0.0  # recording clock origin (time.monotonic)
        self.events = open(os.path.join(self.dir, "events.jsonl"), "w")
        self.procs: list[subprocess.Popen] = []
        self.crashes: list[dict] = []
        self.black_samples: list[dict] = []
        self.pid: int | None = None
        self.started_wall = time.time()

    def t(self) -> float:
        return round(time.monotonic() - self.t0, 3)

    def ev(self, kind: str, **kw):
        self.events.write(json.dumps({"t": self.t(), "kind": kind, **kw}) + "\n")
        self.events.flush()

    # ---- setup -------------------------------------------------------------
    def install(self):
        if not self.args.app:
            return
        subprocess.run(["xcrun", "simctl", "terminate", self.udid, sd.BUNDLE_ID], capture_output=True)
        subprocess.run(["xcrun", "simctl", "install", self.udid, self.args.app], check=True)

    def relaunch(self):
        subprocess.run(["xcrun", "simctl", "terminate", self.udid, sd.BUNDLE_ID], capture_output=True)
        time.sleep(1)
        subprocess.run(["xcrun", "simctl", "launch", self.udid, sd.BUNDLE_ID], check=True, capture_output=True)
        for _ in range(20):
            self.pid = app_pid(self.udid)
            if self.pid:
                return
            time.sleep(0.5)
        raise SystemExit("app did not start")

    def start_background(self):
        log = open(os.path.join(self.dir, "device.log"), "w")
        self.procs.append(subprocess.Popen(
            ["xcrun", "simctl", "spawn", self.udid, "log", "stream", "--style", "compact", "--level", "info",
             "--predicate", 'process == "ELORATED" OR (eventMessage CONTAINS[c] "ELORATED" AND (eventMessage CONTAINS[c] "jetsam" OR eventMessage CONTAINS[c] "crash" OR eventMessage CONTAINS[c] "terminat" OR eventMessage CONTAINS[c] "exited"))'],
            stdout=log, stderr=subprocess.STDOUT))
        rec = subprocess.Popen(["xcrun", "simctl", "io", self.udid, "recordVideo", "--codec=h264", "--force", os.path.join(self.dir, "screen.mp4")],
                               stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        self.procs.append(rec)
        # The recording clock starts when simctl says it is recording.
        deadline = time.monotonic() + 15
        while time.monotonic() < deadline:
            line = rec.stdout.readline()
            if "Recording started" in line or not line:
                break
        self.t0 = time.monotonic()
        self.ev("recording_started")
        if self.args.xctrace != "none":
            tmpl = {"allocations": "Allocations", "leaks": "Leaks"}[self.args.xctrace]
            self.procs.append(subprocess.Popen(
                ["xcrun", "xctrace", "record", "--template", tmpl, "--device", self.udid, "--attach", str(self.pid),
                 "--output", os.path.join(self.dir, f"{self.args.xctrace}.trace"), "--time-limit", f"{int(self.args.minutes * 60 + 30)}s"],
                stdout=open(os.path.join(self.dir, "xctrace.log"), "w"), stderr=subprocess.STDOUT))

    def stop_background(self):
        for p in self.procs:
            if p.poll() is None:
                p.send_signal(signal.SIGINT)
        for p in self.procs:
            try:
                p.wait(timeout=180)
            except subprocess.TimeoutExpired:
                p.kill()

    # ---- samplers ----------------------------------------------------------
    async def memory_loop(self, stop: asyncio.Event):
        f = open(os.path.join(self.dir, "memory.csv"), "w")
        f.write("t_s,pid,footprint_mb\n")
        while not stop.is_set():
            pid = app_pid(self.udid)
            mb = await asyncio.to_thread(footprint_mb, pid) if pid else None
            f.write(f"{self.t()},{pid or ''},{mb if mb is not None else ''}\n")
            f.flush()
            try:
                await asyncio.wait_for(stop.wait(), timeout=self.args.mem_every)
            except asyncio.TimeoutError:
                pass

    async def heap_loop(self, stop: asyncio.Event):
        if self.args.heap_every <= 0:
            return
        f = open(os.path.join(self.dir, "heap.csv"), "w")
        f.write("t_s," + ",".join(HEAP_CLASSES) + "\n")
        while not stop.is_set():
            try:
                await asyncio.wait_for(stop.wait(), timeout=self.args.heap_every)
                break
            except asyncio.TimeoutError:
                pass
            pid = app_pid(self.udid)
            if not pid:
                continue
            t = self.t()
            try:
                c = await asyncio.to_thread(heap_counts, pid)
            except Exception:  # heap can fail while the app dies
                continue
            f.write(f"{t}," + ",".join(str(c[k]) for k in HEAP_CLASSES) + "\n")
            f.flush()

    async def shot_loop(self, stop: asyncio.Event):
        n = 0
        while not stop.is_set():
            try:
                await asyncio.wait_for(stop.wait(), timeout=self.rng.uniform(5, 10))
                break
            except asyncio.TimeoutError:
                pass
            n += 1
            bmp = os.path.join(self.dir, "shots", "periodic.bmp")
            t = self.t()
            await asyncio.to_thread(sd.screenshot_bmp, self.udid, bmp)
            await asyncio.to_thread(sd.to_jpeg, bmp, os.path.join(self.dir, "shots", f"p{n:03d}-t{int(t):04d}.jpg"))

    # ---- the viewer ---------------------------------------------------------
    async def viewer_state(self, d: sd.Driver):
        """(open, index, total) from the gesture layer's label 'Reel i of N'."""
        try:
            el = await d.find(uid="stories-gesture-layer")
        except Exception:
            return False, None, None
        if not el:
            return False, None, None
        m = re.search(r"Reel (\d+) of (\d+)(\+?)", el.get("AXLabel") or "")
        if not m:
            return True, None, None
        return True, int(m.group(1)), int(m.group(2)) + (1 if m.group(3) else 0)

    async def open_viewer(self, d: sd.Driver) -> bool:
        for _ in range(20):
            tile = await d.find(label="Watch your highlight")
            if tile:
                await d.tap_el(tile)
                self.ev("open_viewer")
                for _ in range(20):
                    await asyncio.sleep(0.3)
                    if (await self.viewer_state(d))[0]:
                        return True
            else:
                await asyncio.sleep(1)
        return False

    async def post_swipe_sample(self, d: sd.Driver, kind: str):
        """Screenshot right after a swipe; flag a black centre (no video, no poster)."""
        t = self.t()
        bmp = os.path.join(self.dir, "shots", "post.bmp")
        await asyncio.to_thread(sd.screenshot_bmp, self.udid, bmp)
        img = sd.read_bmp(bmp)
        left = sd.region_luma(img, 0.30, 0.45, 0.18, 0.15)
        right = sd.region_luma(img, 0.52, 0.45, 0.18, 0.15)
        self.ev("post_swipe_sample", after=kind, sample_t=t, luma_left=round(left, 1), luma_right=round(right, 1))
        if min(left, right) < self.args.black_luma:
            # Only a black face if the viewer is still the screen on top.
            if (await self.viewer_state(d))[0]:
                name = f"black-t{t:07.2f}-{kind}.jpg"
                await asyncio.to_thread(sd.to_jpeg, bmp, os.path.join(self.dir, "shots", name))
                self.black_samples.append({"t": t, "after": kind, "luma_left": round(left, 1), "luma_right": round(right, 1), "file": name})

    async def gesture(self, d: sd.Driver, idx: int | None, total: int | None):
        r = self.rng.random()
        # Keep the walk inside the lane: near the end lean back, near the start lean forward.
        bias = 0.0
        if idx and total:
            if idx >= total - 1:
                bias = -0.35
            elif idx <= 2:
                bias = 0.25
        y = self.rng.uniform(330, 560)  # middle of the reel, away from chrome
        if r < 0.28 + bias * 0.5:
            await d.tap(self.rng.uniform(280, 360), y)
            self.ev("tap_next")
            return "tap_next"
        if r < 0.42 + bias * 0.2:
            await d.tap(self.rng.uniform(20, 110), y)
            self.ev("tap_prev")
            return "tap_prev"
        if r < 0.62 + bias * 0.4:
            dur = self.rng.choice([0.08, 0.12, 0.2, 0.35, 0.5])
            await d.swipe(340, y, self.rng.uniform(40, 140), y + self.rng.uniform(-10, 10), dur)
            self.ev("swipe_next", duration=dur)
            return "swipe_next"
        if r < 0.82:
            dur = self.rng.choice([0.08, 0.12, 0.2, 0.35, 0.5])
            await d.swipe(50, y, self.rng.uniform(250, 350), y + self.rng.uniform(-10, 10), dur)
            self.ev("swipe_prev", duration=dur)
            return "swipe_prev"
        if r < 0.92:
            forward = self.rng.random() < (0.5 - bias)
            gap = self.rng.uniform(0.04, 0.3)
            for _ in range(2):
                if forward:
                    await d.swipe(340, y, 60, y, 0.08)
                else:
                    await d.swipe(50, y, 330, y, 0.08)
                await asyncio.sleep(gap)
            self.ev("double_flick", forward=forward, gap=round(gap, 3))
            return "double_flick"
        w = self.rng.uniform(1.0, 4.0)
        await asyncio.sleep(w)
        self.ev("watch", seconds=round(w, 2))
        return "watch"

    def check_crash(self) -> bool:
        if app_pid(self.udid):
            return False
        # ReportCrash can take several seconds; take the OLDEST report of this run not yet assigned.
        known = {c.get("source") for c in self.crashes}
        new = []
        for _ in range(20):
            reps = [p for p in glob.glob(os.path.join(REPORTS, "ELORATED*.ips")) if os.path.getmtime(p) >= self.started_wall and p not in known]
            new = sorted(reps, key=os.path.getmtime)
            if new:
                break
            time.sleep(1)
        new = new[:1]
        entry = {"t": self.t(), "source": new[0] if new else None}
        if new:
            dest = os.path.join(self.dir, "crashes", os.path.basename(new[0]))
            subprocess.run(["cp", new[0], dest])
            entry["copy"] = dest
            entry.update(analyse.crash_summary(dest))
        self.crashes.append(entry)
        self.ev("crash", **{k: v for k, v in entry.items() if k != "frames"})
        return True

    async def drive(self, d: sd.Driver, stop: asyncio.Event):
        end = time.monotonic() + self.args.minutes * 60
        counts: dict[str, int] = {}
        if not await self.open_viewer(d):
            raise SystemExit("could not open the viewer from Home")
        while time.monotonic() < end:
            if self.check_crash():
                if self.args.stop_on_crash:
                    break
                self.relaunch()
                await asyncio.sleep(4)
                await self.open_viewer(d)
                continue
            is_open, idx, total = await self.viewer_state(d)
            if not is_open:
                self.ev("viewer_closed", last_index=idx)
                await asyncio.sleep(0.8)
                if not (await self.viewer_state(d))[0]:
                    await self.open_viewer(d)
                continue
            self.ev("state", index=idx, total=total)
            kind = await self.gesture(d, idx, total)
            counts[kind] = counts.get(kind, 0) + 1
            if kind in ("swipe_next", "swipe_prev", "double_flick", "tap_next", "tap_prev"):
                await asyncio.sleep(self.rng.choice([0.05, 0.15, 0.3]))
                await self.post_swipe_sample(d, kind)
            await asyncio.sleep(self.rng.uniform(0.1, 0.9))
        self.ev("done", counts=counts)
        stop.set()
        return counts

    async def main(self):
        self.install()
        self.relaunch()
        await asyncio.sleep(self.args.settle)
        self.start_background()
        stop = asyncio.Event()
        counts = {}
        try:
            async with sd.Driver(self.udid) as d:
                samplers = [asyncio.create_task(x) for x in (self.memory_loop(stop), self.heap_loop(stop), self.shot_loop(stop))]
                try:
                    counts = await self.drive(d, stop)
                finally:
                    stop.set()
                    await asyncio.gather(*samplers, return_exceptions=True)
        finally:
            self.stop_background()
            self.events.close()
        meta = {
            "label": self.args.label, "minutes": self.args.minutes, "seed": self.args.seed, "udid": self.udid,
            "app": self.args.app, "gesture_counts": counts, "crashes": self.crashes,
            "black_post_swipe_samples": self.black_samples,
        }
        json.dump(meta, open(os.path.join(self.dir, "run.json"), "w"), indent=2)
        summary = analyse.analyse_run(self.dir, black_luma=self.args.black_luma)
        print(json.dumps(summary["headline"], indent=2))
        print(f"run dir: {self.dir}")


def parse():
    p = argparse.ArgumentParser()
    p.add_argument("--label", default="run")
    p.add_argument("--minutes", type=float, default=5)
    p.add_argument("--seed", type=int, default=7)
    p.add_argument("--udid")
    p.add_argument("--app", help="install this .app first (see build.sh)")
    p.add_argument("--settle", type=float, default=6, help="seconds after cold start before recording")
    p.add_argument("--mem-every", type=float, default=5)
    p.add_argument("--heap-every", type=float, default=30, help="0 disables heap sampling")
    p.add_argument("--xctrace", choices=["none", "allocations", "leaks"], default="none")
    p.add_argument("--black-luma", type=float, default=30)
    # Default: stop at the first crash. Every simulator app crash also opens a macOS
    # "quit unexpectedly" window on the host, so relaunching in a loop spams windows.
    p.add_argument("--stop-on-crash", action="store_true", default=True, help="(default) stop at the first crash")
    p.add_argument("--relaunch-on-crash", dest="stop_on_crash", action="store_false",
                   help="relaunch and continue after a crash (one host crash window per crash)")
    return p.parse_args()


if __name__ == "__main__":
    asyncio.run(Run(parse()).main())
