"""Post-run analysis for stress.py (also runnable alone: python3 analyse.py <run dir>).

Reads memory.csv, heap.csv, events.jsonl, run.json and screen.mp4 and writes
summary.json and summary.md:

- memory: first, last, peak, least-squares slope in MB/min (per app process);
- heap: first / last / max live count per class;
- black faces from the recording (15 fps): frames whose centre-left or
  centre-right box is darker than --black-luma while the viewer is up, merged
  into episodes (the seeded reels are bright flat colours, so a dark centre is
  a face with neither a video frame nor a poster);
- poster hold after a swipe or tap BACK (and forward, for comparison): time
  from the gesture until the moving test band at the top of the synthetic
  reel moves again (the poster is a still of the same reel, so "no motion"
  is poster or blank);
- crashes: exception, termination reason and the crashed thread's top frames.
"""
from __future__ import annotations

import json
import os
import statistics
import subprocess
import sys

W, H, FPS = 90, 196, 15


def crash_summary(path: str) -> dict:
    try:
        raw = open(path).read()
        head, body = raw.split("\n", 1)
        b = json.loads(body)
    except Exception as e:  # noqa: BLE001
        return {"parse_error": str(e)}
    images = b.get("usedImages", [])
    out = {
        "exception": b.get("exception"),
        "termination": b.get("termination"),
        "faulting_thread": b.get("faultingThread"),
    }
    threads = b.get("threads", [])
    th = next((t for t in threads if t.get("triggered")), threads[b.get("faultingThread", 0)] if threads else None)
    frames = []
    for f in (th or {}).get("frames", [])[:15]:
        img = images[f["imageIndex"]] if f.get("imageIndex") is not None and f["imageIndex"] < len(images) else {}
        frames.append(f"{img.get('name', '?')} {f.get('symbol', hex(f.get('imageOffset', 0)))}")
    out["frames"] = frames
    # An uncaught NSException: the throwing frames matter more than abort().
    leb = b.get("lastExceptionBacktrace") or []
    if leb:
        out["frames"] = [
            f"{images[f['imageIndex']].get('name', '?') if f.get('imageIndex') is not None and f['imageIndex'] < len(images) else '?'} {f.get('symbol', hex(f.get('imageOffset', 0)))}"
            for f in leb[2:16]
        ]
        out["abort_frames"] = frames
    out["captureTime"] = b.get("captureTime")
    out["procLaunch"] = b.get("procLaunch")
    if th and th.get("queue"):
        out["queue"] = th["queue"]
    asi = b.get("asi")
    if asi:
        out["asi"] = asi
    return out


def slope_mb_per_min(rows):
    if len(rows) < 3:
        return None
    xs = [r[0] / 60 for r in rows]
    ys = [r[1] for r in rows]
    mx, my = statistics.mean(xs), statistics.mean(ys)
    den = sum((x - mx) ** 2 for x in xs)
    return round(sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / den, 2) if den else None


def read_memory(d):
    rows = []
    p = os.path.join(d, "memory.csv")
    if not os.path.exists(p):
        return {}
    for line in open(p).read().splitlines()[1:]:
        t, pid, mb = line.split(",")
        if mb:
            rows.append((float(t), float(mb), pid))
    if not rows:
        return {}
    by_pid = {}
    for t, mb, pid in rows:
        by_pid.setdefault(pid, []).append((t, mb))
    first_pid = rows[0][2]
    main = by_pid[first_pid]
    return {
        "samples": len(rows),
        "first_mb": main[0][1],
        "last_mb": main[-1][1],
        "peak_mb": max(r[1] for r in rows),
        "peak_t_s": max(rows, key=lambda r: r[1])[0],
        "slope_mb_per_min": slope_mb_per_min(main),
        "processes": len(by_pid),
        # One entry per app process (a crash starts a new one): lifetime, start, peak, slope.
        "per_process": [
            {"pid": pid, "from_s": v[0][0], "to_s": v[-1][0], "start_mb": v[0][1], "peak_mb": max(x[1] for x in v),
             "end_mb": v[-1][1], "slope_mb_per_min": slope_mb_per_min(v)}
            for pid, v in by_pid.items()
        ],
        "series": [(t, mb) for t, mb, _ in rows],
    }


def read_heap(d):
    p = os.path.join(d, "heap.csv")
    if not os.path.exists(p):
        return {}
    lines = open(p).read().splitlines()
    if len(lines) < 2:
        return {}
    cols = lines[0].split(",")
    data = [list(map(float, l.split(","))) for l in lines[1:]]
    out = {"samples": len(data), "t_s": [r[0] for r in data]}
    for i, c in enumerate(cols[1:], 1):
        vals = [int(r[i]) for r in data]
        out[c] = {"first": vals[0], "last": vals[-1], "max": max(vals), "series": vals}
    return out


