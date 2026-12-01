"""Build js/exhibitors.js from the Jakarta Coffee Week exhibitor data.

Usage:
  python tools/build_data.py            # convert data/exhibitors.json -> js/exhibitors.js
  python tools/build_data.py --fetch    # refresh data/exhibitors.json from the website first
  (run tools/fetch_avatars.py first to store Instagram profile pictures in avatars/)

The website (Next.js) embeds every exhibitor in the page payload as
{slug, title, summary, category, booth, website, instagram, image, ...}.
"""
import argparse
import datetime as dt
import json
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "exhibitors.json"
OUT = ROOT / "js" / "exhibitors.js"
SOURCE_URL = "https://jakartacoffeeweek.com/exhibitor"

CATEGORY = {
    "coffee": "Coffee",
    "coffee equipments": "Equipment",
    "coffee equipment": "Equipment",
    "coffee machine": "Equipment",
    "food and beverages": "Food & Beverages",
    "beverages": "Food & Beverages",
    "dessert": "Dessert",
    "non-coffee": "Non-coffee",
    "non coffee": "Non-coffee",
    "chocolate": "Non-coffee",
    "tea": "Tea",
    "ingredients": "Ingredients",
    "coffee ingredients": "Ingredients",
}


def fetch_raw():
    req = urllib.request.Request(SOURCE_URL, headers={"User-Agent": "booth-finder-data-builder/1.0"})
    html = urllib.request.urlopen(req, timeout=30).read().decode("utf-8")
    chunks = re.findall(r'self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)', html)
    payload = "".join(json.loads('"' + c + '"') for c in chunks)
    start = payload.find('{"items":[')
    if start < 0:
        raise SystemExit("Could not find the exhibitor list in the page payload.")
    depth, i, end = 0, start, -1
    while i < len(payload):
        ch = payload[i]
        if ch == '"':
            i += 1
            while payload[i] != '"':
                i += 2 if payload[i] == "\\" else 1
        elif ch in "{[":
            depth += 1
        elif ch in "}]":
            depth -= 1
            if depth == 0:
                end = i
                break
        i += 1
    items = json.loads(payload[start:end + 1])["items"]
    raw = [{
        "slug": x["slug"],
        "name": re.sub(r"\s+", " ", x.get("title") or "").strip(),
        "booth": (x.get("booth") or "").strip(),
        "category": (x.get("category") or "").strip(),
        "summary": (x.get("summary") or "").strip(),
        "instagram": x.get("instagram"),
        "website": x.get("website"),
        "image": (x.get("image") or {}).get("src"),
    } for x in items]
    RAW.write_text(json.dumps(raw, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Fetched {len(raw)} exhibitors from {SOURCE_URL}")
    return raw


def norm_code(zone, num, suffix=""):
    return f"{zone}{int(num)}{suffix}"


def expand_booth(booth):
    """'C94-C95' -> ['C94','C95'], 'C83,90' -> ['C83','C90'], 'Sponsor 9' -> ['Sponsor 9']."""
    booth = booth.strip().rstrip(".")
    m = re.fullmatch(r"(?i)sponsor\s*(\d+)", booth)
    if m:
        return [f"Sponsor {int(m.group(1))}"]
    codes, zone = [], None
    for part in re.split(r"\s*,\s*", booth):
        m = re.fullmatch(r"([A-Za-z])?\s*(\d+)([ABab])?\s*-\s*([A-Za-z])?\s*(\d+)", part)
        if m:
            zone = (m.group(1) or zone or "C").upper()
            for n in range(int(m.group(2)), int(m.group(5)) + 1):
                codes.append(norm_code(zone, n))
            continue
        m = re.fullmatch(r"([A-Za-z])?\s*(\d+)([ABab])?", part)
        if m:
            zone = (m.group(1) or zone or "C").upper()
            codes.append(norm_code(zone, m.group(2), (m.group(3) or "").upper()))
            continue
        if part:
            print(f"  ! unrecognised booth part {part!r} in {booth!r}", file=sys.stderr)
    return codes


def booth_label(codes):
    """Readable label: consecutive runs become ranges ('C94–C95'), others are comma-separated."""
    if not codes:
        return ""
    if codes[0].startswith("Sponsor"):
        return codes[0]
    parts, run = [], [codes[0]]

    def num(c):
        m = re.fullmatch(r"[A-Z](\d+)([AB]?)", c)
        return (int(m.group(1)), m.group(2)) if m else (None, None)

    for c in codes[1:]:
        p, s = num(run[-1]), num(c)
        if c[0] == run[-1][0] and p[0] is not None and s[0] == p[0] + 1 and not s[1] and not p[1]:
            run.append(c)
        else:
            parts.append(run)
            run = [c]
    parts.append(run)
    return ", ".join(r[0] if len(r) == 1 else f"{r[0]}–{r[-1]}" for r in parts)


def instagram_handle(url):
    if not url:
        return None
    m = re.search(r"instagram\.com/([^/?#]+)", url)
    return "@" + m.group(1) if m else None


def clean_summary(text):
    text = re.sub(r"\s+", " ", text or "").strip()
    if len(text) > 1 and text[0] == '"' and text[-1] == '"':
        text = text[1:-1].strip()
    return text.strip('"').strip()


EXTRA_IG = ROOT / "data" / "instagram-missing.csv"


def instagram_extra():
    """Instagram links filled in by hand for exhibitors the website lists without one (slug -> URL)."""
    if not EXTRA_IG.exists():
        return {}
    import csv
    with EXTRA_IG.open(encoding="utf-8", newline="") as f:
        out = {}
        for row in csv.DictReader(f):
            ig = (row.get("instagram") or "").strip()
            if ig:
                out[row["slug"]] = ig if ig.startswith("http") else "https://www.instagram.com/" + ig.lstrip("@").strip("/") + "/"
        return out


def event_photo(url):
    """The event CMS (Strapi) keeps resized copies; 'small_' is ~380x500 and ~15-25 KB."""
    if not url or "/uploads/" not in url:
        return None
    return url.replace("/uploads/", "/uploads/small_", 1)


def build(raw):
    out, extra = [], instagram_extra()
    for r in raw:
        if not r.get("instagram") and r["slug"] in extra:
            r = dict(r, instagram=extra[r["slug"]])
        codes = expand_booth(r["booth"])
        if not codes:
            print(f"  ! {r['name']} has no usable booth code ({r['booth']!r}); skipped", file=sys.stderr)
            continue
        zone = "Sponsor" if codes[0].startswith("Sponsor") else codes[0][0]
        website = r.get("website")
        out.append({
            "slug": r["slug"],
            "name": r["name"],
            "codes": codes,
            "booth": booth_label(codes),
            "zone": zone,
            "category": CATEGORY.get(r["category"].strip().lower(), r["category"].strip() or "Other"),
            "summary": clean_summary(r.get("summary")),
            "instagram": r.get("instagram"),
            "igHandle": instagram_handle(r.get("instagram")),
            "website": website,
            "webLabel": re.sub(r"^https?://(www\.)?", "", website).rstrip("/") if website else None,
            # Instagram profile picture stored by tools/fetch_avatars.py (initials are shown without one)
            "avatar": f"avatars/{r['slug']}.webp" if (ROOT / "avatars" / f"{r['slug']}.webp").exists() else None,
            # Event-site photo, used as the banner on the exhibitor detail screen
            "photo": event_photo(r.get("image")),
        })
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fetch", action="store_true", help="refresh data/exhibitors.json from the website")
    args = ap.parse_args()
    raw = fetch_raw() if args.fetch else json.loads(RAW.read_text(encoding="utf-8"))
    exhibitors = build(raw)
    # Keep the previous "updated" date when the exhibitors did not change, so a scheduled
    # refresh only produces a commit when the website data actually changed.
    updated = dt.date.today().isoformat()
    if OUT.exists():
        try:
            old = json.loads(OUT.read_text(encoding="utf-8").split("=", 1)[1].strip().rstrip(";"))
            if old.get("exhibitors") == exhibitors:
                updated = old.get("updated", updated)
        except (ValueError, IndexError):
            pass
    data = {"updated": updated, "source": SOURCE_URL, "exhibitors": exhibitors}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        "/* Generated by tools/build_data.py — do not edit by hand. */\n"
        "window.JCW_DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    cats = sorted({e["category"] for e in exhibitors})
    print(f"Wrote {len(exhibitors)} exhibitors to {OUT.relative_to(ROOT)} · categories: {', '.join(cats)}")
    print(f"  {sum(1 for e in exhibitors if e['avatar'])} with an Instagram avatar, "
          f"{sum(1 for e in exhibitors if e['photo'])} with an event photo")


if __name__ == "__main__":
    main()
