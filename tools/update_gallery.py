#!/usr/bin/env python3
"""Rebuild media.js from whatever is in media/gallery.

Drop photos or videos into media/gallery, then run:

    python3 tools/update_gallery.py

Pieces already in the gallery keep their order. New ones go to the front.
Anything deleted from the folder is dropped from the list.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FOLDER = ROOT / "media" / "gallery"
LIST = ROOT / "media.js"
KINDS = {
    ".jpg": "photo", ".jpeg": "photo", ".png": "photo", ".webp": "photo", ".gif": "photo",
    ".mp4": "video", ".mov": "video", ".webm": "video", ".m4v": "video",
}


def current():
    if not LIST.exists():
        return []
    found = re.search(r"=\s*(\[.*\])\s*;", LIST.read_text(), re.S)
    return json.loads(found.group(1)) if found else []


def main():
    on_disk = {
        f"media/gallery/{p.name}": KINDS[p.suffix.lower()]
        for p in sorted(FOLDER.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True)
        if p.suffix.lower() in KINDS
    }
    kept = [item for item in current() if item["src"] in on_disk]
    known = {item["src"] for item in kept}
    new = [{"src": src, "kind": kind} for src, kind in on_disk.items() if src not in known]
    items = new + kept
    LIST.write_text(
        "// The photos and films in the gallery, in the order they appear.\n"
        "// Written by tools/update_gallery.py. To reorder, move the lines around.\n"
        "window.EMBASSY_MEDIA = " + json.dumps(items, indent=2) + ";\n"
    )
    print(f"{len(items)} in the gallery ({len(new)} new)")


if __name__ == "__main__":
    main()
