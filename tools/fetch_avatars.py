"""Download each exhibitor's Instagram profile picture into avatars/<slug>.webp.

Usage:
  python tools/fetch_avatars.py             # fetch pictures that are not downloaded yet
  python tools/fetch_avatars.py --refresh   # re-download every picture (e.g. before the event)
  python tools/build_data.py                # then rebuild js/exhibitors.js to pick them up

Instagram's picture links are signed and expire after a few days, so the app cannot link to
them directly; the 150x150 pictures are stored in the repo instead, re-encoded as WebP
(~2 KB each; needs Pillow: pip install pillow).
The script reads the public profile page's og:image, waits a few seconds between profiles,
and stops early if Instagram starts asking for a login. Run it again later to continue:
pictures already on disk are skipped.
"""
import argparse
import html
import json
import random
import re
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "exhibitors.json"
OUT = ROOT / "avatars"
# A plain label gets the server-rendered page with og:image; a full Chrome label gets a script-only page
UA = "Mozilla/5.0"
MAX_FAILS_IN_A_ROW = 5


def handle_of(url):
    m = re.search(r"instagram\.com/([^/?#]+)", url or "")
    return m.group(1) if m and m.group(1) not in ("p", "reel", "explore") else None


def get(url, timeout=40):
    # No Accept-Language: with it, some profiles never respond. Some profiles also stall Python's
    # HTTP/1.1 client while answering curl (HTTP/2) at once, so fall back to curl when it is installed.
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.geturl(), r.read()
    except Exception:
        if not shutil.which("curl"):
            raise
        out = subprocess.run(["curl", "-s", "-L", "-m", str(timeout), "-A", UA, "-w", "\n%{url_effective}", url],
                             capture_output=True, check=True).stdout
        body, _, final = out.rpartition(b"\n")
        if not body:
            raise TimeoutError("no response (urllib and curl)")
        return final.decode(), body


def save_webp(jpeg_bytes, path):
    """Re-encode Instagram's 150x150 JPEG as WebP (~60% of the size, same sharpness)."""
    import io
    from PIL import Image
    with Image.open(io.BytesIO(jpeg_bytes)) as im:
        im.convert("RGB").save(path, "WEBP", quality=82, method=6)
    return path.stat().st_size


def profile_picture_url(handle):
    final, body = get(f"https://www.instagram.com/{handle}/")
    if "/accounts/login" in final:
        return None
    m = re.search(rb'<meta property="og:image" content="([^"]+)"', body)
    return html.unescape(m.group(1).decode()) if m else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--refresh", action="store_true", help="re-download pictures that already exist")
    args = ap.parse_args()
    OUT.mkdir(exist_ok=True)
    raw = json.loads(RAW.read_text(encoding="utf-8"))
    sys.path.insert(0, str(ROOT / "tools"))
    from build_data import instagram_extra  # links filled in by hand in data/instagram-missing.csv
    extra = instagram_extra()
    todo = [(r["slug"], handle_of(r.get("instagram") or extra.get(r["slug"]))) for r in raw]
    todo = [(s, h) for s, h in todo if h and (args.refresh or not (OUT / f"{s}.webp").exists())]
    print(f"{len(todo)} profile pictures to fetch")
    ok, missing, fails = 0, [], 0
    for i, (slug, handle) in enumerate(todo, 1):
        try:
            pic = profile_picture_url(handle)
            if not pic:
                raise ValueError("no og:image (login wall or private/removed account)")
            _, img = get(pic)
            if not img.startswith(b"\xff\xd8"):
                raise ValueError("not a JPEG")
            size = save_webp(img, OUT / f"{slug}.webp")
            ok += 1; fails = 0
            print(f"  [{i}/{len(todo)}] {slug} <- @{handle} ({size} B)")
        except Exception as e:  # keep going; report at the end
            missing.append(f"{slug} (@{handle}): {e}")
            fails += 1
            print(f"  [{i}/{len(todo)}] {slug} @{handle}: {e}", file=sys.stderr)
            if fails >= MAX_FAILS_IN_A_ROW:
                print(f"Stopping: {fails} failures in a row - Instagram is probably asking for a login. "
                      "Run again later; finished pictures are kept.", file=sys.stderr)
                break
        time.sleep(random.uniform(3, 5))
    have = len(list(OUT.glob("*.webp")))
    print(f"Done: {ok} downloaded this run, {len(missing)} failed, {have} pictures in avatars/")
    for m in missing:
        print("  - " + m)


if __name__ == "__main__":
    main()
