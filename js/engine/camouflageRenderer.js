import { enforcePassChannelFloor, getActivePalette, hexToRgb } from './colorSystems.js';
import { createPRNG } from './prng.js';
const MATRIX_CHARSETS = {
    binary: ['0', '1'],
    hex: Array.from('0123456789ABCDEF'),
    symbols: Array.from('01#@%&*+=<>/?$§'),
    // Append U+FE0E text variation selector on card suits so browsers never substitute black color emojis,
    // and keep surrogate-pair glyphs like 𓃟 (U+130DF) intact as single array entries!
    suits: ['♥\uFE0E', '♣\uFE0E', '♠\uFE0E', '♦\uFE0E', '﹩', '𓃟'],
    'suits-plus': [
        '♥\uFE0E',
        '♣\uFE0E',
        '♠\uFE0E',
        '♦\uFE0E',
        '﹩',
        '𓃟',
        '\uAA5C',
        '\u221E',
        '\u058D',
        '\u273A',
        'a',
        'G',
    ],
};
/**
 * Normalizes custom user matrix strings into full Unicode code points (preserving surrogate pairs
 * like hieroglyphs/symbols) and forces monochrome text presentation on suit symbols.
 */
function parseCustomGlyphs(raw) {
    const forceTextSet = new Set(['♥', '♣', '♠', '♦']);
    return Array.from(raw)
        .filter((ch) => ch !== '\uFE0F' && ch !== '\uFE0E')
        .map((ch) => (forceTextSet.has(ch) ? `${ch}\uFE0E` : ch));
}
/**
 * Draws a stylized curved labyrinth maze tile (homage to Example 3: Yallingup Maze).
 */
