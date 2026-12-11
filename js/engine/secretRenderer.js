import { drawVectorStamp } from './vectorStamps.js';
export function getSecretImageDrawMetrics(img, scale, offsetX, offsetY, width, height) {
    const fitScale = Math.min(width / Math.max(1, img.naturalWidth), height / Math.max(1, img.naturalHeight)) *
        0.82 *
        scale;
    return {
        cx: width / 2 + offsetX * width,
        cy: height / 2 + offsetY * height,
        drawW: img.naturalWidth * fitScale,
        drawH: img.naturalHeight * fitScale,
    };
}
/**
 * Processes an uploaded secret image into a clean 0..1 signal mask on a target canvas
 * using one of 4 specialized color-reveal preprocessing algorithms:
 *  - grayscale: smooth photographic luminance (Example 3 Australia map)
 *  - threshold: crisp graphic logo / silhouette / QR code
 *  - edge-art: 3x3 Sobel edge extraction (turns any photo into hideable line art like Example 2 Apple)
 *  - dither: Floyd-Steinberg stipple halftoning (breaks solid tones into camouflaged micro-dots)
 */
export function renderProcessedImageToMask(targetCtx, img, cfg, width, height) {
    const temp = document.createElement('canvas');
    temp.width = width;
    temp.height = height;
    const tctx = temp.getContext('2d');
    // White background (transparent pixels treated as empty background = 0 secret signal)
    tctx.fillStyle = '#ffffff';
    tctx.fillRect(0, 0, width, height);
    const { cx, cy, drawW, drawH } = getSecretImageDrawMetrics(img, cfg.scale, cfg.offsetX, cfg.offsetY, width, height);
    tctx.save();
    tctx.translate(cx, cy);
    tctx.rotate((cfg.rotation * Math.PI) / 180);
    tctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    tctx.restore();
    const imgData = tctx.getImageData(0, 0, width, height);
    const d = imgData.data;
    const n = width * height;
    // Step 1: Convert to luminance array [0..255] with contrast/brightness adjustment
    const lum = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        const idx = i * 4;
        let y = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
        y = (y - 128) * cfg.contrast + 128 + cfg.brightness;
        y = Math.max(0, Math.min(255, y));
        lum[i] = cfg.invert ? 255 - y : y;
    }
    // Output intensity array (0 = white/empty, 255 = dark/full secret ink)
    const out = new Uint8ClampedArray(n);
    if (cfg.processMode === 'grayscale') {
        for (let i = 0; i < n; i++) {
            out[i] = Math.round(255 - lum[i]);
        }
    }
    else if (cfg.processMode === 'threshold') {
        const th = cfg.threshold;
        // Soft 12-level anti-alias band around threshold for crisp curves
        for (let i = 0; i < n; i++) {
            const v = lum[i];
            if (v < th - 8)
                out[i] = 255;
            else if (v > th + 8)
                out[i] = 0;
            else
                out[i] = Math.round(((th + 8 - v) / 16) * 255);
        }
    }
    else if (cfg.processMode === 'edge-art') {
        // 3x3 Sobel operator -> turns photographs into clean line art!
        const sens = Math.max(0.25, (255 - cfg.threshold + 40) / 120);
        for (let y = 1; y < height - 1; y++) {
            const row = y * width;
            for (let x = 1; x < width - 1; x++) {
                const tl = lum[row - width + x - 1];
                const tc = lum[row - width + x];
                const tr = lum[row - width + x + 1];
                const ml = lum[row + x - 1];
                const mr = lum[row + x + 1];
                const bl = lum[row + width + x - 1];
                const bc = lum[row + width + x];
                const br = lum[row + width + x + 1];
                const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
                const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
                const mag = Math.sqrt(gx * gx + gy * gy) * 0.55 * sens;
                out[row + x] = mag > 22 ? Math.min(255, Math.round(mag)) : 0;
            }
        }
    }
    else if (cfg.processMode === 'dither') {
        // Floyd-Steinberg error-diffusion dithering (2x2 block scale for crisp visibility)
        const buf = new Float32Array(lum);
        for (let y = 0; y < height; y++) {
            const row = y * width;
            for (let x = 0; x < width; x++) {
                const i = row + x;
                const oldVal = buf[i];
                const newVal = oldVal < cfg.threshold ? 0 : 255;
                out[i] = 255 - newVal;
                const err = oldVal - newVal;
                if (x + 1 < width)
                    buf[i + 1] += (err * 7) / 16;
                if (y + 1 < height) {
                    if (x > 0)
                        buf[i + width - 1] += (err * 3) / 16;
                    buf[i + width] += (err * 5) / 16;
                    if (x + 1 < width)
                        buf[i + width + 1] += (err * 1) / 16;
                }
            }
        }
    }
    // Paint onto targetCtx using alpha = out[i] in black
    const outImg = tctx.createImageData(width, height);
    const od = outImg.data;
    for (let i = 0; i < n; i++) {
        const idx = i * 4;
        od[idx] = 0;
        od[idx + 1] = 0;
        od[idx + 2] = 0;
        od[idx + 3] = out[i];
    }
    tctx.putImageData(outImg, 0, 0);
    targetCtx.drawImage(temp, 0, 0);
}
/**
 * Helper to draw text with manual letter-spacing support across all browsers.
 */
