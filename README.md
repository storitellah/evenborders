# EvenBorders <sub>by [Storitellah](https://storitellah.com)</sub>

**A local-first photo border tool for photographers.** Add clean, even, professional borders to photos, batch-process whole shoots, prepare files for print, and export soft copies for sharing — with **zero uploads, zero accounts, zero dependencies**.

🌐 **Live version:** [evenborders.pages.dev](https://evenborders.pages.dev)

![Zero dependencies](https://img.shields.io/badge/dependencies-0-c8a96e) ![No build step](https://img.shields.io/badge/build_step-none-c8a96e) ![Local first](https://img.shields.io/badge/photos_leave_your_machine-never-4caf7d)

---

## Why

Every existing border tool wants your photos on someone else's server. This one doesn't. All image processing happens in your browser with the Canvas API. The optional local server only adds EXIF metadata extraction and an output folder — your photos never touch the network.

## Features

- **Even borders** — equal on all sides, in pixels or percent, sitting *outside* the image (never crops or distorts)
- **Custom borders** — independent top / right / bottom / left sizes, with one-click reset to even
- **Print mode** — 13 print presets (4×6 → 16×24, A5 → A2 at 300 DPI) with fit / fill / original placement
- **Branded borders** — photographer name, project, website, copyright, EXIF date & GPS, custom logo, full position/size/colour control
- **Batch processing** — one setting applied to a whole shoot, with per-image overrides
- **Soft-copy export** — presets for Instagram (square/portrait/landscape), WhatsApp, email, portfolio, Full HD → 8K
- **EXIF metadata** — capture date, GPS, camera, lens, ISO, aperture, shutter (macOS, via `mdls`)
- **Before / After / Split** preview with zoom
- **Watermarking**, GPS stripping, manifest JSON, metadata CSV, print-order summaries
- **Backup & restore** — all settings in one JSON file
- **Installable app** — click **⬇ Install App** in the header (PWA; works offline)

## Zero-dependency by design

| Rule | Status |
|---|---|
| No npm install / node_modules | ✅ |
| No frameworks, no React, no bundler | ✅ |
| No CDNs, external fonts or scripts | ✅ |
| No tracking, analytics, accounts | ✅ |
| Node stdlib only (`http`, `fs`, `path`, `child_process`, `crypto`) | ✅ |

## File structure

```
evenborders/
├── index.html            ← the entire app (vanilla HTML/CSS/JS)
├── server.js             ← optional local server (Node stdlib only)
├── manifest.webmanifest  ← PWA manifest (installable app)
├── sw.js                 ← service worker (offline support)
├── icon-192.png          ← app icons (generated with Node stdlib)
├── icon-512.png
├── _headers              ← Cloudflare Pages security headers
├── _redirects            ← Cloudflare Pages SPA fallback
├── output/               ← exports land here (local server, git-ignored)
└── uploads/              ← temp copies for mdls (local server, git-ignored)
```

## Quick start (local — full features)

Requires Node.js (any recent version). No install step.

```bash
git clone https://github.com/storitellah/evenborders.git
cd evenborders
node server.js
# open http://localhost:3737
```

The local server adds two things the hosted version can't do:
1. **EXIF metadata** via macOS `mdls`
2. **Automatic saving** of exports into `output/`

## Quick start (hosted)

Just open **[evenborders.pages.dev](https://evenborders.pages.dev)**. Everything works except EXIF extraction and the output folder — exports download through the browser instead.

## Install as an app

- **Chrome / Edge / Brave:** click **⬇ Install App** in the header (or browser menu → *Install EvenBorders*)
- **Safari macOS:** File menu → *Add to Dock*
- **Safari iOS:** Share → *Add to Home Screen*

Once installed it runs in its own window, appears in your Dock/app list, and works offline.

## How to…

### Process one image
1. Drop a photo **anywhere in the window** (or click the import zone)
2. Pick border size and colour — preview updates live
3. **Print Export** or **Soft Copy** tab → *Export This Image*

### Process a whole shoot
1. Drop many files, or use **+ Add Folder**
2. Set borders once (they apply to every image); use **Per-Image Override** in the right panel for exceptions
3. **Batch** tab → pick a filename suffix (`_print`, `_web`, `_branded`…) → **⚡ Batch Export All**

### Export for print
Print tab → choose a size preset (e.g. 8×10 @300dpi) → fit/fill/original → JPEG quality 100 or PNG → export. A manifest JSON, metadata CSV and print-order TXT can be generated alongside.

### Export soft copies
Soft Copy tab → preset (e.g. Instagram Portrait) → quality → optional watermark → optional *Strip GPS* → export.

### Backup / restore
Header → **⬇ Backup** saves every setting as JSON. **↩ Restore** loads it back — including branded-border text, logo position and per-image overrides.

## Notes & limitations

**macOS `mdls` (EXIF):** metadata extraction shells out to `mdls`, which ships with every Mac. On Windows/Linux the local server still works but the metadata panel stays empty. Fields extracted: capture date, GPS lat/lon, camera make/model, lens, focal length, ISO, aperture, shutter, DPI, colour space, file dates & size.

**Browser format support:**

| Format | Preview | Export | Notes |
|---|---|---|---|
| JPG / PNG / WebP / GIF | ✅ | ✅ | Full support |
| TIFF | ❌ | ❌ | Metadata still extracted locally; clear in-app notice |
| HEIC | ❌ | ❌ | Browsers can't decode HEIC; metadata still extracted locally |

For HEIC/TIFF, convert to JPEG first (macOS Preview: File → Export) or shoot RAW+JPEG.

**Colour management:** Canvas API exports in sRGB. For colour-critical print work, verify against your lab's profile.

## Privacy

No image ever leaves your machine. No tracking, no analytics, no external fonts, no third-party scripts, no accounts. Check the network tab — the only requests are to your own `localhost` (and none at all on the hosted version beyond loading the app itself).

---

Made by [Storitellah](https://storitellah.com) · built with vanilla everything
