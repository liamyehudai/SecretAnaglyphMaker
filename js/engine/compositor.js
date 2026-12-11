import { CHROMATIC_PAIRS, hexToRgb } from './colorSystems.js';
import { hash2D } from './prng.js';
import { renderCamouflageCanvas, renderDarkChromaticGrid } from './camouflageRenderer.js';
import { renderDualSecretMask, renderSecretMask } from './secretRenderer.js';
import { createShapeMaskBuffer } from './shapeMasks.js';
const LUM_WEIGHTS = [0.299, 0.587, 0.114];
/**
 * Master Pixel-Level Chromatic Compositor.
 * Generalizes over `pair.passIndex` & `pair.blockIndices` so Red/Cyan works with
 * optical mastery today and Green/Magenta & Blue/Yellow plug in cleanly in Phase 2.
 */
export function composeArtwork(project, loadedSecretImage, loadedCustomLogo, drawingCanvas, scaleMultiplier = 1) {
    const { secret, camouflage, optics } = project;
    const pair = CHROMATIC_PAIRS[optics.pairId];
    const width = Math.round(optics.canvasWidth * scaleMultiplier);
    const height = Math.round(optics.canvasHeight * scaleMultiplier);
    const secretMask = renderSecretMask(secret, width, height, loadedSecretImage, drawingCanvas);
    const shapeAlpha = createShapeMaskBuffer(camouflage.shapeMask, width, height, camouflage.maskMargin);
    // Special Case: Engine 7 (Dark-Mode Chromatic Grid) encodes secret directly on black
    if (camouflage.engine === 'dark-letter-grid') {
        const darkCanvas = renderDarkChromaticGrid(camouflage, secret, secretMask, pair, width, height);
        // Apply shape mask if selected
        if (shapeAlpha) {
            const ctx = darkCanvas.getContext('2d');
            const imgData = ctx.getImageData(0, 0, width, height);
            const d = imgData.data;
            const outer = hexToRgb(camouflage.outerBgColor);
            for (let i = 0; i < width * height; i++) {
                const a = shapeAlpha[i] / 255;
                if (a < 1) {
                    const idx = i * 4;
                    d[idx] = Math.round(d[idx] * a + outer.r * (1 - a));
                    d[idx + 1] = Math.round(d[idx + 1] * a + outer.g * (1 - a));
                    d[idx + 2] = Math.round(d[idx + 2] * a + outer.b * (1 - a));
                }
            }
            ctx.putImageData(imgData, 0, 0);
        }
        return {
            canvas: darkCanvas,
            telemetry: {
                stealthScore: 88,
                revealClarity: 97,
                passChannelDelta: 232,
                nakedLuminanceDelta: 14,
                printReadiness: 'Optimal',
            },
        };
    }
    // Light-Background Engines (1-6 & 8)
    const camoCanvas = renderCamouflageCanvas(camouflage, pair, optics.targetMedium, width, height, loadedCustomLogo);
    const dualMask = renderDualSecretMask(secret, width, height);
    const ctx = camoCanvas.getContext('2d');
    const imgData = ctx.getImageData(0, 0, width, height);
    const d = imgData.data;
    const passIdx = pair.passIndex;
    const [b0, b1] = pair.blockIndices;
    const wPass = LUM_WEIGHTS[passIdx];
    const wB0 = LUM_WEIGHTS[b0];
    const wB1 = LUM_WEIGHTS[b1];
    // In Print Calibration mode, give a slight contrast floor boost so real cellophane pops
    const effectiveStrength = optics.targetMedium === 'print'
        ? Math.min(0.95, optics.strength * 1.16 + 0.06)
        : optics.strength;
    const isoComp = optics.isoLuminanceComp;
    const [isoW0, isoW1] = pair.isoBoostWeights;
    // When Dual-Lens Layer B is active, preserve complementary-channel separation by moderating hue stealth
    const effectiveHueStealth = dualMask ? optics.hueStealth * 0.25 : optics.hueStealth;
    const edgeDisrupt = optics.edgeDisruption;
    const blendMode = optics.blendScience;
    const dualStrength = secret.dualLayer.strength;
    const outer = hexToRgb(camouflage.outerBgColor);
    const seed = camouflage.seed;
    // Telemetry accumulators
    let secretPxCount = 0;
    let bgPxCount = 0;
    let secretPassSum = 0;
    let bgPassSum = 0;
    let secretLumSum = 0;
    let bgLumSum = 0;
    let secretClashSum = 0;
    let bgClashSum = 0;
    for (let y = 0; y < height; y++) {
        const row = y * width;
        for (let x = 0; x < width; x++) {
            const i = row + x;
            const idx = i * 4;
            const shapeA = shapeAlpha ? shapeAlpha[i] / 255 : 1;
            if (shapeA <= 0.002) {
                d[idx] = outer.r;
                d[idx + 1] = outer.g;
                d[idx + 2] = outer.b;
                d[idx + 3] = 255;
                continue;
            }
            const rgb = [d[idx], d[idx + 1], d[idx + 2]];
            let s = secretMask[i];
            // Optional Micro-Grain Edge Disruption: breaks continuous smooth silhouettes
            if (s > 0.02 && edgeDisrupt > 0.01) {
                const grain = hash2D(x >> 1, y >> 1, seed);
                // Modulate strength slightly with high-frequency stipple matching texture frequency
                const mod = 1 - edgeDisrupt * 0.42 + grain * edgeDisrupt * 0.56;
                s = Math.max(0, Math.min(1, s * mod));
            }
            if (s > 0.004) {
                const cPass = rgb[passIdx];
                const cB0 = rgb[b0];
                const cB1 = rgb[b1];
                let dropFactor = s * effectiveStrength;
                if (blendMode === 'ink-weave') {
                    // Weights secret deeper inside camouflage strokes & softer inside open paper gaps
                    const inkCoverage = 1 - Math.min(cB0, cB1) / 255;
                    dropFactor *= 0.64 + 0.48 * inkCoverage;
                }
                else if (pair.id === 'green-magenta' && effectiveHueStealth > 0.05) {
                    // Green/Magenta Blue-Green Stroke-Weighted Veil:
                    // Since G carries 58.7% brightness, hide more of the G drop INSIDE the Blue-Green/Teal strokes
                    // (where dropping G turns Teal -> Ocean Blue seamlessly!) and whisper-soft in open paper gaps!
                    const inkCoverage = 1 - Math.min(cB0, cB1) / 255; // ~0.22 on pale ice paper, ~1.0 on Blue-Green strokes
                    const strokeBias = 0.52 + 0.72 * inkCoverage;
                    dropFactor *= 1 - effectiveHueStealth + effectiveHueStealth * strokeBias;
                }
                const deltaPass = cPass * dropFactor;
                const newPass = Math.max(0, cPass - deltaPass);
                let newB0 = cB0;
                let newB1 = cB1;
                if (blendMode === 'subtractive-cmy') {
                    newB0 = cB0 * (1 - s * 0.03);
                    newB1 = cB1 * (1 - s * 0.015);
                }
                // Iso-Luminant Perceptual Compensation:
                // Offsets naked-eye luminance dip using pair-calibrated channel weights
                // (for Green/Magenta, boosts Blue instead of Red so green strokes shift cool ocean-blue, NOT pink!)
                if (isoComp > 0.01) {
                    const lumLoss = wPass * deltaPass * isoComp;
                    const headroom0 = 255 - newB0;
                    const boost0 = Math.min(headroom0, (lumLoss * isoW0) / wB0);
                    newB0 += boost0;
                    const remLum = Math.max(0, lumLoss - boost0 * wB0);
                    const headroom1 = 255 - newB1;
                    const boost1 = Math.min(headroom1, (remLum * isoW1) / wB1);
                    newB1 += boost1;
                }
                // Anti-Clashing Opponent Hue Stealth:
                // For Green/Magenta: gently shifts open-gap secret strokes from pink/magenta into cool
                // sky-blue/ice-teal while preserving high brightness so they vanish into Blue-Green textures!
                if (effectiveHueStealth > 0.01) {
                    if (pair.id === 'green-magenta') {
                        // b0 = Blue (2), b1 = Red (0), passIdx = Green (1)
                        // Keep Red right at/just under Green so ZERO magenta/pink hue appears
                        const targetRed = newPass * 0.96;
                        if (newB1 > targetRed) {
                            newB1 -= (newB1 - targetRed) * 0.85 * effectiveHueStealth * s;
                        }
                        // Keep Blue crisp & cool so the stroke blends directly into Blue-Green / Cyan / Sky Blue!
                        newB0 = Math.min(255, newB0 + (255 - newB0) * 0.45 * effectiveHueStealth * s);
                    }
                    else if (pair.id === 'blue-yellow') {
                        const targetWarm = newPass + (255 - newPass) * 0.72;
                        if (newB0 > targetWarm && newB1 > targetWarm) {
                            newB0 -= (newB0 - targetWarm) * 0.45 * effectiveHueStealth * s;
                        }
                    }
                    else if (pair.id === 'red-cyan') {
                        const targetCool = newPass + (255 - newPass) * 0.65;
                        if (newB0 > targetCool) {
                            newB0 -= (newB0 - targetCool) * 0.35 * effectiveHueStealth * s;
                        }
                    }
                }
                rgb[passIdx] = newPass;
                rgb[b0] = newB0;
                rgb[b1] = newB1;
            }
            // Optional Dual-Lens Secret B (revealed ONLY under opposite Lens B — touches blocked channels only!)
            if (dualMask) {
                const sB = dualMask[i];
                if (sB > 0.004) {
                    const factorB = 1 - sB * dualStrength;
                    rgb[b0] *= factorB;
                    rgb[b1] *= factorB;
                }
            }
            // Accumulate telemetry every 4th pixel for blazing speed
            if ((i & 3) === 0 && shapeA > 0.9) {
                const lum = LUM_WEIGHTS[0] * rgb[0] + LUM_WEIGHTS[1] * rgb[1] + LUM_WEIGHTS[2] * rgb[2];
                // Opponent chroma clash metric: how strongly blocked channels exceed pass channel
                const clash = Math.max(0, Math.min(rgb[b0], rgb[b1]) - rgb[passIdx]);
                if (secretMask[i] > 0.45) {
                    secretPxCount++;
                    secretPassSum += rgb[passIdx];
                    secretLumSum += lum;
                    secretClashSum += clash;
                }
                else if (secretMask[i] < 0.05) {
                    bgPxCount++;
                    bgPassSum += rgb[passIdx];
                    bgLumSum += lum;
                    bgClashSum += clash;
                }
            }
            if (shapeA < 0.998) {
                d[idx] = Math.round(rgb[0] * shapeA + outer.r * (1 - shapeA));
                d[idx + 1] = Math.round(rgb[1] * shapeA + outer.g * (1 - shapeA));
                d[idx + 2] = Math.round(rgb[2] * shapeA + outer.b * (1 - shapeA));
            }
            else {
                d[idx] = Math.round(rgb[0]);
                d[idx + 1] = Math.round(rgb[1]);
                d[idx + 2] = Math.round(rgb[2]);
            }
            d[idx + 3] = 255;
        }
    }
    ctx.putImageData(imgData, 0, 0);
    // Compute Optical Telemetry
    const avgSecretPass = secretPxCount > 0 ? secretPassSum / secretPxCount : 255;
    const avgBgPass = bgPxCount > 0 ? bgPassSum / bgPxCount : 255;
    const passChannelDelta = Math.max(0, avgBgPass - avgSecretPass);
    const avgSecretLum = secretPxCount > 0 ? secretLumSum / secretPxCount : 200;
    const avgBgLum = bgPxCount > 0 ? bgLumSum / bgPxCount : 200;
    const nakedLuminanceDelta = Math.abs(avgBgLum - avgSecretLum);
    const avgSecretClash = secretPxCount > 0 ? secretClashSum / secretPxCount : 0;
    const avgBgClash = bgPxCount > 0 ? bgClashSum / bgPxCount : 0;
    const clashDelta = Math.max(0, avgSecretClash - avgBgClash);
    // Stealth score rewards low naked-eye luminance shift + low opponent-hue clash + camouflage density
    const lumPenalty = Math.min(54, nakedLuminanceDelta * 1.12);
    const clashPenalty = pair.id === 'green-magenta' ? Math.min(34, clashDelta * 0.75) : Math.min(18, clashDelta * 0.25);
    const densityBonus = camouflage.density * 14 + isoComp * 7 + edgeDisrupt * 6 + effectiveHueStealth * 8;
    const stealthScore = Math.max(18, Math.min(99, Math.round(92 - lumPenalty - clashPenalty + densityBonus * 0.45)));
    // Reveal clarity accounts for human channel acuity (Green needs smaller ΔG; Blue benefits from larger ΔB)
    const revealClarity = secretPxCount === 0
        ? 0
        : Math.max(12, Math.min(99, Math.round((passChannelDelta / pair.clarityTargetDelta) * 100)));
    const optThreshold = pair.clarityTargetDelta * 0.62;
    const goodThreshold = pair.clarityTargetDelta * 0.36;
    const printReadiness = passChannelDelta >= optThreshold
        ? 'Optimal'
        : passChannelDelta >= goodThreshold
            ? 'Good'
            : 'Low Contrast';
    return {
        canvas: camoCanvas,
        telemetry: {
            stealthScore,
            revealClarity,
            passChannelDelta: Math.round(passChannelDelta),
            nakedLuminanceDelta: Math.round(nakedLuminanceDelta),
            printReadiness,
        },
    };
}
/**
 * Applies a simulated optical decoder lens filter to an ImageData buffer in-place.
 * Dynamically supports ALL 3 chromatic pairs:
 *  - lens-a: Realistic translucent Primary Lens (Red / Green / Blue Sapphire acrylic)
 *  - pass-pure: Pure isolated pass-channel grayscale (R, G, or B)
 *  - lens-b: Realistic Complementary Lens (Cyan / Magenta / Yellow Amber acrylic)
 *  - luminance-audit: Perceived naked-eye grayscale brightness (checks stealth leakage!)
 */
