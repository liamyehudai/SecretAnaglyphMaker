# SecretAnaglyphMaker (ChromaVeil Studio)

> **Live App:** [**https://liamyehudai.github.io/SecretAnaglyphMaker/**](https://liamyehudai.github.io/SecretAnaglyphMaker/)

A zero-build web application for creating, calibrating, printing, and decoding **Red/Cyan**, **Green/Magenta**, and **Blue/Yellow** secret anaglyphs — also known as **drop-out colors**, **secret decoders**, **red mesh**, and **red filigree** artwork.

Built with **pure HTML, CSS, JavaScript (ES Modules), and Tailwind CSS** — no build step, no bundler, and no runtime dependencies required.

[![ChromaVeil Studio Interface with Live Spy Lens](assets/examples/studio-preview.png)](https://liamyehudai.github.io/SecretAnaglyphMaker/)

---

## Example Output — Naked Eye vs. Color Filter Reveal

Every chromatic pair hides a message by modulating only the optical **pass channel** while holding camouflage texture bright in that channel. To the naked eye, the busy pattern masks the hidden message; viewed through a matching red, green, or blue tinted lens (or the built-in virtual Spy Lens), the camouflage drops out and the secret jumps off the page.

![Tri-Pair Optical Anaglyph Showcase](assets/examples/anaglyph-reveal-example.png)

---

## Features

### 1. Creator Studio
- **Three Chromatic Lens Pairs**: **Red / Cyan**, **Green / Magenta**, and **Blue / Yellow** with perceptually calibrated defaults and live theme switching.
- **8 Camouflage Texture Engines**:
  - `Binary Mosaic` (0/1, Hex, Cipher, Playing Card Suits, Suits+, or Custom Unicode glyph grids)
  - `Tangled Scribble Loops`
  - `Spirograph Web`
  - `Confetti Stipple`
  - `Decoy Cover Text`
  - `Logo & Mosaic Tiles` (supports uploading custom cover logos)
  - `Dark Cipher Grid` (inverted dark-background letter/Ishihara mosaic)
  - `Badge Labyrinth` (vanishing white decoy headline over a secret labyrinth)
- **Rich Hidden Content Layers**: Multi-line typography, uploaded photos/logos/QR codes (Edge Art, Photo Tone, Silhouette, Stipple Dither), built-in vector stamps, freehand canvas sketching, and an independent **Dual-Lens Layer B** revealed under the opposite filter.
- **Optical Calibration & Telemetry**: Tune **Secret Depth**, **Iso-Luminant Compensation**, **Opponent Hue Stealth**, **Micro-Grain Edge Disruption**, **Digital Screen vs. Physical Print (CMYK)** mode, and monitor real-time Stealth Score, Reveal Clarity, and $\Delta$ channel deltas.
- **Interactive Virtual Lenses**: Glide a circular or rectangular **Spy Lens**, drag a **Split Wipe**, inspect individual channels, or audit naked-eye luminance.

### 2. SVG Multi-Zone Studio
- Import color-coded `.svg` artwork where **Red**, **Green**, **Blue**, and **Black** zones each encode independent secrets on a single card.
- Interactive object moving, scaling, rotation, **Bezier Pen Tool** with **Type-on-a-Path**, multiple hidden image layers, and full Undo/Redo history.

### 3. Decoder Lab
- Decode uploaded images, built-in study gallery examples, or a **Live Webcam** feed through simulated Red, Green, Blue, Cyan, Magenta, and Yellow filters.
- Includes a **Physical Photo Ink Compensator ($k$)**, **Auto-Stretch Contrast**, and **Texture Soften Blur** to recover hidden messages even from smartphone photos of printed cards.

### 4. Print Setup & Calibration Sheets
- Export print-ready PNGs at exact physical dimensions (`in`, `cm`, `mm`, `px`) and custom resolution (72–600+ PPI) with embedded PNG `pHYs` DPI metadata, hairline crop marks, and optional **CMYK Print Ink Boost**.
- Generate **225-Sweep**, **216-Matrix**, and **100-Color Variant** US Letter calibration sheets (pre-rendered sheets are also available in `calibration-prints/`) to dial in your exact home/office printer and acrylic/cellophane lenses.

---

## Quick Start

Because the repository uses native browser ES modules (`<script type="module">`) and Tailwind CSS via CDN, you only need any static HTTP server — no `npm install` or build step is needed.

### Option 1: Python (built into macOS & Linux)
```bash
git clone https://github.com/liamyehudai/SecretAnaglyphMaker.git
cd SecretAnaglyphMaker
python3 -m http.server 8000
```
Open **http://localhost:8000** in your browser.

### Option 2: VS Code Live Server
Open the folder in VS Code, right-click `index.html`, and select **Open with Live Server**.

### Option 3: Static Hosting (GitHub Pages / Netlify / Cloudflare Pages)
Deploy the repository root directly — `index.html` uses relative paths (`./css/`, `./js/`, `./assets/`) so it works cleanly at both root domains and subpaths.

---

## Project Structure

```text
SecretAnaglyphMaker/
├── index.html                 # Entry point with Tailwind CSS CDN config & Google Fonts
├── css/
│   └── styles.css             # Dynamic chromatic pair theme tokens & custom form controls
├── js/
│   ├── main.js                # Application bootstrap
│   ├── core/
│   │   ├── reactive.js        # Zero-dependency pure JS DOM reconciler & hooks runtime
│   │   └── icons.js           # Self-contained inline SVG icon components
│   ├── engine/                # Pure Canvas2D optical rendering, export & calibration engines
│   │   ├── colorSystems.js    # Red/Cyan, Green/Magenta & Blue/Yellow psychophysics palettes
│   │   ├── compositor.js      # Chromatic channel blending, filters & optical telemetry
│   │   ├── camouflageRenderer.js
│   │   ├── secretRenderer.js
│   │   ├── multiZoneCompositor.js
│   │   ├── svgZoneParser.js
│   │   ├── pathTextEngine.js
│   │   ├── printExporter.js   # Physical paper layout & PNG pHYs PPI chunk encoder
│   │   ├── calibrationSheet.js
│   │   ├── exporter.js
│   │   ├── presets.js
│   │   ├── shapeMasks.js
│   │   ├── vectorStamps.js
│   │   ├── undoRedo.js
│   │   └── prng.js
│   └── ui/                    # Pure JS + Tailwind CSS interface modules
├── assets/
│   ├── sample-multizone.svg   # Default tri-zone vector card for SVG Multi-Zone Studio
│   └── examples/              # Example screenshots & built-in Decoder Lab gallery PNGs
├── symbols/                   # Reusable SVG playing card & icon symbols
└── calibration-prints/        # Ready-to-print 300 PPI calibration sheets (PNG & PDF)
```

---

## Printing & Calibration Tips

1. Open **Export → Calibration Print Sheets (R / G / B)** (or print a sheet from `calibration-prints/`).
2. Print at **100% / Actual Size** on bright matte paper using your target printer.
3. Inspect the printed grid both with the **naked eye** and through your physical **red, green, or blue cellophane/acrylic lens**.
4. Pick the cell where the hidden word vanishes cleanly to the naked eye yet reads crisply under the lens, then plug its **Depth (`D`)**, **Iso-Luminance (`I`)**, and **Hue Stealth (`H`)** values into the **Optics** tab!
