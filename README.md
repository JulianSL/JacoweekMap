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

After changing any app file, bump `VERSION` in `sw.js` so installed copies pick up the update.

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