def read_events(d):
    p = os.path.join(d, "events.jsonl")
    return [json.loads(l) for l in open(p)] if os.path.exists(p) else []


def video_frames(d):
    """Per frame (t, centre-left luma, centre-right luma, band motion)."""
    mp4 = os.path.join(d, "screen.mp4")
    if not os.path.exists(mp4) or os.path.getsize(mp4) < 1000:
        return []
    proc = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", mp4, "-vf", f"fps={FPS},scale={W}:{H},format=gray", "-f", "rawvideo", "-"],
        capture_output=True,
    )
    buf = proc.stdout
    n = len(buf) // (W * H)
    out = []
    prev_band = None

    def box(fr, x0, y0, x1, y1):
        tot = cnt = 0
        for y in range(int(y0 * H), int(y1 * H)):
            row = y * W
            for x in range(int(x0 * W), int(x1 * W)):
                tot += fr[row + x]
                cnt += 1
        return tot / max(cnt, 1)

    for i in range(n):
        fr = buf[i * W * H:(i + 1) * W * H]
        left = box(fr, 0.30, 0.45, 0.48, 0.60)
        right = box(fr, 0.52, 0.45, 0.70, 0.60)
        band = bytes(fr[int(0.10 * H) * W:int(0.28 * H) * W])
        motion = 0.0
        if prev_band is not None:
            motion = sum(abs(a - b) for a, b in zip(band[::3], prev_band[::3])) / (len(band) / 3)
        prev_band = band
        out.append((i / FPS, left, right, motion))
    return out


def estimate_offset(frames, events, thr):
    """Seconds to ADD to an event time to get its video time.

    simctl's recording clock does not start exactly when it prints "Recording
    started", so align on the post-gesture screenshots: each has a time and a
    measured centre luma; pick the shift whose video frames agree best with them.
    """
    samples = [(e["sample_t"], min(e["luma_left"], e["luma_right"]) < thr) for e in events if e["kind"] == "post_swipe_sample"]
    if not frames or len(samples) < 5:
        return 0.0, None
    best = (-1, 0.0)
    for k in range(-60, 61):  # -4..+4 s at 1/15 s
        off = k / FPS
        agree = 0
        for t, black in samples:
            i = int(round((t + off) * FPS))
            if 0 <= i < len(frames):
                fb = min(frames[i][1], frames[i][2]) < thr
                agree += fb == black
        if agree > best[0]:
            best = (agree, off)
    return round(best[1], 3), round(best[0] / len(samples), 3)


def shift_events(events, off):
    out = []
    for e in events:
        e = dict(e)
        e["t"] = e["t"] + off
        if "sample_t" in e:
            e["sample_t"] = e["sample_t"] + off
        out.append(e)
    return out


def viewer_open_mask(frames, events):
    """True where the viewer is believed to be on screen (from the run's events)."""
    marks = []  # (t, open?)
    for e in events:
        k = e["kind"]
        if k in ("state", "post_swipe_sample", "tap_next", "tap_prev", "swipe_next", "swipe_prev", "double_flick", "watch"):
            marks.append((e["t"], True))
        elif k in ("viewer_closed", "crash"):
            marks.append((e["t"] - 1.5, False))
        elif k == "open_viewer":
            marks.append((e["t"], False))
            marks.append((e["t"] + 1.5, True))
    marks.sort()
    mask = []
    j = 0
    state = False
    last_open = -99.0
    for t, *_ in frames:
        while j < len(marks) and marks[j][0] <= t:
            state = marks[j][1]
            if state:
                last_open = marks[j][0]
            j += 1
        # A belief older than 3 s is not trusted (the viewer may have closed by itself).
        mask.append(state and t - last_open < 3.0)
    return mask


def black_episodes(frames, mask, thr):
    eps = []
    cur = None
    for (t, l, r, _), m in zip(frames, mask):
        black = m and min(l, r) < thr
        if black and cur is None:
            cur = [t, t, min(l, r)]
        elif black:
            cur[1] = t
            cur[2] = min(cur[2], l, r)
        elif cur is not None:
            eps.append({"start_s": round(cur[0], 2), "dur_ms": round((cur[1] - cur[0]) * 1000 + 1000 / FPS), "min_luma": round(cur[2], 1)})
            cur = None
    if cur:
        eps.append({"start_s": round(cur[0], 2), "dur_ms": round((cur[1] - cur[0]) * 1000 + 1000 / FPS), "min_luma": round(cur[2], 1)})
    return eps