function drawMazeTile(ctx, x, y, size, color, bgColor, motif, customLogo, pair) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, size * 0.08);
    ctx.fillStyle = bgColor;
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1.5, size * 0.068);
    ctx.lineCap = 'round';
    const pad = size * 0.08;
    const inner = size - pad * 2;
    if (motif === 'custom-logo' && customLogo && customLogo.complete && customLogo.naturalWidth > 0) {
        // Render custom logo tinted strictly into pure camouflage color (pass channel = 255)
        const tmp = document.createElement('canvas');
        const s = Math.max(32, Math.round(size));
        tmp.width = s;
        tmp.height = s;
        const tctx = tmp.getContext('2d');
        const aspect = customLogo.naturalWidth / customLogo.naturalHeight;
        let dw = s * 0.84;
        let dh = s * 0.84;
        if (aspect > 1)
            dh = dw / aspect;
        else
            dw = dh * aspect;
        tctx.drawImage(customLogo, (s - dw) / 2, (s - dh) / 2, dw, dh);
        const id = tctx.getImageData(0, 0, s, s);
        const d = id.data;
        const rgb = hexToRgb(enforcePassChannelFloor(color, pair));
        const bgRgb = hexToRgb(enforcePassChannelFloor(bgColor, pair));
        for (let i = 0; i < d.length; i += 4) {
            const a = d[i + 3] / 255;
            if (a < 0.05)
                continue;
            // Map darkness of uploaded logo to camouflage ink intensity
            const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
            const ink = (1 - lum) * a;
            d[i] = Math.round(bgRgb.r * (1 - ink) + rgb.r * ink);
            d[i + 1] = Math.round(bgRgb.g * (1 - ink) + rgb.g * ink);
            d[i + 2] = Math.round(bgRgb.b * (1 - ink) + rgb.b * ink);
            d[i + 3] = Math.round(a * 255);
        }
        tctx.putImageData(id, 0, 0);
        ctx.drawImage(tmp, x, y, size, size);
    }
    else if (motif === 'maze') {
        // Concentric quarter-arcs from opposing corners like a modernist garden maze
        for (let i = 1; i <= 4; i++) {
            const r = (inner * i) / 4.2;
            ctx.beginPath();
            ctx.arc(x + pad, y + pad, r, 0, Math.PI * 0.5);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(x + size - pad, y + size - pad, r, Math.PI, Math.PI * 1.5);
            ctx.stroke();
        }
        // Corner L-brackets in top-right and bottom-left
        ctx.beginPath();
        ctx.moveTo(x + size * 0.55, y + pad);
        ctx.lineTo(x + size * 0.55, y + size * 0.35);
        ctx.lineTo(x + size - pad, y + size * 0.35);
        ctx.moveTo(x + size * 0.72, y + pad);
        ctx.lineTo(x + size * 0.72, y + size * 0.2);
        ctx.lineTo(x + size - pad, y + size * 0.2);
        ctx.stroke();
    }
    else if (motif === 'rings') {
        const cx = x + size / 2;
        const cy = y + size / 2;
        for (let i = 1; i <= 4; i++) {
            ctx.beginPath();
            ctx.arc(cx, cy, (inner * i) / 8.2, 0, Math.PI * 2);
            ctx.stroke();
        }
    }
    else if (motif === 'stripes') {
        const step = size / 6;
        for (let i = -size; i < size * 2; i += step) {
            ctx.beginPath();
            ctx.moveTo(x + i, y);
            ctx.lineTo(x + i - size, y + size);
            ctx.stroke();
        }
    }
    else if (motif === 'dots') {
        const cols = 4;
        const step = inner / cols;
        for (let r = 0; r < cols; r++) {
            for (let c = 0; c < cols; c++) {
                ctx.beginPath();
                ctx.arc(x + pad + step * (c + 0.5), y + pad + step * (r + 0.5), step * 0.32, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }
    else if (motif === 'diamond') {
        const cx = x + size / 2;
        const cy = y + size / 2;
        for (let i = 1; i <= 3; i++) {
            const r = (inner * i) / 6.2;
            ctx.beginPath();
            ctx.moveTo(cx, cy - r);
            ctx.lineTo(cx + r, cy);
            ctx.lineTo(cx, cy + r);
            ctx.lineTo(cx - r, cy);
            ctx.closePath();
            ctx.stroke();
        }
    }
    ctx.restore();
}
/**
 * Renders the Light-Background Camouflage Layer (Engines 1-6 & 8) onto a new Canvas.
 * Every drawn pixel is mathematically constrained to high pass-channel luminance (R=255 for Red/Cyan)
 * so it completely disappears through the decoder filter!
 */
export function renderCamouflageCanvas(camo, pair, targetMedium, width, height, customLogo) {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
    const palette = getActivePalette(pair, camo.paletteId, targetMedium);
    const bgColor = enforcePassChannelFloor(palette.bgColor, pair);
    const colors = palette.colors.map((hex) => enforcePassChannelFloor(hex, pair));
    const rand = createPRNG(camo.seed);
    const pick = () => colors[Math.floor(rand() * colors.length)];
    const resScale = width / 800;
    // Fill optical-pass-locked paper base (R=255, G=216, or B=255 -> 100% flat under decoder lens!)
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, width, height);
    switch (camo.engine) {
        // -------------------------------------------------------------------------
        // ENGINE 1: Binary Matrix + Pixel Mosaic (Example 1: Secret Message.jpg)
        // -------------------------------------------------------------------------
        case 'binary-mosaic': {
            const cell = Math.max(5, Math.round(10 * camo.scale * resScale));
            const cols = Math.ceil(width / cell);
            const rows = Math.ceil(height / cell);
            const fillProb = 0.45 + camo.density * 0.32; // ~0.55..0.77 colored blocks, rest white
            for (let r = 0; r < rows; r++) {
                for (let col = 0; col < cols; col++) {
                    if (rand() < fillProb) {
                        ctx.fillStyle = pick();
                        ctx.fillRect(col * cell, r * cell, cell + 0.5, cell + 0.5);
                    }
                }
            }
            // Overlay dense binary / code / suits matrix with subtle pass-locked outline for crisp legibility
            const customGlyphs = camo.matrixCharset === 'custom' ? parseCustomGlyphs(camo.matrixCustomChars.trim()) : [];
            const glyphs = camo.matrixCharset === 'custom' && customGlyphs.length > 0
                ? customGlyphs
                : MATRIX_CHARSETS[camo.matrixCharset === 'custom' ? 'binary' : camo.matrixCharset];
            const isWideGlyphSet = camo.matrixCharset === 'suits' ||
                camo.matrixCharset === 'suits-plus' ||
                (camo.matrixCharset === 'custom' && glyphs.some((g) => (g.codePointAt(0) ?? 0) > 127));
            const fontSize = Math.max(10, Math.round(24 * camo.scale * resScale));
            const stepX = fontSize * (isWideGlyphSet ? 0.94 : 0.62);
            const stepY = fontSize * (isWideGlyphSet ? 1.24 : 1.18);
            ctx.font = isWideGlyphSet
                ? `700 ${fontSize}px "Apple Symbols", "Noto Sans Symbols 2", "Noto Sans Cham", "Noto Sans Armenian", "Noto Sans Egyptian Hieroglyphs", "Segoe UI Symbol", "JetBrains Mono", sans-serif`
                : `700 ${fontSize}px "JetBrains Mono", monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineJoin = 'round';
            ctx.lineWidth = Math.max(1.5, 2.8 * resScale);
            const primaryRed = colors[0];
            const secondaryRed = colors[Math.min(1, colors.length - 1)];
            for (let y = stepY * 0.5; y < height + stepY * 0.5; y += stepY) {
                for (let x = stepX * 0.5; x < width + stepX * 0.5; x += stepX) {
                    const ch = glyphs[Math.floor(rand() * glyphs.length)];
                    const jx = (rand() - 0.5) * camo.chaos * stepX * 0.25;
                    const jy = (rand() - 0.5) * camo.chaos * stepY * 0.15;
                    ctx.strokeStyle = bgColor;
                    ctx.strokeText(ch, x + jx, y + jy);
                    ctx.fillStyle = rand() > 0.35 ? primaryRed : secondaryRed;
                    ctx.fillText(ch, x + jx, y + jy);
                }
            }
            break;
        }
        // -------------------------------------------------------------------------
        // ENGINE 2: Tangled Scribble Loops (Example 4: Secret Message4.jpg)
        // -------------------------------------------------------------------------
        case 'tangled-scribble': {
            const loopCount = Math.round((260 + camo.density * 620) / Math.max(0.55, camo.scale * 0.85));
            const baseStroke = Math.max(1.2, camo.strokeWidth * 0.95 * resScale);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            // Layer 1: Continuous multi-loop tangled coils across canvas
            const chains = Math.max(16, Math.round(loopCount / 8));
            for (let ch = 0; ch < chains; ch++) {
                let cx = rand() * width;
                let cy = rand() * height;
                let angle = rand() * Math.PI * 2;
                const segments = 6 + Math.floor(rand() * 8);
                ctx.strokeStyle = pick();
                ctx.lineWidth = baseStroke * (0.75 + rand() * 0.55);
                ctx.beginPath();
                ctx.moveTo(cx, cy);
                for (let s = 0; s < segments; s++) {
                    const r = (18 + rand() * 44) * camo.scale * resScale;
                    const spin = (rand() > 0.5 ? 1 : -1) * (1.2 + rand() * 2.1 + camo.chaos * 1.4);
                    const cp1x = cx + Math.cos(angle) * r * 1.3;
                    const cp1y = cy + Math.sin(angle) * r * 1.3;
                    angle += spin;
                    const nx = cx + Math.cos(angle) * r * (0.65 + rand() * 0.65);
                    const ny = cy + Math.sin(angle) * r * (0.65 + rand() * 0.65);
                    const cp2x = nx - Math.cos(angle + 0.7) * r * 1.25;
                    const cp2y = ny - Math.sin(angle + 0.7) * r * 1.25;
                    ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, nx, ny);
                    cx = nx;
                    cy = ny;
                }
                ctx.stroke();
            }
            // Layer 2: Organic overlapping hand-drawn oval loops for uniform coverage (eliminates blank gaps!)
            const gridStep = Math.max(24, Math.round((56 - camo.density * 26) * camo.scale * resScale));
            for (let gy = -gridStep * 0.5; gy < height + gridStep; gy += gridStep) {
                for (let gx = -gridStep * 0.5; gx < width + gridStep; gx += gridStep) {
                    const loopsHere = 1 + (rand() < camo.density ? 1 : 0);
                    for (let k = 0; k < loopsHere; k++) {
                        const ox = gx + (rand() - 0.5) * gridStep * 1.1;
                        const oy = gy + (rand() - 0.5) * gridStep * 1.1;
                        const rx = (14 + rand() * 28) * camo.scale * resScale;
                        const ry = rx * (0.65 + rand() * 0.65);
                        const rot = rand() * Math.PI * 2;
                        const startA = rand() * Math.PI * 2;
                        const sweep = Math.PI * (1.55 + rand() * 0.85);
                        ctx.strokeStyle = pick();
                        ctx.lineWidth = baseStroke * (0.8 + rand() * 0.45);
                        ctx.beginPath();
                        ctx.ellipse(ox, oy, rx, ry, rot, startA, startA + sweep);
                        ctx.stroke();
                    }
                }
            }
            break;
        }
        // -------------------------------------------------------------------------
        // ENGINE 3: Spirograph & Geometric Web Arcs (Example 5: Speech Bubble)
        // -------------------------------------------------------------------------
        case 'spirograph-arcs': {
            const baseStroke = Math.max(1.5, camo.strokeWidth * 1.15 * resScale);
            const cell = Math.max(38, Math.round((86 - camo.density * 36) * camo.scale * resScale));
            ctx.lineCap = 'round';
            // Overlapping interlocking rosette/spirograph hubs
            for (let y = -cell * 0.3; y < height + cell * 0.6; y += cell * 0.72) {
                for (let x = -cell * 0.3; x < width + cell * 0.6; x += cell * 0.72) {
                    const cx = x + (rand() - 0.5) * cell * (0.35 + camo.chaos * 0.4);
                    const cy = y + (rand() - 0.5) * cell * (0.35 + camo.chaos * 0.4);
                    const petals = 5 + Math.floor(rand() * 5);
                    const radius = cell * (0.45 + rand() * 0.4);
                    const baseRot = rand() * Math.PI * 2;
                    ctx.strokeStyle = pick();
                    ctx.lineWidth = baseStroke * (0.85 + rand() * 0.4);
                    for (let p = 0; p < petals; p++) {
                        const a = baseRot + (p / petals) * Math.PI * 2;
                        const px = cx + Math.cos(a) * radius * 0.48;
                        const py = cy + Math.sin(a) * radius * 0.48;
                        ctx.beginPath();
                        ctx.arc(px, py, radius * 0.52, 0, Math.PI * 2);
                        ctx.stroke();
                    }
                }
            }
            // Extra sweeping cross-arcs for continuous dense web like Example 5
            const extraArcs = Math.round(90 + camo.density * 200);
            for (let i = 0; i < extraArcs; i++) {
                const cx = rand() * width;
                const cy = rand() * height;
                const r = (24 + rand() * 72) * camo.scale * resScale;
                const sa = rand() * Math.PI * 2;
                ctx.strokeStyle = pick();
                ctx.lineWidth = baseStroke * (0.8 + rand() * 0.5);
                ctx.beginPath();
                ctx.arc(cx, cy, r, sa, sa + Math.PI * (0.8 + rand() * 1.4));
                ctx.stroke();
            }
            break;
        }
        // -------------------------------------------------------------------------
        // ENGINE 4: Confetti / Pebble Stipple (Example 2 bottom-left Apple)
        // -------------------------------------------------------------------------
        case 'confetti-stipple': {
            const step = Math.max(8, Math.round((20 - camo.density * 9) * camo.scale * resScale));
            for (let y = 0; y < height + step; y += step) {
                for (let x = 0; x < width + step; x += step) {
                    const jitter = step * (0.42 + camo.chaos * 0.35);
                    const cx = x + (rand() - 0.5) * jitter * 2;
                    const cy = y + (rand() - 0.5) * jitter * 2;
                    const r = step * (0.28 + rand() * 0.34);
                    const shapeType = rand();
                    ctx.fillStyle = pick();
                    ctx.save();
                    ctx.translate(cx, cy);
                    ctx.rotate(rand() * Math.PI * 2);
                    if (shapeType < 0.4) {
                        // Organic rounded pebble polygon
                        const sides = 5 + Math.floor(rand() * 3);
                        ctx.beginPath();
                        for (let i = 0; i < sides; i++) {
                            const a = (i / sides) * Math.PI * 2;
                            const rr = r * (0.72 + rand() * 0.5);
                            const px = Math.cos(a) * rr;
                            const py = Math.sin(a) * rr;
                            if (i === 0)
                                ctx.moveTo(px, py);
                            else
                                ctx.lineTo(px, py);
                        }
                        ctx.closePath();
                        ctx.fill();
                    }
                    else if (shapeType < 0.72) {
                        // Confetti pill / bar
                        ctx.beginPath();
                        ctx.roundRect(-r * 1.15, -r * 0.55, r * 2.3, r * 1.1, r * 0.45);
                        ctx.fill();
                    }
                    else {
                        // Hollow ring or solid dot
                        ctx.beginPath();
                        ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
                        if (rand() > 0.35)
                            ctx.fill();
                        else {
                            ctx.strokeStyle = pick();
                            ctx.lineWidth = Math.max(1.5, r * 0.42);
                            ctx.stroke();
                        }
                    }
                    ctx.restore();
                }
            }
            break;
        }
        // -------------------------------------------------------------------------
        // ENGINE 5: Decoy Text Scramble (Example 2: TOP SECRET / Qwerty / Jaffa)
        // -------------------------------------------------------------------------
        case 'decoy-text': {
            const phrase = (camo.decoyText.trim() || 'TOP SECRET RED REVEAL ') + ' ';
            const fontMap = {
                mixed: [
                    '"Playfair Display", Georgia, serif',
                    '"Space Grotesk", sans-serif',
                    '"JetBrains Mono", monospace',
                    '"Inter", sans-serif',
                ],
                monospace: ['"JetBrains Mono", monospace'],
                serif: ['"Playfair Display", Georgia, serif'],
                'bold-sans': ['"Space Grotesk", "Inter", sans-serif'],
            };
            const fonts = fontMap[camo.decoyFontStyle];
            if (camo.decoyOverlapStyle === 'scramble') {
                // Multi-layered dense overlapping colorful letter soup (Example 2 QwerTyuiop)
                const layers = 2 + Math.round(camo.density * 2);
                const fontSize = Math.round(42 * camo.scale * resScale);
                const stepY = fontSize * (1.05 - camo.density * 0.25);
                ctx.textBaseline = 'middle';
                ctx.textAlign = 'center';
                for (let layer = 0; layer < layers; layer++) {
                    let charIdx = layer * 7;
                    for (let y = fontSize * 0.4; y < height + fontSize * 0.4; y += stepY) {
                        const stepX = fontSize * (0.62 + (layer % 2) * 0.08);
                        for (let x = stepX * 0.5; x < width + stepX; x += stepX) {
                            const ch = phrase[charIdx % phrase.length];
                            charIdx++;
                            if (ch === ' ' && rand() > 0.3)
                                continue;
                            const fam = fonts[Math.floor(rand() * fonts.length)];
                            const weight = rand() > 0.4 ? 700 : 600;
                            const fz = fontSize * (0.8 + rand() * 0.42);
                            ctx.font = `${weight} ${fz}px ${fam}`;
                            ctx.fillStyle = pick();
                            const jx = (rand() - 0.5) * fontSize * (0.25 + camo.chaos * 0.45);
                            const jy = (rand() - 0.5) * fontSize * (0.2 + camo.chaos * 0.35);
                            ctx.save();
                            ctx.translate(x + jx, y + jy);
                            ctx.rotate((rand() - 0.5) * camo.chaos * 0.35);
                            ctx.fillText(ch, 0, 0);
                            ctx.restore();
                        }
                    }
                }
            }
            else {
                // Interleaved / Alternating repeating decoy lines (Example 2 TOP SECRET & Jaffa Cakes)
                const fontSize = Math.round(30 * camo.scale * resScale);
                const stepY = fontSize * (camo.decoyOverlapStyle === 'alternating' ? 1.18 : 1.04);
                ctx.textBaseline = 'middle';
                ctx.textAlign = 'left';
                const repeated = phrase.repeat(Math.ceil(160 / Math.max(1, phrase.length)));
                let rowIdx = 0;
                for (let y = stepY * 0.5; y < height + stepY; y += stepY) {
                    const fam = fonts[rowIdx % fonts.length];
                    ctx.font = `700 ${fontSize}px ${fam}`;
                    let curX = -((rowIdx * 47) % 180) * resScale;
                    let i = rowIdx * 3;
                    while (curX < width + fontSize) {
                        const ch = repeated[i % repeated.length];
                        i++;
                        // Occasional contrasting yellow/orange character just like TOP[R]SECRET!
                        ctx.fillStyle =
                            camo.decoyOverlapStyle === 'alternating'
                                ? rand() < 0.22
                                    ? colors[Math.min(3, colors.length - 1)]
                                    : colors[0]
                                : pick();
                        const w = ctx.measureText(ch).width;
                        ctx.fillText(ch, curX, y + (rand() - 0.5) * camo.chaos * 5 * resScale);
                        curX += w + (camo.decoyOverlapStyle === 'alternating' ? 1.5 : 0.5) * resScale;
                    }
                    rowIdx++;
                }
                // Light secondary shifted pass when density > 0.65 for stronger visual camouflage
                if (camo.density > 0.65 && camo.decoyOverlapStyle === 'interleaved') {
                    ctx.globalAlpha = 0.72;
                    for (let y = stepY * 0.95; y < height + stepY; y += stepY * 1.15) {
                        ctx.font = `600 ${Math.round(fontSize * 0.85)}px ${fonts[0]}`;
                        ctx.fillStyle = colors[Math.min(2, colors.length - 1)];
                        ctx.fillText(repeated, -((y * 1.7) % 240), y);
                    }
                    ctx.globalAlpha = 1;
                }
            }
            break;
        }
        // -------------------------------------------------------------------------
        // ENGINE 6: Repeating Logo/Motif + Pixel Confetti (Example 3: Yallingup Maze)
        // -------------------------------------------------------------------------
        case 'logo-mosaic': {
            // Base: Dense fine-grain colorful pixel confetti noise
            const pxSize = Math.max(4, Math.round(6 * camo.scale * resScale));
            const cols = Math.ceil(width / pxSize);
            const rows = Math.ceil(height / pxSize);
            const confettiProb = 0.55 + camo.density * 0.3;
            for (let r = 0; r < rows; r++) {
                for (let col = 0; col < cols; col++) {
                    if (rand() < confettiProb) {
                        ctx.fillStyle = pick();
                        ctx.fillRect(col * pxSize, r * pxSize, pxSize + 0.5, pxSize + 0.5);
                    }
                }
            }
            // Foreground: Repeating grid of crisp white-framed geometric/logo tiles!
            const gridCols = Math.max(3, Math.round(7 / Math.max(0.55, camo.scale * 0.85)));
            const tilePitch = width / gridCols;
            const tileSize = tilePitch * 0.76;
            const gridRows = Math.ceil(height / tilePitch);
            const primaryColor = colors[0];
            // Center hero tile bounds (like Yallingup MAZE centerpiece!)
            const heroSize = tilePitch * 1.75;
            const heroX = (width - heroSize) / 2;
            const heroY = (height - heroSize) / 2;
            for (let r = 0; r < gridRows; r++) {
                for (let col = 0; col < gridCols; col++) {
                    const tx = col * tilePitch + (tilePitch - tileSize) / 2;
                    const ty = r * tilePitch + (tilePitch - tileSize) / 2;
                    // Skip tiles underneath hero centerpiece
                    const cx = tx + tileSize / 2;
                    const cy = ty + tileSize / 2;
                    if (cx > heroX - tileSize * 0.25 &&
                        cx < heroX + heroSize + tileSize * 0.25 &&
                        cy > heroY - tileSize * 0.25 &&
                        cy < heroY + heroSize + tileSize * 0.25) {
                        continue;
                    }
                    drawMazeTile(ctx, tx, ty, tileSize, primaryColor, bgColor, camo.tileMotif, customLogo, pair);
                }
            }
            // Draw hero centerpiece tile
            drawMazeTile(ctx, heroX, heroY, heroSize, primaryColor, bgColor, camo.tileMotif, customLogo, pair);
            break;
        }
        // -------------------------------------------------------------------------
        // ENGINE 8: Solid Badge + White Decoy Headline + Labyrinth (Example 2 Badge)
        // -------------------------------------------------------------------------
        case 'badge-labyrinth': {
            // Solid vivid primary red fill (R=255 -> turns completely invisible under red lens!)
            ctx.fillStyle = colors[0];
            ctx.fillRect(0, 0, width, height);
            // Textured lighter coral/orange/pink labyrinth squiggles (all R=255!)
            const strokeW = Math.max(2, camo.strokeWidth * 1.15 * resScale);
            const squiggleCount = Math.round(140 + camo.density * 300);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            for (let i = 0; i < squiggleCount; i++) {
                let sx = rand() * width;
                let sy = rand() * height;
                ctx.strokeStyle = colors[1 + Math.floor(rand() * Math.max(1, colors.length - 1))];
                ctx.lineWidth = strokeW * (0.7 + rand() * 0.6);
                ctx.beginPath();
                ctx.moveTo(sx, sy);
                const steps = 4 + Math.floor(rand() * 5);
                for (let s = 0; s < steps; s++) {
                    const ang = rand() * Math.PI * 2;
                    const len = (14 + rand() * 28) * camo.scale * resScale;
                    const mx = sx + Math.cos(ang + 0.6) * len * 0.6;
                    const my = sy + Math.sin(ang + 0.6) * len * 0.6;
                    sx += Math.cos(ang) * len;
                    sy += Math.sin(ang) * len;
                    ctx.quadraticCurveTo(mx, my, sx, sy);
                }
                ctx.stroke();
            }
            // Bold Pass-Locked Bright Decoy Headline Text (shares exact passCeiling -> 100% invisible through decoder filter!)
            const headline = camo.badgeHeadline.trim();
            const subline = camo.badgeSubline.trim();
            if (headline || subline) {
                ctx.save();
                ctx.fillStyle = enforcePassChannelFloor('#ffffff', pair);
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                const mainSize = Math.round(92 * camo.scale * resScale);
                ctx.font = `800 ${mainSize}px "Space Grotesk", "Inter", sans-serif`;
                if (headline && subline) {
                    ctx.fillText(headline, width / 2, height * 0.41);
                    ctx.font = `800 ${Math.round(mainSize * 0.92)}px "Space Grotesk", "Inter", sans-serif`;
                    ctx.fillText(subline, width / 2, height * 0.59);
                }
                else {
                    ctx.fillText(headline || subline, width / 2, height / 2);
                }
                ctx.restore();
            }
            break;
        }
        // Dark letter grid is rendered directly in its specialized dark-mode compositor
        case 'dark-letter-grid': {
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, width, height);
            break;
        }
    }
    return c;
}
/**
 * Specialized Renderer for Engine 7: Dark-Mode Chromatic Letter Grid & Reverse-Ishihara Mosaic
 * (Homage to Example 2's Top Black Banner: "PINSHARP / INNOVATIONS / RED REVEAL").
 *
 * On pure black (#000000):
 *  - Secret letters/dots use HIGH pass-channel colors (Red, Orange, Gold, Hot Pink -> R=255)
 *  - Decoy letters/dots use LOW pass-channel colors (Green, Blue, Cyan, Cobalt -> R<=25)
 * Through a Red lens, decoy letters vanish into black while secret letters shine brightly!
 */
export function renderDarkChromaticGrid(camo, secret, secretMask, pair, width, height) {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);
    const rand = createPRNG(camo.seed);
    const pickSecret = () => pair.darkSecretColors[Math.floor(rand() * pair.darkSecretColors.length)];
    const pickDecoy = () => pair.darkDecoyColors[Math.floor(rand() * pair.darkDecoyColors.length)];
    const hasVisualArtwork = (secret.image.enabled && secret.image.dataUrl) ||
        secret.stamp.id !== 'none' ||
        secret.drawingEnabled;
    // Mode B: Dark Chromatic Dot/Glyph Mosaic for hiding Pictures/Logos/Drawings on black!
    if (camo.darkUseImageMosaic || (hasVisualArtwork && !secret.text.enabled)) {
        const cell = Math.max(10, Math.round((24 - camo.density * 11) * camo.scale * (width / 800)));
        const cols = Math.floor(width / cell);
        const rows = Math.floor(height / cell);
        const padX = (width - cols * cell) / 2;
        const padY = (height - rows * cell) / 2;
        const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${Math.round(cell * 0.86)}px "Space Grotesk", monospace`;
        for (let r = 0; r < rows; r++) {
            for (let col = 0; col < cols; col++) {
                const cx = padX + (col + 0.5) * cell;
                const cy = padY + (r + 0.5) * cell;
                const sx = Math.min(width - 1, Math.max(0, Math.round(cx)));
                const sy = Math.min(height - 1, Math.max(0, Math.round(cy)));
                const sig = secretMask[sy * width + sx];
                ctx.fillStyle = sig > 0.35 ? pickSecret() : pickDecoy();
                if (camo.chaos > 0.5) {
                    // Reverse-Ishihara glowing dots
                    ctx.beginPath();
                    ctx.arc(cx, cy, cell * (0.34 + rand() * 0.1), 0, Math.PI * 2);
                    ctx.fill();
                }
                else {
                    // Chromatic glyph mosaic
                    const ch = alphabet[Math.floor(rand() * alphabet.length)];
                    ctx.fillText(ch, cx, cy);
                }
            }
        }
        return c;
    }
    // Mode A: Authentic Hidden-Word Chromatic Cipher Grid (Example 2 black banner!)
    const rawLines = (secret.text.text || 'RED REVEAL')
        .toUpperCase()
        .split('\n')
        .map((l) => l.replace(/[^A-Z0-9!?$]/g, ''))
        .filter((l) => l.length > 0);
    const lines = rawLines.length > 0 ? rawLines : ['REDREVEAL'];
    const maxLineLen = Math.max(...lines.map((l) => l.length));
    const rows = Math.max(camo.darkGridRows, lines.length);
    const cols = Math.max(camo.darkGridCols, Math.ceil(maxLineLen * 1.45));
    const decoyPool = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const padX = width * 0.055;
    const padY = height * 0.09;
    const cellW = (width - padX * 2) / cols;
    const cellH = (height - padY * 2) / rows;
    const fontSize = Math.min(cellW * 0.92, cellH * 0.78);
    ctx.font = `800 ${Math.round(fontSize)}px "Space Grotesk", "Inter", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Center secret lines vertically across the rows
    const startRow = Math.floor((rows - lines.length) / 2);
    for (let r = 0; r < rows; r++) {
        const secretLineIdx = r - startRow;
        const secretStr = secretLineIdx >= 0 && secretLineIdx < lines.length ? lines[secretLineIdx] : '';
        // Pick monotonically increasing column slots for the secret letters on this row!
        const secretColMap = new Map();
        if (secretStr.length > 0) {
            // Spread letters naturally across the row with organic random gaps
            const indices = [];
            const slots = Array.from({ length: cols }, (_, i) => i);
            // Fisher-Yates pick secretStr.length slots, then sort ascending so secret reads left-to-right!
            for (let i = slots.length - 1; i > 0; i--) {
                const j = Math.floor(rand() * (i + 1));
                [slots[i], slots[j]] = [slots[j], slots[i]];
            }
            const chosen = slots.slice(0, Math.min(cols, secretStr.length)).sort((a, b) => a - b);
            for (let k = 0; k < chosen.length; k++) {
                indices.push(chosen[k]);
                secretColMap.set(chosen[k], secretStr[k]);
            }
        }
        for (let col = 0; col < cols; col++) {
            const cx = padX + (col + 0.5) * cellW;
            const cy = padY + (r + 0.5) * cellH;
            const isSecret = secretColMap.has(col);
            const ch = isSecret
                ? secretColMap.get(col)
                : decoyPool[Math.floor(rand() * decoyPool.length)];
            ctx.fillStyle = isSecret ? pickSecret() : pickDecoy();
            ctx.fillText(ch, cx, cy);
        }
    }
    return c;
}