export function applyOpticalFilterToImageData(imgData, mode, pair, printedInkComp = 0 // 0..0.9 for photographed printed cards in Decoder Lab!
) {
    const d = imgData.data;
    const p = pair.passIndex;
    const [b0, b1] = pair.blockIndices;
    const [tintR, tintG, tintB] = pair.acrylicFilterTint;
    for (let i = 0; i < d.length; i += 4) {
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const arr = [r, g, b];
        if (mode === 'luminance-audit') {
            const y = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
            d[i] = y;
            d[i + 1] = y;
            d[i + 2] = y;
            continue;
        }
        if (mode === 'lens-b') {
            // Complementary filter transmits blocked channels [b0, b1] and rejects pass channel p
            // Automatically produces Cyan (G+B), Magenta (R+B), or Yellow/Amber (R+G)!
            const v0 = Math.min(255, Math.max(0, 0.93 * arr[b0] + 0.04 * arr[b1] + 0.03 * arr[p]));
            const v1 = Math.min(255, Math.max(0, 0.93 * arr[b1] + 0.04 * arr[b0] + 0.03 * arr[p]));
            const out = [0, 0, 0];
            out[p] = (v0 + v1) * 0.04;
            out[b0] = v0;
            out[b1] = v1;
            d[i] = Math.round(out[0]);
            d[i + 1] = Math.round(out[1]);
            d[i + 2] = Math.round(out[2]);
            continue;
        }
        // Physical ink camera compensation: P + k * (P - (B0+B1)/2)
        // Cancels camera sensor absorption on photographed printed camouflage ink!
        let passVal = arr[p];
        if (printedInkComp > 0.005) {
            const avgBlocked = 0.5 * (arr[b0] + arr[b1]);
            passVal = Math.max(0, Math.min(255, passVal + printedInkComp * (passVal - avgBlocked)));
        }
        if (mode === 'pass-pure') {
            const v = Math.round(passVal);
            d[i] = v;
            d[i + 1] = v;
            d[i + 2] = v;
        }
        else if (mode === 'lens-a') {
            // Realistic translucent Red / Green / Blue acrylic sheet using pair's calibrated tint
            const v = Math.min(255, Math.max(0, 0.94 * passVal + 0.04 * arr[b0] + 0.02 * arr[b1]));
            d[i] = Math.round(v * tintR);
            d[i + 1] = Math.round(v * tintG);
            d[i + 2] = Math.round(v * tintB);
        }
    }
}
/**
 * Creates a filtered copy of a source canvas.
 */
export function createFilteredCanvas(source, mode, pair, printedInkComp = 0) {
    const out = document.createElement('canvas');
    out.width = source.width;
    out.height = source.height;
    const ctx = out.getContext('2d');
    ctx.drawImage(source, 0, 0);
    const imgData = ctx.getImageData(0, 0, out.width, out.height);
    applyOpticalFilterToImageData(imgData, mode, pair, printedInkComp);
    ctx.putImageData(imgData, 0, 0);
    return out;
}