function drawSpacedLine(ctx, line, x, y, letterSpacing, align, outlineOnly) {
    if (Math.abs(letterSpacing) < 0.1) {
        ctx.textAlign = align;
        if (outlineOnly)
            ctx.strokeText(line, x, y);
        else
            ctx.fillText(line, x, y);
        return;
    }
    const chars = Array.from(line);
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const totalWidth = widths.reduce((acc, w) => acc + w, 0) + Math.max(0, chars.length - 1) * letterSpacing;
    let curX = x;
    if (align === 'center')
        curX = x - totalWidth / 2;
    else if (align === 'right')
        curX = x - totalWidth;
    ctx.textAlign = 'left';
    for (let i = 0; i < chars.length; i++) {
        if (outlineOnly)
            ctx.strokeText(chars[i], curX, y);
        else
            ctx.fillText(chars[i], curX, y);
        curX += widths[i] + letterSpacing;
    }
}
/**
 * Renders the complete Secret A mask (combining Text + Uploaded Image + Vector Stamp + Freehand Drawing)
 * into a Float32Array of signal intensities in [0, 1] (0 = background, 1 = full secret).
 */
export function renderSecretMask(secret, width, height, loadedImage, drawingCanvas) {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, width, height);
    // 1. Uploaded Image Layer
    if (secret.image.enabled && loadedImage && loadedImage.complete && loadedImage.naturalWidth > 0) {
        renderProcessedImageToMask(ctx, loadedImage, secret.image, width, height);
    }
    // 2. Built-in Vector Stamp Layer
    if (secret.stamp.id !== 'none') {
        ctx.save();
        const s = (Math.min(width, height) / 240) * secret.stamp.scale;
        ctx.translate(width / 2 + secret.stamp.offsetX * width, height / 2 + secret.stamp.offsetY * height);
        ctx.scale(s, s);
        drawVectorStamp(ctx, secret.stamp.id, secret.stamp.strokeOnly);
        ctx.restore();
    }
    // 3. Freehand Drawing Layer
    if (secret.drawingEnabled && drawingCanvas) {
        ctx.drawImage(drawingCanvas, 0, 0, width, height);
    }
    // 4. Secret Text Layer
    if (secret.text.enabled && secret.text.text.trim().length > 0) {
        const t = secret.text;
        ctx.save();
        ctx.translate(width / 2 + t.offsetX * width, height / 2 + t.offsetY * height);
        ctx.rotate((t.rotation * Math.PI) / 180);
        const scaledFontSize = t.fontSize * (width / 800);
        const fontStyle = t.italic ? 'italic' : 'normal';
        ctx.font = `${fontStyle} ${t.fontWeight} ${scaledFontSize}px ${t.fontFamily}`;
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#000000';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = Math.max(1.5, t.outlineWidth * (width / 800));
        ctx.lineJoin = 'round';
        const lines = t.text.split('\n');
        const stepY = scaledFontSize * t.lineHeight;
        const totalH = (lines.length - 1) * stepY;
        const startY = -totalH / 2;
        const anchorX = t.align === 'left' ? -width * 0.42 : t.align === 'right' ? width * 0.42 : 0;
        for (let i = 0; i < lines.length; i++) {
            drawSpacedLine(ctx, lines[i], anchorX, startY + i * stepY, t.letterSpacing * (width / 800), t.align, t.outlineOnly);
        }
        ctx.restore();
    }
    const data = ctx.getImageData(0, 0, width, height).data;
    const mask = new Float32Array(width * height);
    for (let i = 0; i < width * height; i++) {
        mask[i] = data[i * 4 + 3] / 255;
    }
    return mask;
}
/**
 * Renders optional Dual-Lens Layer B (revealed under the complementary Cyan filter).
 */
export function renderDualSecretMask(secret, width, height) {
    if (!secret.dualLayer.enabled || !secret.dualLayer.text.trim())
        return null;
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, width, height);
    const scaledFontSize = secret.dualLayer.fontSize * (width / 800);
    ctx.font = `700 ${scaledFontSize}px "Space Grotesk", "Inter", sans-serif`;
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = secret.dualLayer.text.split('\n');
    const stepY = scaledFontSize * 1.25;
    const startY = height / 2 - ((lines.length - 1) * stepY) / 2;
    for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], width / 2, startY + i * stepY);
    }
    const data = ctx.getImageData(0, 0, width, height).data;
    const mask = new Float32Array(width * height);
    for (let i = 0; i < width * height; i++) {
        mask[i] = data[i * 4 + 3] / 255;
    }
    return mask;
}