def poster_holds(frames, events, kinds, motion_thr=2.0):
    """Seconds from each `kinds` gesture until the reel's band moves again (2 frames)."""
    gest = [e for e in events if e["kind"] in ("tap_next", "tap_prev", "swipe_next", "swipe_prev", "double_flick", "viewer_closed", "open_viewer")]
    out = []
    for i, e in enumerate(gest):
        if e["kind"] not in kinds:
            continue
        nxt = gest[i + 1]["t"] if i + 1 < len(gest) else e["t"] + 10
        start = e["t"] + 0.5  # past the cube turn's own motion
        hit = None
        run = 0
        for t, _, _, mo in frames:
            if t < start:
                continue
            if t >= nxt:
                break
            run = run + 1 if mo > motion_thr else 0
            if run >= 2:
                hit = t - (1 / FPS) - e["t"]
                break
        out.append({"t": e["t"], "kind": e["kind"], "hold_s": round(hit, 2) if hit is not None else None, "window_s": round(nxt - e["t"], 2)})
    return out


def pct(vals, q):
    if not vals:
        return None
    s = sorted(vals)
    return round(s[min(len(s) - 1, int(q * (len(s) - 1) + 0.5))], 2)


def hold_stats(holds):
    measured = [h["hold_s"] for h in holds if h["hold_s"] is not None]
    # No motion before the next gesture in a window of at least 2 s: still showing poster or blank.
    unresolved = [h for h in holds if h["hold_s"] is None and h["window_s"] >= 2.0]
    return {
        "gestures": len(holds),
        "measured": len(measured),
        "median_s": pct(measured, 0.5),
        "p90_s": pct(measured, 0.9),
        "max_s": max(measured) if measured else None,
        "no_motion_within_window_2s_plus": len(unresolved),
    }


def analyse_run(d, black_luma=30.0):
    run = json.load(open(os.path.join(d, "run.json"))) if os.path.exists(os.path.join(d, "run.json")) else {}
    events = read_events(d)
    mem = read_memory(d)
    heap = read_heap(d)
    frames = video_frames(d)
    offset, agreement = estimate_offset(frames, events, black_luma)
    vevents = shift_events(events, offset)
    mask = viewer_open_mask(frames, vevents)
    eps = black_episodes(frames, mask, black_luma)
    back = poster_holds(frames, vevents, ("swipe_prev", "tap_prev"))
    fwd = poster_holds(frames, vevents, ("swipe_next", "tap_next"))
    viewer_frames = sum(mask)
    head = {
        "label": run.get("label"),
        "minutes": run.get("minutes"),
        "crashed": bool(run.get("crashes")),
        "crash_count": len(run.get("crashes", [])),
        "crashes": [{k: c.get(k) for k in ("t", "exception", "termination", "frames", "copy", "procLaunch", "captureTime")} for c in run.get("crashes", [])],
        "gestures": run.get("gesture_counts"),
        "viewer_closed_events": sum(1 for e in events if e["kind"] == "viewer_closed"),
        "memory": {k: v for k, v in mem.items() if k != "series"},
        "heap_last_max": {k: (v["first"], v["last"], v["max"]) for k, v in heap.items() if isinstance(v, dict)},
        "black_post_swipe_screenshots": len(run.get("black_post_swipe_samples", [])),
        "post_swipe_screenshots": sum(1 for e in events if e["kind"] == "post_swipe_sample"),
        "video_viewer_seconds": round(viewer_frames / FPS, 1),
        "video_clock_offset_s": offset,
        "video_screenshot_agreement": agreement,
        "black_episodes": len(eps),
        "black_episodes_over_200ms": sum(1 for e in eps if e["dur_ms"] > 200),
        "black_ms_total": sum(e["dur_ms"] for e in eps),
        "poster_hold_after_back": hold_stats(back),
        "poster_hold_after_forward": hold_stats(fwd),
    }
    summary = {"headline": head, "black_episodes": eps, "holds_back": back, "holds_forward": fwd,
               "memory_series": mem.get("series", []), "heap": heap,
               "black_post_swipe_samples": run.get("black_post_swipe_samples", [])}
    json.dump(summary, open(os.path.join(d, "summary.json"), "w"), indent=2)
    with open(os.path.join(d, "summary.md"), "w") as f:
        f.write(f"# Stories stress run: {head['label']}\n\n```json\n{json.dumps(head, indent=2)}\n```\n\n")
        f.write("## Black episodes (from screen.mp4, viewer up)\n\n")
        for e in eps:
            f.write(f"- t={e['start_s']}s, {e['dur_ms']} ms, min luma {e['min_luma']}\n")
        f.write("\n## Memory (t s, footprint MB)\n\n")
        for t, mb in mem.get("series", []):
            f.write(f"- {t}: {mb}\n")
    return summary


if __name__ == "__main__":
    s = analyse_run(sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 30.0)
    print(json.dumps(s["headline"], indent=2))
