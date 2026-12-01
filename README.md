# JCW Booth Finder

An unofficial mobile web app for finding exhibitor booths at Jakarta Coffee Week 2026.

- **Map**: tap a booth on the floor plan to see who is there and its booth code. Pinch or scroll to zoom.
- **Search & browse**: find exhibitors by name or booth code (e.g. `C48`), filter by category, or browse A–Z.
- **Exhibitor detail**: add the exhibitor to your Visit List, and keep a Wishlist of things to buy there.
- **Visit List**: tick exhibitors off as visited, swipe left to remove, sort by booth code or name.

The Visit List and wishlists are saved in the browser's local storage on the device. There is no account or server.

## Run locally

Plain HTML, CSS and JavaScript with no build step. Serve the folder with any static server:

```powershell
python -m http.server 5173 --bind 127.0.0.1
```

Then open http://localhost:5173. Opening `index.html` directly also works, but without the offline cache.

## Update exhibitor data

Exhibitor data lives in `data/exhibitors.json` and is converted into `js/exhibitors.js`:

```powershell
python tools/build_data.py          # rebuild js/exhibitors.js from data/exhibitors.json
python tools/build_data.py --fetch  # re-download from jakartacoffeeweek.com first
```

### Exhibitor pictures

- **Avatars** are each exhibitor's Instagram profile picture, stored as WebP in `avatars/<slug>.webp` (the download script needs `pip install pillow`). Instagram's picture links expire after a few days, so they are downloaded rather than linked. Exhibitors without one show coloured initials.
- **Banners** on the detail screen are the event site's own exhibitor photos (the `small_` size), linked directly.
- Instagram links missing from the event data can be filled in `data/instagram-missing.csv` (full link, handle or `@handle`).

```powershell
python tools/fetch_avatars.py            # download pictures not stored yet (waits a few seconds between profiles)
python tools/fetch_avatars.py --refresh  # re-download all of them
python tools/build_data.py               # then rebuild js/exhibitors.js
```

After changing any app file, bump the `v8` part of `VERSION` in `sw.js` so installed copies pick up the update.

### Automatic refresh

`.github/workflows/refresh-data.yml` runs every morning at 06:00 Jakarta time (and on demand from the **Actions** tab → *Refresh exhibitor data* → *Run workflow*). It re-downloads the exhibitor list, and only when something changed it bumps `DATA_VERSION` in `sw.js`, runs the smoke test, commits and redeploys. Avatars are not refreshed there; run `tools/fetch_avatars.py` locally.

## Smoke test

`tests/smoke.spec.js` opens the app at phone size and walks the main flows: map with names, tapping a booth, details and Visit List, search with avatars, the map category filter, the folding legend, and the wishlist surviving a reload. It fails on any page error or missing file.

```powershell
npm install   # once
npm test      # ~10 s; uses the Microsoft Edge installed on Windows
```

GitHub runs it on every push (`.github/workflows/test.yml`).

## Deploy

Any static host works (GitHub Pages, Netlify, Cloudflare Pages). Serve over HTTPS so the service worker and "Add to Home Screen" work.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | App shell |
| `css/app.css` | Styles and design tokens |
| `js/app.js` | App logic: map, search, detail, Visit List, wishlist |
| `js/floorplan.js` | Floor plan layout and SVG renderer |
| `js/exhibitors.js` | Generated exhibitor data |
| `js/icons.js` | Inline icons |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline cache and installable app |
| `tools/build_data.py` | Data converter and fetcher |

Exhibitor names, booth codes and descriptions come from jakartacoffeeweek.com. This project is not affiliated with Jakarta Coffee Week.
