#!/usr/bin/env python3
"""Merge the Dec 9 "Stories viewer" page into a FRESH copy of the canvas index.

Usage: python3 build_canvas.py <fresh canvas.json> <out canvas.json>

Adds page `stories-viewer` ("Proposed (Dec 9 Stories viewer)"), its boards (sizes and titles from
boards.json, written by gen.py), the row-title notes (`sv-row-N`) and order entries. Every key outside this page is copied unchanged.

Refuses to run (AssertionError, nothing written) if:
- boards.json is missing, or a board file on disk has no size;
- any P-SV board or sv-row note already sits on another page;
- any board already on this page is not a P-SV board (somebody else's work);
- a row cannot resolve its board ids exactly once.
Re-running against an index that already has this page replaces only this page's own entries.
Never run this against the live canvas: fetch a fresh read-only copy first and publish only after review.
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PAGE_ID = "stories-viewer"
PAGE_NAME = "Proposed (Dec 9 Stories viewer)"
PREFIX = "P-SV-"
NOTE_PREFIX = "sv-row-"
GAP_X = 120
ROW_GAP = 340  # room for the row title note (y - 280) above each row

ROWS = [
    ("Dec 9 Stories viewer (Flat Stories, Option B): map", ["P-SV-00"]),
    ("Open, watch, own and friend reels", ["P-SV-01", "P-SV-02", "P-SV-03", "P-SV-04"]),
    ("Gestures: tap zones, cube, hold, swipe down", ["P-SV-05", "P-SV-06", "P-SV-07", "P-SV-08"]),
    ("After close, next page and end, accessibility, error", ["P-SV-09", "P-SV-10", "P-SV-11", "P-SV-12"]),
]
SOURCES = ["boards.json"]


def load_boards():
    boards = {}
    for name in SOURCES:
        f = HERE / name
        assert f.exists(), f"{name} missing: run its generator first"
        data = json.loads(f.read_text())
        items = data if isinstance(data, list) else data.get("boards", data)
        if isinstance(items, dict):
            items = [dict(v, id=k) if isinstance(v, dict) else v for k, v in items.items()]
        for b in items:
            bid = (b.get("id") or b["file"]).removesuffix(".dc.html")
            assert bid.startswith(PREFIX), f"{name}: {bid} is not a {PREFIX} board"
            assert bid not in boards, f"{bid} listed twice"
            boards[bid] = {"w": int(b["w"]), "h": int(b["h"]), "title": b["title"]}
    on_disk = {p.name.removesuffix(".dc.html") for p in (HERE / "project").glob(PREFIX + "*.dc.html")}
    missing = on_disk - boards.keys()
    assert not missing, f"boards on disk without sizes: {missing}"
    absent = boards.keys() - on_disk
    assert not absent, f"boards listed without a file in project/: {absent}"
    return boards


def resolve(prefix, boards):
    hits = [b for b in boards if b == prefix or b.startswith(prefix + "-")]
    assert len(hits) == 1, f"{prefix}: expected one board, got {hits}"
    return hits[0]


def main(src, out):
    canvas = json.loads(Path(src).read_text())
    boards = load_boards()
    for k in ("boards", "order", "pages"):
        assert k in canvas, f"index has no {k}"
    canvas.setdefault("notes", {})

    # Collisions: our ids must be unused, or used only by this page (update mode).
    for k, v in canvas["boards"].items():
        if k.startswith(PREFIX):
            assert v.get("page") == PAGE_ID, f"id collision: {k} sits on page {v.get('page')!r}"
    for k, v in canvas["notes"].items():
        if k.startswith(NOTE_PREFIX):
            assert v.get("page") == PAGE_ID, f"id collision: note {k} sits on page {v.get('page')!r}"
    mine = {k for k, v in canvas["boards"].items() if v.get("page") == PAGE_ID}
    foreign = {k for k in mine if not k.startswith(PREFIX)}
    assert not foreign, f"boards by someone else on {PAGE_ID}, merge by hand: {foreign}"
    foreign_notes = {k for k, v in canvas["notes"].items() if v.get("page") == PAGE_ID and not k.startswith(NOTE_PREFIX)}
    assert not foreign_notes, f"notes by someone else on {PAGE_ID}, merge by hand: {foreign_notes}"
    pages = [p for p in canvas["pages"] if p["id"] == PAGE_ID]
    assert len(pages) <= 1, f"page {PAGE_ID} listed twice"
    if pages:
        assert pages[0]["name"] == PAGE_NAME, f"page {PAGE_ID} has another name: {pages[0]['name']!r}"
    else:
        assert len(canvas["pages"]) < 40, "canvas already has 40 pages"

    # Drop this page's own entries, then lay it out again. Nothing else is touched.
    canvas["boards"] = {k: v for k, v in canvas["boards"].items() if k not in mine}
    canvas["order"] = [k for k in canvas["order"] if k not in mine]
    canvas["notes"] = {k: v for k, v in canvas["notes"].items() if not k.startswith(NOTE_PREFIX)}
    if not pages:
        canvas["pages"].append({"id": PAGE_ID, "name": PAGE_NAME})

    y = 0
    used = set()
    for i, (title, prefixes) in enumerate(ROWS):
        ids = [resolve(p, boards) for p in prefixes]
        total_w = sum(boards[b]["w"] for b in ids) + GAP_X * (len(ids) - 1)
        canvas["notes"][f"{NOTE_PREFIX}{i}"] = {
            "kind": "title1", "maxW": total_w, "page": PAGE_ID,
            "text": title, "w": 240, "x": 0, "y": y - 280,
        }
        x = 0
        row_h = 0
        for b in ids:
            meta = boards[b]
            key = f"{b}.dc.html"
            assert key not in canvas["boards"], f"id collision: {key}"
            canvas["boards"][key] = {
                "h": meta["h"], "page": PAGE_ID, "title": meta["title"],
                "w": meta["w"], "x": x, "y": y,
            }
            canvas["order"].append(key)
            used.add(b)
            x += meta["w"] + GAP_X
            row_h = max(row_h, meta["h"])
        y += row_h + ROW_GAP
    unplaced = set(boards) - used
    assert not unplaced, f"boards not placed in any row: {unplaced}"
    Path(out).write_text(json.dumps(canvas, ensure_ascii=False))  # one line, like the live file
    print(f"page {PAGE_ID}: {len(used)} boards, {len(ROWS)} rows, height {y}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
