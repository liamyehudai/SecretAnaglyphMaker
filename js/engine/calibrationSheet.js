import { CHROMATIC_PAIRS, enforcePassChannelFloor, getActivePalette, hexToRgb, rgbToHex } from './colorSystems.js';
import { hash2D } from './prng.js';
import { canvasToPngBlobWithPpi } from './printExporter.js';
import { renderUniformBinaryLayer } from './multiZoneCompositor.js';
export const CALIBRATION_STEPS = [0, 20, 40, 60, 80, 100];
export const GREEN_DEPTH_STEPS = [5, 8, 11, 14, 17, 20];
export const GREEN_FINE_DEPTH_STEPS = [10, 11, 12, 13, 14, 15];
export const CALIBRATION_225_ISO_STEPS = [0, 50, 100];
export const CALIBRATION_225_HUE_STEPS = [0, 50, 100];
export const CALIBRATION_225_DEPTH_STEPS = Array.from({ length: 25 }, (_, i) => (i + 1) * 4); // 4, 8, 12, ..., 100 (25 steps)
/**
 * 10 light-blue / pastel hue families (all B=255, starting at Soft Periwinkle & Lilac lightness or lighter)
 * crossed with 10 progressive white-lift tint steps = 100 light-blue print color combinations!
 */
export const BLUE_100_FAMILIES = [
    {
        id: 'periwinkle-lilac',
        code: 'F1',
        label: 'Periwinkle',
        sublabel: '& Lilac (Base)',
        colors: ['#5c7aff', '#5cc8ff', '#a86bff', '#e07aff', '#7599ff', '#5ce6ff'],
        bgColor: '#ffffff',
    },
    {
        id: 'pure-sky-cyan',
        code: 'F2',
        label: 'Pure Sky',
        sublabel: 'Cyan (0% Mag)',
        colors: ['#54d2ff', '#73deff', '#96ebff', '#63c4ff', '#82d8ff', '#4ac4ff'],
        bgColor: '#ffffff',
    },
    {
        id: 'cornflower-powder',
        code: 'F3',
        label: 'Cornflower',
        sublabel: 'Powder Blue',
        colors: ['#6b96ff', '#82adff', '#9cc2ff', '#70abff', '#8ac4ff', '#5e8dff'],
        bgColor: '#ffffff',
    },
    {
        id: 'aqua-glacier',
        code: 'F4',
        label: 'Aqua Ice',
        sublabel: 'Glacier Cyan',
        colors: ['#5eeaff', '#7cf2ff', '#6bd6ff', '#88e0ff', '#a6f2ff', '#5cc8ff'],
        bgColor: '#ffffff',
    },
    {
        id: 'soft-lavender',
        code: 'F5',
        label: 'Lavender',
        sublabel: '& Wisteria',
        colors: ['#9b7aff', '#b48eff', '#caa3ff', '#8a82ff', '#a896ff', '#d9adff'],
        bgColor: '#ffffff',
    },
    {
        id: 'orchid-sky',
        code: 'F6',
        label: 'Orchid Sky',
        sublabel: 'Wide Pastel',
        colors: ['#63ccff', '#8aa6ff', '#c48aff', '#f094ff', '#78ddff', '#ab8eff'],
        bgColor: '#ffffff',
    },
    {
        id: 'cotton-candy',
        code: 'F7',
        label: 'Sky & Pink',
        sublabel: 'Cotton Candy',
        colors: ['#6ad6ff', '#8ce3ff', '#ff9ee8', '#f5abff', '#9cb8ff', '#7acaff'],
        bgColor: '#ffffff',
    },
    {
        id: 'mint-sky-blue',
        code: 'F8',
        label: 'Mint-Sky',
        sublabel: 'Cool Aqua',
        colors: ['#66f5ff', '#7debff', '#78bcff', '#8fccff', '#5ce4ff', '#99dcff'],
        bgColor: '#ffffff',
    },
    {
        id: 'ice-sky-paper',
        code: 'F9',
        label: 'Ice Paper',
        sublabel: 'Tinted Cyan Bg',
        colors: ['#5cc4ff', '#739eff', '#8ad6ff', '#a1baff', '#66dcff', '#80b5ff'],
        bgColor: '#e8f6ff',
    },
    {
        id: 'periwinkle-paper',
        code: 'F10',
        label: 'Mist Paper',
        sublabel: 'Tinted Peri Bg',
        colors: ['#6b88ff', '#6ed2ff', '#b282ff', '#e694ff', '#85a6ff', '#70e4ff'],
        bgColor: '#eef0ff',
    },
];
export const BLUE_100_TINT_STEPS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.68, 0.76, 0.84];
function tintHexTowardWhite(hex, amount) {
    const rgb = hexToRgb(hex);
    const t = Math.max(0, Math.min(0.95, amount));
    return rgbToHex({
        r: rgb.r + (255 - rgb.r) * t,
        g: rgb.g + (255 - rgb.g) * t,
        b: 255, // Always pin Blue pass-channel ceiling to 255!
    });
}
export function getBlue100Palette(familyIdx, levelIdx) {
    const fam = BLUE_100_FAMILIES[Math.max(0, Math.min(BLUE_100_FAMILIES.length - 1, familyIdx))];
    const tint = BLUE_100_TINT_STEPS[Math.max(0, Math.min(BLUE_100_TINT_STEPS.length - 1, levelIdx))];
    return {
        id: `blue100-${fam.code.toLowerCase()}-l${levelIdx + 1}`,
        name: `${fam.code}·L${levelIdx + 1} (${fam.label} +${Math.round(tint * 100)}%)`,
        colors: fam.colors.map((c) => tintHexTowardWhite(c, tint)),
        bgColor: fam.bgColor === '#ffffff' ? '#ffffff' : tintHexTowardWhite(fam.bgColor, tint * 0.7),
    };
}
/**
 * 10 light-green / pastel mint / lime / aqua hue families crossed with 10 progressive white-lift tint steps
 * = 100 light-green print color combinations!
 *  - G1 starts at the exact current Classic Emerald, Lime & Gold (G=216) default and lifts smoothly toward G=255
 *  - G2..G10 lock ALL colors & paper backgrounds at G=255 (brightest possible green reflectance on CMYK paper!)
 */
export const GREEN_100_FAMILIES = [
    {
        id: 'classic-emerald-base',
        code: 'G1',
        label: 'Classic G=216',
        sublabel: 'Current Base',
        colors: ['#08d838', '#68d81a', '#c8d81a', '#00d89e', '#00d8eb', '#38d868'],
        bgColor: '#d4d8d4',
        baseGreenCeiling: 216,
    },
    {
        id: 'pure-spring-mint',
        code: 'G2',
        label: 'Spring Mint',
        sublabel: 'G=255 White Bg',
        colors: ['#5cff8a', '#7affa0', '#96ffb5', '#68ffa8', '#85ffbd', '#4dff7e'],
        bgColor: '#ffffff',
        baseGreenCeiling: 255,
    },
    {
        id: 'lemon-lime-light',
        code: 'G3',
        label: 'Lemon-Lime',
        sublabel: 'Low-Cyan Warm',
        colors: ['#a8ff5c', '#c4ff6b', '#dfff75', '#8cff66', '#b8ff7a', '#ebff80'],
        bgColor: '#ffffff',
        baseGreenCeiling: 255,
    },
    {
        id: 'seafoam-aqua',
        code: 'G4',
        label: 'Seafoam',
        sublabel: '& Pastel Aqua',
        colors: ['#5cffcf', '#7affdc', '#5cffe8', '#85ffea', '#6bffbc', '#99fff0'],
        bgColor: '#ffffff',
        baseGreenCeiling: 255,
    },
    {
        id: 'fresh-emerald-255',
        code: 'G5',
        label: 'Bright Lime',
        sublabel: '& Mint (G=255)',
        colors: ['#4dff6b', '#8eff4d', '#d4ff54', '#4dffc2', '#5ceeff', '#6eff94'],
        bgColor: '#ffffff',
        baseGreenCeiling: 255,
    },
    {
        id: 'pistachio-sage',
        code: 'G6',
        label: 'Pistachio',
        sublabel: '& Soft Sage',
        colors: ['#9eff96', '#b8ffa3', '#ceff9c', '#8cffb3', '#a8ffc4', '#d8ffb5'],
        bgColor: '#ffffff',
        baseGreenCeiling: 255,
    },
    {
        id: 'lagoon-mint-sky',
        code: 'G7',
        label: 'Lagoon Teal',
        sublabel: '& Sky-Mint',
        colors: ['#52ffd4', '#5cffee', '#7affff', '#66ffb8', '#80ffe8', '#9efffa'],
        bgColor: '#ffffff',
        baseGreenCeiling: 255,
    },
    {
        id: 'lime-sunshine-pop',
        code: 'G8',
        label: 'Meadow Pop',
        sublabel: 'Lime+Mint+Gold',
        colors: ['#70ff7a', '#b5ff5c', '#f0ff6b', '#66ffd9', '#8cffba', '#d9ff85'],
        bgColor: '#ffffff',
        baseGreenCeiling: 255,
    },
    {
        id: 'soft-mint-paper',
        code: 'G9',
        label: 'Mint Paper',
        sublabel: 'Tinted Mint Bg',
        colors: ['#63ff91', '#8cff75', '#b8ff7a', '#5cffc4', '#7dffb3', '#a3ff8f'],
        bgColor: '#e8fff0',
        baseGreenCeiling: 255,
    },
    {
        id: 'ice-aqua-paper',
        code: 'G10',
        label: 'Aqua Paper',
        sublabel: 'Tinted Aqua Bg',
        colors: ['#5cffcc', '#6bffe6', '#85ffff', '#73ffb5', '#8cffd8', '#a3ffef'],
        bgColor: '#e8fffb',
        baseGreenCeiling: 255,
    },
];
export const GREEN_100_TINT_STEPS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.68, 0.76, 0.84];
function tintHexTowardWhiteWithGreen(hex, amount, targetG) {
    const rgb = hexToRgb(hex);
    const t = Math.max(0, Math.min(0.95, amount));
    return rgbToHex({
        r: rgb.r + (255 - rgb.r) * t,
        g: targetG, // Lock EVERY color + bg inside the cell to the exact same uniform Green pass value!
        b: rgb.b + (255 - rgb.b) * t,
    });
}
export function getGreen100Palette(familyIdx, levelIdx) {
    const fam = GREEN_100_FAMILIES[Math.max(0, Math.min(GREEN_100_FAMILIES.length - 1, familyIdx))];
    const tint = GREEN_100_TINT_STEPS[Math.max(0, Math.min(GREEN_100_TINT_STEPS.length - 1, levelIdx))];
    const greenCeiling = Math.round(fam.baseGreenCeiling + (255 - fam.baseGreenCeiling) * tint);
    return {
        id: `green100-${fam.code.toLowerCase()}-l${levelIdx + 1}`,
        name: `${fam.code}·L${levelIdx + 1} (${fam.label} +${Math.round(tint * 100)}%)`,
        colors: fam.colors.map((c) => tintHexTowardWhiteWithGreen(c, tint, greenCeiling)),
        bgColor: fam.bgColor === '#ffffff' && greenCeiling === 255
            ? '#ffffff'
            : tintHexTowardWhiteWithGreen(fam.bgColor, fam.baseGreenCeiling < 255 ? tint : tint * 0.7, greenCeiling),
        greenCeiling,
    };
}
/**
 * 10 darker-green / forest / emerald / jade / teal hue families crossed with 10 progressive
 * DARKNESS LIFT steps from left (D1 = 0% darker) to right (D10 = +66% darker) = 100 dark-green combinations!
 * Built specifically because Magenta secrets are naturally dark to the naked eye (the inverse of Blue/Yellow),
 * so darker green camouflage matches Magenta's perceived darkness while keeping a 100% uniform G pass channel.
 */
export const GREEN_DARK_100_FAMILIES = [
    {
        id: 'dark-classic-emerald',
        code: 'DG1',
        label: 'Classic Base',
        sublabel: 'Current → Dark',
        colors: ['#08d838', '#68d81a', '#c8d81a', '#00d89e', '#00d8eb', '#38d868'],
        bgColor: '#d4d8d4',
        baseGreenCeiling: 216,
    },
    {
        id: 'deep-forest-pine',
        code: 'DG2',
        label: 'Forest Pine',
        sublabel: 'Pure Dark Green',
        colors: ['#00c832', '#18c852', '#34c824', '#00c86e', '#28c844', '#0cc81e'],
        bgColor: '#88c892',
        baseGreenCeiling: 200,
    },
    {
        id: 'hunter-moss',
        code: 'DG3',
        label: 'Hunter Moss',
        sublabel: 'Olive & Moss',
        colors: ['#3cc824', '#6ec818', '#96c822', '#20c848', '#52c836', '#84c83c'],
        bgColor: '#98c88c',
        baseGreenCeiling: 200,
    },
    {
        id: 'deep-jade',
        code: 'DG4',
        label: 'Deep Jade',
        sublabel: '& Viridian',
        colors: ['#00c874', '#00c898', '#14c860', '#00c8b4', '#28c884', '#0ac850'],
        bgColor: '#88c8b0',
        baseGreenCeiling: 200,
    },
    {
        id: 'ocean-teal-dark',
        code: 'DG5',
        label: 'Ocean Teal',
        sublabel: 'Deep Blue-Green',
        colors: ['#00c89e', '#00c8c8', '#00c8e6', '#18c8b4', '#2cc8dc', '#00c87c'],
        bgColor: '#84c8cc',
        baseGreenCeiling: 200,
    },
    {
        id: 'emerald-charcoal',
        code: 'DG6',
        label: 'Emerald Slate',
        sublabel: 'Gray-Sage Paper',
        colors: ['#08c842', '#4cc828', '#00c888', '#7ac830', '#1ac864', '#00c8b0'],
        bgColor: '#a4c8a6',
        baseGreenCeiling: 200,
    },
    {
        id: 'steel-cerulean-teal',
        code: 'DG7',
        label: 'Steel Teal',
        sublabel: '& Deep Cerulean',
        colors: ['#00c8b8', '#00c8e8', '#28c8ff', '#5cc8ff', '#18c890', '#44c8e0'],
        bgColor: '#8ec8d8',
        baseGreenCeiling: 200,
    },
    {
        id: 'pine-slate-mauve',
        code: 'DG8',
        label: 'Pine & Slate',
        sublabel: 'Cool Decoy Mix',
        colors: ['#00c868', '#00c8a8', '#68c8d8', '#9ec8e8', '#b8c8d8', '#34c88c'],
        bgColor: '#9ac8b8',
        baseGreenCeiling: 200,
    },
    {
        id: 'solid-green-bed',
        code: 'DG9',
        label: 'Deep Green',
        sublabel: 'Dark Green Bed',
        colors: ['#00c82c', '#24c852', '#00c878', '#4ec824', '#10c844', '#38c86c'],
        bgColor: '#68c878',
        baseGreenCeiling: 200,
    },
    {
        id: 'deep-teal-bed',
        code: 'DG10',
        label: 'Deep Teal',
        sublabel: 'Dark Teal Bed',
        colors: ['#00c880', '#00c8b4', '#00c8dc', '#18c8ff', '#2cc898', '#00c864'],
        bgColor: '#60c8be',
        baseGreenCeiling: 200,
    },
];
export const GREEN_DARK_100_STEPS = [0, 0.08, 0.16, 0.24, 0.32, 0.4, 0.48, 0.54, 0.6, 0.66];
function darkenHexWithGreen(hex, darkness, targetG) {
    const rgb = hexToRgb(hex);
    const keep = Math.max(0.15, Math.min(1, 1 - darkness));
    return rgbToHex({
        r: rgb.r * keep,
        g: targetG, // Lock EVERY color + bg inside the cell to the exact same uniform Green pass value!
        b: rgb.b * keep,
    });
}
export function getGreenDark100Palette(familyIdx, levelIdx) {
    const fam = GREEN_DARK_100_FAMILIES[Math.max(0, Math.min(GREEN_DARK_100_FAMILIES.length - 1, familyIdx))];
    const dark = GREEN_DARK_100_STEPS[Math.max(0, Math.min(GREEN_DARK_100_STEPS.length - 1, levelIdx))];
    const greenCeiling = Math.max(48, Math.round(fam.baseGreenCeiling * (1 - dark)));
    return {
        id: `greendark100-${fam.code.toLowerCase()}-d${levelIdx + 1}`,
        name: `${fam.code}·D${levelIdx + 1} (${fam.label} +${Math.round(dark * 100)}% dark)`,
        colors: fam.colors.map((c) => darkenHexWithGreen(c, dark, greenCeiling)),
        bgColor: darkenHexWithGreen(fam.bgColor, dark, greenCeiling),
        greenCeiling,
    };
}
/**
 * 10 "Classic-DNA" High-Contrast Green Families crossed with 10 fine-grained Green ceiling steps
 * (G = 236 down to G = 146, centered right around Classic Base's G=216 in column C3!).
 * Every family preserves the 3 optical superpowers of Classic Emerald/Lime/Gold:
 *  1) Wide Yellow-Gold -> Lime -> Emerald -> Teal -> Electric Cyan opponent-hue chaos
 *  2) High internal luminance contrast (dark emerald tiles against bright neutral/tinted paper)
 *  3) Clean CMYK green transmittance without crushing into muddy K-black ink
 */
export const GREEN_CLASSIC_100_FAMILIES = [
    {
        id: 'cg-classic-exact',
        code: 'CG1',
        label: 'Classic Base',
        sublabel: 'Exact Anchor',
        colors: ['#08d838', '#68d81a', '#c8d81a', '#00d89e', '#00d8eb', '#18d85c'],
        bgColor: '#d4d8d4',
        baseGreenCeiling: 216,
    },
    {
        id: 'cg-high-contrast',
        code: 'CG2',
        label: 'Max Contrast',
        sublabel: 'Deep+Gold+Cyan',
        colors: ['#00d822', '#5ad810', '#e4d812', '#00d894', '#00d8ff', '#00d850'],
        bgColor: '#dcd8dc',
        baseGreenCeiling: 216,
    },
    {
        id: 'cg-warm-gold',
        code: 'CG3',
        label: 'Warm Gold',
        sublabel: 'Low-Cyan Lime',
        colors: ['#08d82c', '#88d814', '#d8d810', '#f4d824', '#00d8c8', '#42d81e'],
        bgColor: '#dad8cc',
        baseGreenCeiling: 216,
    },
    {
        id: 'cg-cyan-heavy',
        code: 'CG4',
        label: 'Cyan & Gold',
        sublabel: 'Cool Classic',
        colors: ['#04d840', '#00d898', '#00d8dc', '#00d8ff', '#ccd818', '#30d870'],
        bgColor: '#cdd8dc',
        baseGreenCeiling: 216,
    },
    {
        id: 'cg-warm-taupe-bg',
        code: 'CG5',
        label: 'Warm Paper',
        sublabel: 'Cream-Taupe Bg',
        colors: ['#08d838', '#68d81a', '#d8d818', '#00d89e', '#00d8eb', '#28d858'],
        bgColor: '#e8d8d0',
        baseGreenCeiling: 216,
    },
    {
        id: 'cg-cool-peri-bg',
        code: 'CG6',
        label: 'Cool Paper',
        sublabel: 'Silver-Peri Bg',
        colors: ['#08d838', '#68d81a', '#c8d81a', '#00d89e', '#00d8f5', '#22d85a'],
        bgColor: '#d4d8ec',
        baseGreenCeiling: 216,
    },
    {
        id: 'cg-mauve-decoy',
        code: 'CG7',
        label: 'Mauve Decoy',
        sublabel: '+1 Lilac Tile',
        colors: ['#08d838', '#68d81a', '#d4d818', '#00d8a8', '#00d8f0', '#e8d8e8'],
        bgColor: '#d6d8d8',
        baseGreenCeiling: 216,
    },
    {
        id: 'cg-sky-confetti',
        code: 'CG8',
        label: 'Sky Confetti',
        sublabel: 'Full RGB Chaos',
        colors: ['#04d830', '#70d818', '#eed820', '#00d898', '#00d8f0', '#5cd8ff'],
        bgColor: '#d4d8dc',
        baseGreenCeiling: 216,
    },
    {
        id: 'cg-darker-silver-bg',
        code: 'CG9',
        label: 'Muted Silver',
        sublabel: 'Darker Neutral',
        colors: ['#04d828', '#64d814', '#e0d814', '#00d894', '#00d8f0', '#1cd850'],
        bgColor: '#b8d8bc',
        baseGreenCeiling: 216,
    },
    {
        id: 'cg-pure-jewel',
        code: 'CG10',
        label: 'Pure Jewel',
        sublabel: 'Max CMYK Punch',
        colors: ['#00d828', '#5cd800', '#dcd800', '#00d8a0', '#00d8ff', '#9ad808'],
        bgColor: '#d4d8d4',
        baseGreenCeiling: 216,
    },
];
// Fine-grained Green pass-channel sweep centered right around Classic Base's G=216 (C3)!
export const GREEN_CLASSIC_100_G_STEPS = [236, 226, 216, 206, 196, 186, 176, 166, 156, 146];
function scaleHexToGreenCeiling(hex, baseG, targetG) {
    const rgb = hexToRgb(hex);
    const ratio = targetG / Math.max(1, baseG);
    return rgbToHex({
        r: Math.min(255, rgb.r * ratio),
        g: targetG,
        b: Math.min(255, rgb.b * ratio),
    });
}
export function getGreenClassic100Palette(familyIdx, levelIdx) {
    const fam = GREEN_CLASSIC_100_FAMILIES[Math.max(0, Math.min(GREEN_CLASSIC_100_FAMILIES.length - 1, familyIdx))];
    const targetG = GREEN_CLASSIC_100_G_STEPS[Math.max(0, Math.min(GREEN_CLASSIC_100_G_STEPS.length - 1, levelIdx))];
    return {
        id: `greenclassic100-${fam.code.toLowerCase()}-c${levelIdx + 1}`,
        name: `${fam.code}·C${levelIdx + 1} (${fam.label}, G=${targetG})`,
        colors: fam.colors.map((c) => scaleHexToGreenCeiling(c, fam.baseGreenCeiling, targetG)),
        bgColor: scaleHexToGreenCeiling(fam.bgColor, fam.baseGreenCeiling, targetG),
        greenCeiling: targetG,
    };
}
/**
 * 10 distinct Classic-DNA G=216 foreground color palettes (V1–V10) × 10 distinct G=216 paper/outline
 * background color treatments (B1–B10) = 100 genuinely different Green color combinations (NO light→dark ramp!).
 * All 100 cells stay locked at the winning G=216 ceiling and test 8% (top) & 14% (bottom) stealth depths!
 */
export const GREEN_VARIANTS_100_FG = [
    {
        id: 'gv-classic-rainbow',
        code: 'V1',
        label: 'Classic Base',
        sublabel: 'Emr/Lime/Gold',
        colors: ['#08d838', '#68d81a', '#c8d81a', '#00d89e', '#00d8eb', '#18d85c'],
    },
    {
        id: 'gv-gold-emerald',
        code: 'V2',
        label: 'Gold & Deep',
        sublabel: 'Warm High-Con',
        colors: ['#00d822', '#52d810', '#dcd80e', '#f6d828', '#00d878', '#8ed814'],
    },
    {
        id: 'gv-cyan-lime',
        code: 'V3',
        label: 'Cyan & Lime',
        sublabel: 'Electric Pop',
        colors: ['#00d82c', '#74d812', '#00d8ff', '#00d8c4', '#c4d818', '#24d8ff'],
    },
    {
        id: 'gv-peach-teal',
        code: 'V4',
        label: 'Peach & Teal',
        sublabel: '+Apricot Decoy',
        colors: ['#00d844', '#00d8b0', '#ffd888', '#ffd8b0', '#00d8f2', '#68d820'],
    },
    {
        id: 'gv-sky-chartreuse',
        code: 'V5',
        label: 'Sky & Lime',
        sublabel: 'Peri+Chartreuse',
        colors: ['#04d834', '#96d812', '#e8d81c', '#5cd8ff', '#8ad8ff', '#00d8a8'],
    },
    {
        id: 'gv-blush-emerald',
        code: 'V6',
        label: 'Blush & Emr',
        sublabel: '+Rose Decoy',
        colors: ['#00d836', '#6cd818', '#d8d818', '#00d8dc', '#ffd8e4', '#f0d8f2'],
    },
    {
        id: 'gv-lavender-jade',
        code: 'V7',
        label: 'Lilac & Jade',
        sublabel: '+Orchid Decoy',
        colors: ['#00d848', '#00d8b8', '#00d8f5', '#d4d8ff', '#e8d8ff', '#80d820'],
    },
    {
        id: 'gv-cream-forest',
        code: 'V8',
        label: 'Cream & Pine',
        sublabel: 'Butter+Cyan',
        colors: ['#00d818', '#08d850', '#ffd866', '#f8d8a8', '#00d8d8', '#3ad896'],
    },
    {
        id: 'gv-cmyk-pure',
        code: 'V9',
        label: 'CMYK Pure',
        sublabel: '100% C+Y Mix',
        colors: ['#00d820', '#4cd800', '#d8d800', '#ffd800', '#00d8a8', '#00d8ff'],
    },
    {
        id: 'gv-full-confetti',
        code: 'V10',
        label: 'Full Chaos',
        sublabel: '6-Corner RGB',
        colors: ['#00d826', '#f4d814', '#00d8ff', '#7cd8ff', '#ffd89c', '#f2d8ff'],
    },
];
export const GREEN_VARIANTS_100_BG = [
    { id: 'bg-silver', code: 'B1', label: 'Silver ★', bgColor: '#d4d8d4' },
    { id: 'bg-ivory', code: 'B2', label: 'Warm Ivory', bgColor: '#f4d8c4' },
    { id: 'bg-blush', code: 'B3', label: 'Blush Rose', bgColor: '#f2d8e4' },
    { id: 'bg-lilac', code: 'B4', label: 'Lilac Mist', bgColor: '#e4d8f4' },
    { id: 'bg-icesky', code: 'B5', label: 'Ice Sky', bgColor: '#c8d8f0' },
    { id: 'bg-aqua', code: 'B6', label: 'Pale Aqua', bgColor: '#c0d8e4' },
    { id: 'bg-butter', code: 'B7', label: 'Butter Gold', bgColor: '#f2d898' },
    { id: 'bg-coral', code: 'B8', label: 'Coral Blush', bgColor: '#ffd8d8' },
    { id: 'bg-peri', code: 'B9', label: 'Periwinkle', bgColor: '#d8d8ff' },
    { id: 'bg-orchid', code: 'B10', label: 'Pale Orchid', bgColor: '#f5d8ff' },
];
export function getGreenVariants100Palette(fgIdx, bgIdx) {
    const fg = GREEN_VARIANTS_100_FG[Math.max(0, Math.min(GREEN_VARIANTS_100_FG.length - 1, fgIdx))];
    const bg = GREEN_VARIANTS_100_BG[Math.max(0, Math.min(GREEN_VARIANTS_100_BG.length - 1, bgIdx))];
    return {
        id: `greenvar100-${fg.code.toLowerCase()}-${bg.code.toLowerCase()}`,
        name: `${fg.code}·${bg.code} (${fg.label} on ${bg.label.replace(' ★', '')})`,
        colors: [...fg.colors],
        bgColor: bg.bgColor,
    };
}
const LUM_WEIGHTS = [0.299, 0.587, 0.114];
export function getDepthStepsForPair(pairId, greenPreset = '5-20', customDepthSteps) {
    if (customDepthSteps && customDepthSteps.length === 6)
        return customDepthSteps;
    if (pairId === 'green-magenta') {
        return greenPreset === '10-15' ? GREEN_FINE_DEPTH_STEPS : GREEN_DEPTH_STEPS;
    }
    return CALIBRATION_STEPS;
}
export function createDefaultCalibrationOptions(texture, palettes) {
    return {
        layoutMode: '225-sweep',
        word: 'Test',
        ppi: 300,
        widthIn: 8.5,
        heightIn: 11,
        marginIn: 0.18,
        cmykPrintBoost: false,
        edgeDisruption: 0.16,
        greenDepthPreset: '5-20',
        texture: {
            seed: 4219,
            density: 0.68,
            scale: 0.85,
            chaos: 0.25,
            matrixCharset: 'suits-plus',
            matrixCustomChars: '♥♣♠♦﹩𓃟꩜∞֍✺aG',
            targetMedium: 'screen',
            blackStyle: 'dark-matrix',
            baseHeight: 920,
            ...texture,
        },
        palettes: {
            red: CHROMATIC_PAIRS['red-cyan'].palettes[0].id,
            green: CHROMATIC_PAIRS['green-magenta'].palettes[0].id,
            blue: 'mint-sky-aqua',
            ...palettes,
        },
    };
}
function getPaletteIdForPair(pairId, palettes) {
    if (pairId === 'red-cyan')
        return palettes.red;
    if (pairId === 'green-magenta')
        return palettes.green;
    return palettes.blue;
}
/**
 * Renders a crisp alpha mask (0..1 per pixel) of the test word centered inside one swatch cell.
 */
function buildWordMaskForSwatch(word, swatchW, swatchH) {
    const c = document.createElement('canvas');
    c.width = swatchW;
    c.height = swatchH;
    const ctx = c.getContext('2d');
    const cleanWord = word.trim() || 'Test';
    // Size font generously so the word fills ~84% of width and ~68% of height with clean camo margins
    let fontSize = Math.max(12, Math.round(swatchH * 0.68));
    ctx.font = `800 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
    const measured = ctx.measureText(cleanWord).width;
    const maxTextW = swatchW * 0.85;
    if (measured > maxTextW && measured > 0) {
        fontSize = Math.max(10, Math.floor(fontSize * (maxTextW / measured)));
        ctx.font = `800 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
    }
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cleanWord, swatchW / 2, swatchH / 2 + fontSize * 0.03);
    const imgData = ctx.getImageData(0, 0, swatchW, swatchH).data;
    const mask = new Float32Array(swatchW * swatchH);
    for (let i = 0; i < mask.length; i++) {
        mask[i] = imgData[i * 4 + 3] / 255;
    }
    return mask;
}
/**
 * Builds one controlled base camouflage swatch buffer (`swatchW × swatchH`) rendered at realistic
 * card-print matrix density so every test cell evaluates both ink strokes & open gaps fairly.
 */
function buildBaseSwatchPixels(pair, paletteId, tex, targetMedium, swatchW, swatchH, effPpi = 300) {
    const palette = getActivePalette(pair, paletteId, targetMedium);
    const bgColor = enforcePassChannelFloor(palette.bgColor, pair);
    const colors = palette.colors.map((hex) => enforcePassChannelFloor(hex, pair));
    // Render a larger virtual card region (~2.55 in wide at print PPI) and crop its center
    // so mosaic tiles & matrix glyphs match real physical printed card grain!
    const virtualW = Math.max(Math.round(swatchW * 2.5), Math.round(2.55 * effPpi));
    const virtualH = Math.max(Math.round(swatchH * 3.2), Math.round(2.55 * effPpi));
    const fullLayer = renderUniformBinaryLayer(virtualW, virtualH, tex, colors, bgColor, bgColor);
    const cropX = Math.floor((virtualW - swatchW) / 2);
    const cropY = Math.floor((virtualH - swatchH) / 2);
    const ctx = fullLayer.getContext('2d');
    return ctx.getImageData(cropX, cropY, swatchW, swatchH).data;
}
/**
 * Applies ChromaVeil's exact chromatic embedding math for one (Depth, Iso-Lum, Hue Stealth) tuple
 * onto a copy of the base camouflage swatch pixels.
 */
function renderComboSwatch(basePixels, wordMask, swatchW, swatchH, pair, depthPct, isoPct, huePct, cmykPrintBoost, edgeDisruption, seed) {
    const out = new Uint8ClampedArray(basePixels);
    const strength = depthPct / 100;
    const isoComp = isoPct / 100;
    const hueStealth = huePct / 100;
    const passIdx = pair.passIndex;
    const [b0, b1] = pair.blockIndices;
    const wPass = LUM_WEIGHTS[passIdx];
    const wB0 = LUM_WEIGHTS[b0];
    const wB1 = LUM_WEIGHTS[b1];
    const [isoW0, isoW1] = pair.isoBoostWeights;
    const effectiveStrength = cmykPrintBoost
        ? Math.min(0.95, strength * 1.15 + 0.05)
        : strength;
    for (let y = 0; y < swatchH; y++) {
        const row = y * swatchW;
        for (let x = 0; x < swatchW; x++) {
            const i = row + x;
            let s = wordMask[i];
            if (s <= 0.004)
                continue;
            if (edgeDisruption > 0.01) {
                const grain = hash2D(x >> 1, y >> 1, seed);
                const mod = 1 - edgeDisruption * 0.42 + grain * edgeDisruption * 0.56;
                s = Math.max(0, Math.min(1, s * mod));
            }
            const idx = i * 4;
            const rgb = [out[idx], out[idx + 1], out[idx + 2]];
            const cPass = rgb[passIdx];
            const cB0 = rgb[b0];
            const cB1 = rgb[b1];
            let dropFactor = s * effectiveStrength;
            if (pair.id === 'green-magenta' && hueStealth > 0.05) {
                const inkCoverage = 1 - Math.min(cB0, cB1) / 255;
                const strokeBias = 0.52 + 0.72 * inkCoverage;
                dropFactor *= 1 - hueStealth + hueStealth * strokeBias;
            }
            const deltaPass = cPass * dropFactor;
            const newPass = Math.max(0, cPass - deltaPass);
            let newB0 = cB0;
            let newB1 = cB1;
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
            if (hueStealth > 0.01) {
                if (pair.id === 'green-magenta') {
                    const targetRed = newPass * 0.96;
                    if (newB1 > targetRed) {
                        newB1 -= (newB1 - targetRed) * 0.85 * hueStealth * s;
                    }
                    newB0 = Math.min(255, newB0 + (255 - newB0) * 0.45 * hueStealth * s);
                }
                else if (pair.id === 'blue-yellow') {
                    const targetWarm = newPass + (255 - newPass) * 0.72;
                    if (newB0 > targetWarm && newB1 > targetWarm) {
                        newB0 -= (newB0 - targetWarm) * 0.45 * hueStealth * s;
                    }
                }
                else if (pair.id === 'red-cyan') {
                    const targetCool = newPass + (255 - newPass) * 0.65;
                    if (newB0 > targetCool) {
                        newB0 -= (newB0 - targetCool) * 0.35 * hueStealth * s;
                    }
                }
            }
            rgb[passIdx] = newPass;
            rgb[b0] = newB0;
            rgb[b1] = newB1;
            out[idx] = Math.round(rgb[0]);
            out[idx + 1] = Math.round(rgb[1]);
            out[idx + 2] = Math.round(rgb[2]);
        }
    }
    return new ImageData(out, swatchW, swatchH);
}
/**
 * Renders one full-page 225-combination full-depth sweep calibration sheet
 * (3 Iso-Lum [0, 50, 100%] × 3 Hue Stealth [0, 50, 100%] × 25 Secret Depth [4..100% by +4%])
 * laid out as 3 framed Iso-Lum column bands (9 cols total) × 25 Depth rows on US Letter!
 * This wide horizontal cell aspect (~264×99 px @ 300 PPI) maximizes test-word legibility
 * and lets you scan straight down any column to pinpoint the exact Depth sweet spot.
 */
function renderCalibration225PageCanvas(pairId, options, renderScale = 1) {
    const pair = CHROMATIC_PAIRS[pairId];
    const paletteId = getPaletteIdForPair(pairId, options.palettes);
    const targetMedium = options.cmykPrintBoost ? 'print' : 'screen';
    const paletteObj = pair.palettes.find((p) => p.id === paletteId) ?? pair.palettes[0];
    const effPpi = Math.max(72, Math.round(options.ppi * renderScale));
    const pageW = Math.round(options.widthIn * effPpi);
    const pageH = Math.round(options.heightIn * effPpi);
    const s = effPpi / 300;
    const canvas = document.createElement('canvas');
    canvas.width = pageW;
    canvas.height = pageH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageW, pageH);
    const margin = Math.max(12, Math.round(options.marginIn * effPpi));
    const contentX = margin;
    const contentW = pageW - margin * 2;
    // Compact single-line page header
    const headerH = Math.max(22, Math.round(44 * s));
    const headerY = margin;
    const dotR = Math.max(4, Math.round(10 * s));
    ctx.fillStyle = pair.lensAColor;
    ctx.beginPath();
    ctx.arc(contentX + dotR, headerY + headerH * 0.45, dotR, 0, Math.PI * 2);
    ctx.fill();
    const titleFontPx = Math.max(10, Math.round(24 * s));
    ctx.fillStyle = '#111318';
    ctx.font = `800 ${titleFontPx}px "Space Grotesk", "Inter", system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${pair.name.toUpperCase()} — 225 CALIBRATION SWEEP`, contentX + dotR * 2 + Math.round(10 * s), headerY + headerH * 0.46);
    const metaFontPx = Math.max(8, Math.round(15.5 * s));
    ctx.fillStyle = '#374151';
    ctx.font = `600 ${metaFontPx}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textAlign = 'right';
    const boostTag = options.cmykPrintBoost ? 'PrintBoost:ON' : 'PrintBoost:OFF';
    const legendText = `D, I, H (%)  |  Depth: 4–100 (+4)  |  Iso/Hue: 0,50,100  |  "${options.word.trim() || 'Test'}"  |  ${paletteObj.name.split('(')[0].trim()}  |  ${boostTag}`;
    ctx.fillText(legendText, contentX + contentW, headerY + headerH * 0.46);
    ctx.fillStyle = '#d1d5db';
    ctx.fillRect(contentX, headerY + headerH - Math.max(1, Math.round(2 * s)), contentW, Math.max(1, Math.round(2 * s)));
    // 3 Iso-Lum column bands × 3 Hue Stealth sub-columns (9 cols) × 25 Depth rows = 225 tests!
    const gridTop = headerY + headerH + Math.max(4, Math.round(8 * s));
    const gridH = pageH - margin - gridTop;
    const groupCount = CALIBRATION_225_ISO_STEPS.length; // 3
    const subCols = CALIBRATION_225_HUE_STEPS.length; // 3
    const rowCount = CALIBRATION_225_DEPTH_STEPS.length; // 25
    const groupGap = Math.max(5, Math.round(14 * s));
    const groupPad = Math.max(2, Math.round(3 * s));
    const cellGapX = Math.max(1, Math.round(3 * s));
    const cellGapY = Math.max(1, Math.round(2 * s));
    const bandGapY = Math.max(2, Math.round(5 * s)); // Subtle extra breath every 5 depths (20, 40, 60, 80)
    const groupW = Math.floor((contentW - groupGap * (groupCount - 1)) / groupCount);
    const totalGroupsW = groupW * groupCount + groupGap * (groupCount - 1);
    const gridStartX = contentX + Math.floor((contentW - totalGroupsW) / 2);
    const groupHeadH = Math.max(11, Math.round(23 * s));
    const subHeadH = Math.max(10, Math.round(19 * s));
    const innerW = groupW - groupPad * 2;
    const cellW = Math.floor((innerW - cellGapX * (subCols - 1)) / subCols);
    const numBandBreaks = Math.floor((rowCount - 1) / 5); // 4 breaks (after 20, 40, 60, 80)
    const totalVertGaps = (rowCount - 1) * cellGapY + numBandBreaks * bandGapY;
    const rowsAvailH = gridH - groupHeadH - subHeadH - groupPad * 2;
    const cellH = Math.floor((rowsAvailH - totalVertGaps) / rowCount);
    const labelH = Math.max(10, Math.round(21 * s));
    const swatchW = Math.max(16, cellW);
    const swatchH = Math.max(14, cellH - labelH);
    // Precompute the controlled base camouflage tile & word mask ONCE for all 225 cells!
    const basePixels = buildBaseSwatchPixels(pair, paletteId, options.texture, targetMedium, swatchW, swatchH, effPpi);
    const wordMask = buildWordMaskForSwatch(options.word, swatchW, swatchH);
    const swatchCanvas = document.createElement('canvas');
    swatchCanvas.width = swatchW;
    swatchCanvas.height = swatchH;
    const sctx = swatchCanvas.getContext('2d');
    const groupHeadFontPx = Math.max(8, Math.round(15 * s));
    const subHeadFontPx = Math.max(7, Math.round(13 * s));
    const cellLabelFontPx = Math.max(7, Math.round(15.5 * s));
    const totalRowsH = rowCount * cellH + totalVertGaps;
    const rowsOriginY = gridTop + groupHeadH + subHeadH + groupPad + Math.floor((rowsAvailH - totalRowsH) / 2);
    CALIBRATION_225_ISO_STEPS.forEach((isoPct, gIdx) => {
        const gx = gridStartX + gIdx * (groupW + groupGap);
        const gy = gridTop;
        // Outer frame around each Iso-Lum group
        ctx.strokeStyle = '#9ca3af';
        ctx.lineWidth = Math.max(1, Math.round(1.5 * s));
        ctx.strokeRect(gx + 0.5, gy + 0.5, groupW - 1, gridH - 1);
        // Tier 1 Header: Iso-Lum Comp %
        ctx.fillStyle = '#f3f4f6';
        ctx.fillRect(gx + 1, gy + 1, groupW - 2, groupHeadH - 1);
        ctx.fillStyle = pair.lensAColor;
        ctx.fillRect(gx + 1, gy + 1, Math.max(3, Math.round(6 * s)), groupHeadH - 1);
        ctx.fillStyle = '#111827';
        ctx.font = `800 ${groupHeadFontPx}px "Space Grotesk", "Inter", system-ui, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`ISO-LUM COMP ${isoPct}%`, gx + Math.max(7, Math.round(14 * s)), gy + groupHeadH * 0.54);
        ctx.fillStyle = '#4b5563';
        ctx.font = `600 ${Math.max(7, Math.round(12 * s))}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.textAlign = 'right';
        ctx.fillText('Depth 4→100% (+4)', gx + groupW - Math.max(4, Math.round(8 * s)), gy + groupHeadH * 0.54);
        // Tier 2 Header: Hue Stealth 0% | 50% | 100%
        const subY = gy + groupHeadH;
        ctx.fillStyle = '#f9fafb';
        ctx.fillRect(gx + 1, subY, groupW - 2, subHeadH);
        ctx.fillStyle = '#d1d5db';
        ctx.fillRect(gx + 1, subY, groupW - 2, Math.max(1, Math.round(1 * s)));
        ctx.fillRect(gx + 1, subY + subHeadH - Math.max(1, Math.round(1 * s)), groupW - 2, Math.max(1, Math.round(1 * s)));
        const cellsOriginX = gx + groupPad + Math.floor((innerW - (cellW * subCols + cellGapX * (subCols - 1))) / 2);
        CALIBRATION_225_HUE_STEPS.forEach((huePct, cIdx) => {
            const cx = cellsOriginX + cIdx * (cellW + cellGapX);
            ctx.fillStyle = '#374151';
            ctx.font = `700 ${subHeadFontPx}px "JetBrains Mono", ui-monospace, monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`Hue Stealth ${huePct}%`, cx + cellW / 2, subY + subHeadH * 0.54);
        });
        // 25 Depth Rows × 3 Hue Columns
        CALIBRATION_225_DEPTH_STEPS.forEach((depthPct, rIdx) => {
            const bandOffset = Math.floor(rIdx / 5) * bandGapY;
            const cy = rowsOriginY + rIdx * (cellH + cellGapY) + bandOffset;
            // Subtle hairline divider between 5-row depth bands (after 20, 40, 60, 80)
            if (rIdx > 0 && rIdx % 5 === 0) {
                const divY = cy - Math.round((cellGapY + bandGapY) / 2);
                ctx.fillStyle = '#d1d5db';
                ctx.fillRect(gx + groupPad, divY, innerW, Math.max(1, Math.round(1 * s)));
            }
            CALIBRATION_225_HUE_STEPS.forEach((huePct, cIdx) => {
                const cx = cellsOriginX + cIdx * (cellW + cellGapX);
                const imgData = renderComboSwatch(basePixels, wordMask, swatchW, swatchH, pair, depthPct, isoPct, huePct, options.cmykPrintBoost, options.edgeDisruption, options.texture.seed);
                sctx.putImageData(imgData, 0, 0);
                ctx.drawImage(swatchCanvas, cx, cy);
                // Crisp white footer band with exact (D, I, H) combination comment
                const ly = cy + swatchH;
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(cx, ly, cellW, labelH);
                ctx.fillStyle = '#d1d5db';
                ctx.fillRect(cx, ly, cellW, Math.max(1, Math.round(1 * s)));
                ctx.fillStyle = '#111827';
                ctx.font = `700 ${cellLabelFontPx}px "JetBrains Mono", ui-monospace, monospace`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(`${depthPct}, ${isoPct}, ${huePct}`, cx + cellW / 2, ly + labelH * 0.56);
            });
        });
    });
    return canvas;
}
/**
 * Renders a 10×10 = 100-combination Light-Blue Print Palette Calibration Sheet (US Letter @ 300 PPI).
 * Every cell uses a unique light/pastel Blue-Yellow camouflage color combination (all B=255, starting
 * at Soft Periwinkle & Lilac lightness and stepping progressively lighter across 10 tint levels)
 * with TWO embedded test words inside each swatch:
 *  - Top word: 55% Secret Depth (stealth test)
 *  - Bottom word: 80% Secret Depth (strong physical print decode test)
 */
export function renderBluePalette100PageCanvas(options, renderScale = 1) {
    const pair = CHROMATIC_PAIRS['blue-yellow'];
    const effPpi = Math.max(72, Math.round(options.ppi * renderScale));
    const pageW = Math.round(options.widthIn * effPpi);
    const pageH = Math.round(options.heightIn * effPpi);
    const s = effPpi / 300;
    const canvas = document.createElement('canvas');
    canvas.width = pageW;
    canvas.height = pageH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageW, pageH);
    const margin = Math.max(12, Math.round(options.marginIn * effPpi));
    const contentX = margin;
    const contentW = pageW - margin * 2;
    // Compact header bar (Title + concise legend)
    const headerH = Math.max(26, Math.round(54 * s));
    const headerY = margin;
    const dotR = Math.max(4, Math.round(10 * s));
    ctx.fillStyle = pair.lensAColor;
    ctx.beginPath();
    ctx.arc(contentX + dotR, headerY + headerH * 0.34, dotR, 0, Math.PI * 2);
    ctx.fill();
    const titleFontPx = Math.max(10, Math.round(23 * s));
    ctx.fillStyle = '#111318';
    ctx.font = `800 ${titleFontPx}px "Space Grotesk", "Inter", system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('BLUE / YELLOW — 100 LIGHT COLOR COMBINATIONS (SOFT PERIWINKLE & LIGHTER)', contentX + dotR * 2 + Math.round(10 * s), headerY + headerH * 0.34);
    const subFontPx = Math.max(8, Math.round(14.5 * s));
    ctx.fillStyle = '#374151';
    ctx.font = `600 ${subFontPx}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textAlign = 'left';
    const wordLabel = options.word.trim() || 'Test';
    const boostTag = options.cmykPrintBoost ? 'PrintBoost:ON' : 'PrintBoost:OFF';
    ctx.fillText(`10 Hue Families (F1 = Soft Periwinkle baseline) × 10 Lightness Lifts (L1 0% → L10 +84% white)  |  Top "${wordLabel}": 55% Depth • Bottom "${wordLabel}": 80% Depth (Iso 50%, Hue 0%)  |  ${boostTag}`, contentX, headerY + headerH * 0.78);
    ctx.fillStyle = '#d1d5db';
    ctx.fillRect(contentX, headerY + headerH - Math.max(1, Math.round(2 * s)), contentW, Math.max(1, Math.round(2 * s)));
    // 10 rows (F1..F10) × 10 columns (L1..L10) + slim left family label column
    const colHeadY = headerY + headerH + Math.max(3, Math.round(6 * s));
    const colHeadH = Math.max(12, Math.round(24 * s));
    const rowLabelW = Math.max(38, Math.round(112 * s));
    const gridLeft = contentX + rowLabelW + Math.max(3, Math.round(6 * s));
    const gridAvailW = contentX + contentW - gridLeft;
    const gridTop = colHeadY + colHeadH + Math.max(2, Math.round(4 * s));
    const gridAvailH = pageH - margin - gridTop;
    const cols = BLUE_100_TINT_STEPS.length; // 10
    const rows = BLUE_100_FAMILIES.length; // 10
    const gapX = Math.max(2, Math.round(5 * s));
    const gapY = Math.max(2, Math.round(5 * s));
    const cellW = Math.floor((gridAvailW - gapX * (cols - 1)) / cols);
    const cellH = Math.floor((gridAvailH - gapY * (rows - 1)) / rows);
    const labelH = Math.max(14, Math.round(36 * s));
    const swatchW = Math.max(20, cellW);
    const swatchH = Math.max(24, cellH - labelH);
    // Center integer rounding remainder cleanly
    const totalGridW = cellW * cols + gapX * (cols - 1);
    const totalGridH = cellH * rows + gapY * (rows - 1);
    const originX = gridLeft + Math.floor((gridAvailW - totalGridW) / 2);
    const originY = gridTop + Math.floor((gridAvailH - totalGridH) / 2);
    // Column Lightness Headers (L1..L10)
    ctx.fillStyle = '#f3f4f6';
    ctx.fillRect(originX, colHeadY, totalGridW, colHeadH);
    ctx.strokeStyle = '#d1d5db';
    ctx.lineWidth = Math.max(1, Math.round(1 * s));
    ctx.strokeRect(originX + 0.5, colHeadY + 0.5, totalGridW - 1, colHeadH - 1);
    const colHeadFont = Math.max(7, Math.round(13.5 * s));
    ctx.font = `700 ${colHeadFont}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    BLUE_100_TINT_STEPS.forEach((tint, cIdx) => {
        const cx = originX + cIdx * (cellW + gapX);
        ctx.fillStyle = cIdx === 0 ? '#1d4ed8' : '#1f2937';
        const pct = Math.round(tint * 100);
        ctx.fillText(cIdx === 0 ? 'L1 (Base)' : `L${cIdx + 1} (+${pct}%)`, cx + cellW / 2, colHeadY + colHeadH * 0.54);
    });
    // Precompute dual-depth word masks ONCE (Top "Test" = 55% Depth, Bottom "Test" = 80% Depth)
    const buildDualWordMasks = () => {
        const cleanWord = wordLabel;
        const halfH = Math.floor(swatchH / 2);
        const makeHalfMask = (centerY) => {
            const c = document.createElement('canvas');
            c.width = swatchW;
            c.height = swatchH;
            const mctx = c.getContext('2d');
            let fontSize = Math.max(11, Math.round(halfH * 0.64));
            mctx.font = `800 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
            const measured = mctx.measureText(cleanWord).width;
            const maxW = swatchW * 0.84;
            if (measured > maxW && measured > 0) {
                fontSize = Math.max(9, Math.floor(fontSize * (maxW / measured)));
                mctx.font = `800 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
            }
            mctx.fillStyle = '#000000';
            mctx.textAlign = 'center';
            mctx.textBaseline = 'middle';
            mctx.fillText(cleanWord, swatchW / 2, centerY + fontSize * 0.03);
            const data = mctx.getImageData(0, 0, swatchW, swatchH).data;
            const out = new Float32Array(swatchW * swatchH);
            for (let i = 0; i < out.length; i++)
                out[i] = data[i * 4 + 3] / 255;
            return out;
        };
        return {
            topMask: makeHalfMask(swatchH * 0.27),
            botMask: makeHalfMask(swatchH * 0.74),
        };
    };
    const { topMask, botMask } = buildDualWordMasks();
    const virtualW = Math.max(Math.round(swatchW * 2.6), Math.round(2.5 * effPpi));
    const virtualH = Math.max(Math.round(swatchH * 1.55), Math.round(1.35 * effPpi));
    const cropX = Math.floor((virtualW - swatchW) / 2);
    const cropY = Math.floor((virtualH - swatchH) / 2);
    const swatchCanvas = document.createElement('canvas');
    swatchCanvas.width = swatchW;
    swatchCanvas.height = swatchH;
    const sctx = swatchCanvas.getContext('2d');
    const rowTitleFont = Math.max(7, Math.round(14.5 * s));
    const rowSubFont = Math.max(6, Math.round(11.5 * s));
    const cellIdFont = Math.max(7, Math.round(14.5 * s));
    const cellHexFont = Math.max(6, Math.round(10.5 * s));
    BLUE_100_FAMILIES.forEach((fam, rIdx) => {
        const cy = originY + rIdx * (cellH + gapY);
        // Left row family label card
        ctx.fillStyle = rIdx === 0 ? '#eff6ff' : '#f9fafb';
        ctx.fillRect(contentX, cy, rowLabelW, cellH);
        ctx.strokeStyle = rIdx === 0 ? '#60a5fa' : '#d1d5db';
        ctx.lineWidth = Math.max(1, Math.round(1.2 * s));
        ctx.strokeRect(contentX + 0.5, cy + 0.5, rowLabelW - 1, cellH - 1);
        // Accent bar on left of family card using family's primary color
        ctx.fillStyle = fam.colors[0];
        ctx.fillRect(contentX + 1, cy + 1, Math.max(3, Math.round(6 * s)), cellH - 2);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const textX = contentX + Math.max(7, Math.round(12 * s));
        ctx.fillStyle = '#1d4ed8';
        ctx.font = `800 ${rowTitleFont}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.fillText(fam.code, textX, cy + cellH * 0.32);
        ctx.fillStyle = '#111827';
        ctx.font = `700 ${Math.max(7, Math.round(13 * s))}px "Space Grotesk", "Inter", system-ui, sans-serif`;
        ctx.fillText(fam.label, textX, cy + cellH * 0.49);
        ctx.fillStyle = '#4b5563';
        ctx.font = `600 ${rowSubFont}px "Inter", system-ui, sans-serif`;
        ctx.fillText(fam.sublabel, textX, cy + cellH * 0.65);
        // Tiny 6-color base swatch strip inside row label
        const dotSize = Math.max(4, Math.round(12 * s));
        const dotGap = Math.max(1, Math.round(2 * s));
        fam.colors.forEach((hex, ci) => {
            ctx.fillStyle = hex;
            ctx.fillRect(textX + ci * (dotSize + dotGap), cy + cellH * 0.77, dotSize, dotSize);
        });
        BLUE_100_TINT_STEPS.forEach((_tint, cIdx) => {
            const cx = originX + cIdx * (cellW + gapX);
            const cellNum = rIdx * cols + cIdx + 1;
            const pal = getBlue100Palette(rIdx, cIdx);
            const bg = enforcePassChannelFloor(pal.bgColor, pair);
            const colsPinned = pal.colors.map((h) => enforcePassChannelFloor(h, pair));
            const fullLayer = renderUniformBinaryLayer(virtualW, virtualH, options.texture, colsPinned, bg, bg);
            const baseData = fullLayer.getContext('2d').getImageData(cropX, cropY, swatchW, swatchH).data;
            // Embed Top word at 55% Depth (stealth) and Bottom word at 80% Depth (strong decode), Iso 50%, Hue 0%
            const pass1 = renderComboSwatch(baseData, topMask, swatchW, swatchH, pair, 55, 50, 0, options.cmykPrintBoost, options.edgeDisruption, options.texture.seed);
            const pass2 = renderComboSwatch(pass1.data, botMask, swatchW, swatchH, pair, 80, 50, 0, options.cmykPrintBoost, options.edgeDisruption, options.texture.seed);
            sctx.putImageData(pass2, 0, 0);
            ctx.drawImage(swatchCanvas, cx, cy);
            // Subtle border around cell
            ctx.strokeStyle = rIdx === 0 && cIdx === 0 ? '#2563eb' : '#d1d5db';
            ctx.lineWidth = Math.max(1, Math.round((rIdx === 0 && cIdx === 0 ? 2 : 1) * s));
            ctx.strokeRect(cx + 0.5, cy + 0.5, cellW - 1, cellH - 1);
            // Crisp 2-line white footer bar: "#01 F1·L1" + top two hexes & palette swatches
            const ly = cy + swatchH;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(cx + 1, ly, cellW - 2, labelH - 1);
            ctx.fillStyle = '#d1d5db';
            ctx.fillRect(cx + 1, ly, cellW - 2, Math.max(1, Math.round(1 * s)));
            ctx.fillStyle = rIdx === 0 && cIdx === 0 ? '#1d4ed8' : '#111827';
            ctx.font = `800 ${cellIdFont}px "JetBrains Mono", ui-monospace, monospace`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            const numStr = `#${String(cellNum).padStart(2, '0')}`;
            ctx.fillText(`${numStr} ${fam.code}·L${cIdx + 1}`, cx + Math.round(5 * s), ly + labelH * 0.34);
            // Mini 6-chip palette bar on top-right of footer
            const chipW = Math.max(3, Math.round(10 * s));
            const chipH = Math.max(4, Math.round(9 * s));
            const chipGap = Math.max(1, Math.round(1.5 * s));
            const stripTotalW = colsPinned.length * chipW + (colsPinned.length - 1) * chipGap;
            const stripX = cx + cellW - Math.round(5 * s) - stripTotalW;
            const stripY = ly + Math.round(labelH * 0.34 - chipH / 2);
            colsPinned.forEach((hex, ci) => {
                ctx.fillStyle = hex;
                ctx.fillRect(stripX + ci * (chipW + chipGap), stripY, chipW, chipH);
            });
            // Second line: compact exact hex codes for primary & secondary + bg if tinted
            ctx.fillStyle = '#4b5563';
            ctx.font = `600 ${cellHexFont}px "JetBrains Mono", ui-monospace, monospace`;
            ctx.textAlign = 'center';
            const hexNote = bg === '#ffffff'
                ? `${colsPinned[0].toUpperCase()} ${colsPinned[1].toUpperCase()} ${colsPinned[2].toUpperCase()}`
                : `${colsPinned[0].toUpperCase()} ${colsPinned[1].toUpperCase()} bg${bg.slice(1, 5).toUpperCase()}`;
            ctx.fillText(hexNote, cx + cellW / 2, ly + labelH * 0.76);
        });
    });
    return canvas;
}
/**
 * Renders a 10×10 = 100-combination Light-Green Print Palette Calibration Sheet (US Letter @ 300 PPI).
 * Every cell tests a unique light-green / mint / lime / aqua camouflage color combination (with G1·L1
 * anchored at the current Classic Emerald G=216 default and G2–G10 using bright G=255 white-paper greens!)
 * with TWO embedded test words inside each swatch covering the user's 14–25% sweet spot:
 *  - Top word: 15% Secret Depth
 *  - Bottom word: 24% Secret Depth
 *  (Iso-Lum Comp 50%, Hue Stealth 50% — balances stealth & decode while avoiding dark heavy magenta!)
 */
export function renderGreenPalette100PageCanvas(options, renderScale = 1) {
    const pair = CHROMATIC_PAIRS['green-magenta'];
    const effPpi = Math.max(72, Math.round(options.ppi * renderScale));
    const pageW = Math.round(options.widthIn * effPpi);
    const pageH = Math.round(options.heightIn * effPpi);
    const s = effPpi / 300;
    const canvas = document.createElement('canvas');
    canvas.width = pageW;
    canvas.height = pageH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageW, pageH);
    const margin = Math.max(12, Math.round(options.marginIn * effPpi));
    const contentX = margin;
    const contentW = pageW - margin * 2;
    const headerH = Math.max(26, Math.round(54 * s));
    const headerY = margin;
    const dotR = Math.max(4, Math.round(10 * s));
    ctx.fillStyle = pair.lensAColor;
    ctx.beginPath();
    ctx.arc(contentX + dotR, headerY + headerH * 0.34, dotR, 0, Math.PI * 2);
    ctx.fill();
    const titleFontPx = Math.max(10, Math.round(23 * s));
    ctx.fillStyle = '#111318';
    ctx.font = `800 ${titleFontPx}px "Space Grotesk", "Inter", system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('GREEN / MAGENTA — 100 LIGHT COLOR COMBINATIONS (15% & 24% DEPTH)', contentX + dotR * 2 + Math.round(10 * s), headerY + headerH * 0.34);
    const subFontPx = Math.max(8, Math.round(14.5 * s));
    ctx.fillStyle = '#374151';
    ctx.font = `600 ${subFontPx}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textAlign = 'left';
    const wordLabel = options.word.trim() || 'Test';
    const boostTag = options.cmykPrintBoost ? 'PrintBoost:ON' : 'PrintBoost:OFF';
    ctx.fillText(`10 Hue Families (G1 = Current G=216 base; G2–G10 = Bright G=255) × 10 Lightness Lifts (L1→L10)  |  Top "${wordLabel}": 15% • Bottom "${wordLabel}": 24% (Iso 50%, Hue 50%)  |  ${boostTag}`, contentX, headerY + headerH * 0.78);
    ctx.fillStyle = '#d1d5db';
    ctx.fillRect(contentX, headerY + headerH - Math.max(1, Math.round(2 * s)), contentW, Math.max(1, Math.round(2 * s)));
    const colHeadY = headerY + headerH + Math.max(3, Math.round(6 * s));
    const colHeadH = Math.max(12, Math.round(24 * s));
    const rowLabelW = Math.max(38, Math.round(112 * s));
    const gridLeft = contentX + rowLabelW + Math.max(3, Math.round(6 * s));
    const gridAvailW = contentX + contentW - gridLeft;
    const gridTop = colHeadY + colHeadH + Math.max(2, Math.round(4 * s));
    const gridAvailH = pageH - margin - gridTop;
    const cols = GREEN_100_TINT_STEPS.length; // 10
    const rows = GREEN_100_FAMILIES.length; // 10
    const gapX = Math.max(2, Math.round(5 * s));
    const gapY = Math.max(2, Math.round(5 * s));
    const cellW = Math.floor((gridAvailW - gapX * (cols - 1)) / cols);
    const cellH = Math.floor((gridAvailH - gapY * (rows - 1)) / rows);
    const labelH = Math.max(14, Math.round(36 * s));
    const swatchW = Math.max(20, cellW);
    const swatchH = Math.max(24, cellH - labelH);
    const totalGridW = cellW * cols + gapX * (cols - 1);
    const totalGridH = cellH * rows + gapY * (rows - 1);
    const originX = gridLeft + Math.floor((gridAvailW - totalGridW) / 2);
    const originY = gridTop + Math.floor((gridAvailH - totalGridH) / 2);
    // Column Lightness Headers
    ctx.fillStyle = '#f3f4f6';
    ctx.fillRect(originX, colHeadY, totalGridW, colHeadH);
    ctx.strokeStyle = '#d1d5db';
    ctx.lineWidth = Math.max(1, Math.round(1 * s));
    ctx.strokeRect(originX + 0.5, colHeadY + 0.5, totalGridW - 1, colHeadH - 1);
    const colHeadFont = Math.max(7, Math.round(13.5 * s));
    ctx.font = `700 ${colHeadFont}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    GREEN_100_TINT_STEPS.forEach((tint, cIdx) => {
        const cx = originX + cIdx * (cellW + gapX);
        ctx.fillStyle = cIdx === 0 ? '#047857' : '#1f2937';
        const pct = Math.round(tint * 100);
        ctx.fillText(cIdx === 0 ? 'L1 (Base)' : `L${cIdx + 1} (+${pct}%)`, cx + cellW / 2, colHeadY + colHeadH * 0.54);
    });
    // Precompute dual-depth word masks ONCE (Top = 15% Depth, Bottom = 24% Depth)
    const buildDualWordMasks = () => {
        const cleanWord = wordLabel;
        const halfH = Math.floor(swatchH / 2);
        const makeHalfMask = (centerY) => {
            const c = document.createElement('canvas');
            c.width = swatchW;
            c.height = swatchH;
            const mctx = c.getContext('2d');
            let fontSize = Math.max(11, Math.round(halfH * 0.64));
            mctx.font = `800 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
            const measured = mctx.measureText(cleanWord).width;
            const maxW = swatchW * 0.84;
            if (measured > maxW && measured > 0) {
                fontSize = Math.max(9, Math.floor(fontSize * (maxW / measured)));
                mctx.font = `800 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
            }
            mctx.fillStyle = '#000000';
            mctx.textAlign = 'center';
            mctx.textBaseline = 'middle';
            mctx.fillText(cleanWord, swatchW / 2, centerY + fontSize * 0.03);
            const data = mctx.getImageData(0, 0, swatchW, swatchH).data;
            const out = new Float32Array(swatchW * swatchH);
            for (let i = 0; i < out.length; i++)
                out[i] = data[i * 4 + 3] / 255;
            return out;
        };
        return {
            topMask: makeHalfMask(swatchH * 0.27),
            botMask: makeHalfMask(swatchH * 0.74),
        };
    };
    const { topMask, botMask } = buildDualWordMasks();
    const virtualW = Math.max(Math.round(swatchW * 2.6), Math.round(2.5 * effPpi));
    const virtualH = Math.max(Math.round(swatchH * 1.55), Math.round(1.35 * effPpi));
    const cropX = Math.floor((virtualW - swatchW) / 2);
    const cropY = Math.floor((virtualH - swatchH) / 2);
    const swatchCanvas = document.createElement('canvas');
    swatchCanvas.width = swatchW;
    swatchCanvas.height = swatchH;
    const sctx = swatchCanvas.getContext('2d');
    const rowTitleFont = Math.max(7, Math.round(14.5 * s));
    const rowSubFont = Math.max(6, Math.round(11.5 * s));
    const cellIdFont = Math.max(7, Math.round(14.5 * s));
    const cellHexFont = Math.max(6, Math.round(10.5 * s));
    GREEN_100_FAMILIES.forEach((fam, rIdx) => {
        const cy = originY + rIdx * (cellH + gapY);
        // Left row family label card
        ctx.fillStyle = rIdx === 0 ? '#ecfdf5' : '#f9fafb';
        ctx.fillRect(contentX, cy, rowLabelW, cellH);
        ctx.strokeStyle = rIdx === 0 ? '#10b981' : '#d1d5db';
        ctx.lineWidth = Math.max(1, Math.round(1.2 * s));
        ctx.strokeRect(contentX + 0.5, cy + 0.5, rowLabelW - 1, cellH - 1);
        ctx.fillStyle = fam.colors[0];
        ctx.fillRect(contentX + 1, cy + 1, Math.max(3, Math.round(6 * s)), cellH - 2);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const textX = contentX + Math.max(7, Math.round(12 * s));
        ctx.fillStyle = '#047857';
        ctx.font = `800 ${rowTitleFont}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.fillText(fam.code, textX, cy + cellH * 0.32);
        ctx.fillStyle = '#111827';
        ctx.font = `700 ${Math.max(7, Math.round(13 * s))}px "Space Grotesk", "Inter", system-ui, sans-serif`;
        ctx.fillText(fam.label, textX, cy + cellH * 0.49);
        ctx.fillStyle = '#4b5563';
        ctx.font = `600 ${rowSubFont}px "Inter", system-ui, sans-serif`;
        ctx.fillText(fam.sublabel, textX, cy + cellH * 0.65);
        const dotSize = Math.max(4, Math.round(12 * s));
        const dotGap = Math.max(1, Math.round(2 * s));
        fam.colors.forEach((hex, ci) => {
            ctx.fillStyle = hex;
            ctx.fillRect(textX + ci * (dotSize + dotGap), cy + cellH * 0.77, dotSize, dotSize);
        });
        GREEN_100_TINT_STEPS.forEach((_tint, cIdx) => {
            const cx = originX + cIdx * (cellW + gapX);
            const cellNum = rIdx * cols + cIdx + 1;
            const pal = getGreen100Palette(rIdx, cIdx);
            const bg = enforcePassChannelFloor(pal.bgColor, pair, pal.greenCeiling);
            const colsPinned = pal.colors.map((h) => enforcePassChannelFloor(h, pair, pal.greenCeiling));
            const fullLayer = renderUniformBinaryLayer(virtualW, virtualH, options.texture, colsPinned, bg, bg);
            const baseData = fullLayer.getContext('2d').getImageData(cropX, cropY, swatchW, swatchH).data;
            // Embed Top word at 15% Depth and Bottom word at 24% Depth (Iso 50%, Hue 50%)
            const pass1 = renderComboSwatch(baseData, topMask, swatchW, swatchH, pair, 15, 50, 50, options.cmykPrintBoost, options.edgeDisruption, options.texture.seed);
            const pass2 = renderComboSwatch(pass1.data, botMask, swatchW, swatchH, pair, 24, 50, 50, options.cmykPrintBoost, options.edgeDisruption, options.texture.seed);
            sctx.putImageData(pass2, 0, 0);
            ctx.drawImage(swatchCanvas, cx, cy);
            ctx.strokeStyle = rIdx === 0 && cIdx === 0 ? '#059669' : '#d1d5db';
            ctx.lineWidth = Math.max(1, Math.round((rIdx === 0 && cIdx === 0 ? 2 : 1) * s));
            ctx.strokeRect(cx + 0.5, cy + 0.5, cellW - 1, cellH - 1);
            const ly = cy + swatchH;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(cx + 1, ly, cellW - 2, labelH - 1);
            ctx.fillStyle = '#d1d5db';
            ctx.fillRect(cx + 1, ly, cellW - 2, Math.max(1, Math.round(1 * s)));
            ctx.fillStyle = rIdx === 0 && cIdx === 0 ? '#047857' : '#111827';
            ctx.font = `800 ${cellIdFont}px "JetBrains Mono", ui-monospace, monospace`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            const numStr = `#${String(cellNum).padStart(2, '0')}`;
            ctx.fillText(`${numStr} ${fam.code}·L${cIdx + 1}`, cx + Math.round(5 * s), ly + labelH * 0.34);
            const chipW = Math.max(3, Math.round(10 * s));
            const chipH = Math.max(4, Math.round(9 * s));
            const chipGap = Math.max(1, Math.round(1.5 * s));
            const stripTotalW = colsPinned.length * chipW + (colsPinned.length - 1) * chipGap;
            const stripX = cx + cellW - Math.round(5 * s) - stripTotalW;
            const stripY = ly + Math.round(labelH * 0.34 - chipH / 2);
            colsPinned.forEach((hex, ci) => {
                ctx.fillStyle = hex;
                ctx.fillRect(stripX + ci * (chipW + chipGap), stripY, chipW, chipH);
            });
            ctx.fillStyle = '#4b5563';
            ctx.font = `600 ${cellHexFont}px "JetBrains Mono", ui-monospace, monospace`;
            ctx.textAlign = 'center';
            const hexNote = bg === '#ffffff'
                ? `${colsPinned[0].toUpperCase()} ${colsPinned[1].toUpperCase()} ${colsPinned[2].toUpperCase()}`
                : `${colsPinned[0].toUpperCase()} ${colsPinned[1].toUpperCase()} bg${bg.slice(1, 5).toUpperCase()}`;
            ctx.fillText(hexNote, cx + cellW / 2, ly + labelH * 0.76);
        });
    });
    return canvas;
}
/**
 * Renders a 10×10 = 100-combination DARK-GREEN Print Palette Calibration Sheet (US Letter @ 300 PPI).
 * Sweeps a progressive DARKNESS LIFT from left (D1 = 0% darker) to right (D10 = +66% darker) across
 * 10 deep green / forest / moss / jade / teal families so the camouflage matches Magenta's dark
 * naked-eye luminance while staying 100% uniform in the Green channel for physical Green-lens decoding!
 *  - Top word: 15% Secret Depth
 *  - Bottom word: 24% Secret Depth
 *  (Iso-Lum 50%, Hue Stealth 50%)
 */
export function renderGreenDarkPalette100PageCanvas(options, renderScale = 1) {
    const pair = CHROMATIC_PAIRS['green-magenta'];
    const effPpi = Math.max(72, Math.round(options.ppi * renderScale));
    const pageW = Math.round(options.widthIn * effPpi);
    const pageH = Math.round(options.heightIn * effPpi);
    const s = effPpi / 300;
    const canvas = document.createElement('canvas');
    canvas.width = pageW;
    canvas.height = pageH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageW, pageH);
    const margin = Math.max(12, Math.round(options.marginIn * effPpi));
    const contentX = margin;
    const contentW = pageW - margin * 2;
    const headerH = Math.max(26, Math.round(54 * s));
    const headerY = margin;
    const dotR = Math.max(4, Math.round(10 * s));
    ctx.fillStyle = '#047857';
    ctx.beginPath();
    ctx.arc(contentX + dotR, headerY + headerH * 0.34, dotR, 0, Math.PI * 2);
    ctx.fill();
    const titleFontPx = Math.max(10, Math.round(23 * s));
    ctx.fillStyle = '#111318';
    ctx.font = `800 ${titleFontPx}px "Space Grotesk", "Inter", system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('GREEN / MAGENTA — 100 DARKER GREEN COMBINATIONS (DARKNESS LIFT L→R)', contentX + dotR * 2 + Math.round(10 * s), headerY + headerH * 0.34);
    const subFontPx = Math.max(8, Math.round(14.5 * s));
    ctx.fillStyle = '#374151';
    ctx.font = `600 ${subFontPx}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textAlign = 'left';
    const wordLabel = options.word.trim() || 'Test';
    const boostTag = options.cmykPrintBoost ? 'PrintBoost:ON' : 'PrintBoost:OFF';
    ctx.fillText(`10 Dark-Green Families (DG1 = Current G=216 base; DG2–DG10 = Rich Forest/Jade/Teal) × 10 Darkness Lifts (D1→D10)  |  Top "${wordLabel}": 15% • Bottom "${wordLabel}": 24% (Iso 0%, Hue 0% Pure Magenta)  |  ${boostTag}`, contentX, headerY + headerH * 0.78);
    ctx.fillStyle = '#d1d5db';
    ctx.fillRect(contentX, headerY + headerH - Math.max(1, Math.round(2 * s)), contentW, Math.max(1, Math.round(2 * s)));
    const colHeadY = headerY + headerH + Math.max(3, Math.round(6 * s));
    const colHeadH = Math.max(12, Math.round(24 * s));
    const rowLabelW = Math.max(38, Math.round(112 * s));
    const gridLeft = contentX + rowLabelW + Math.max(3, Math.round(6 * s));
    const gridAvailW = contentX + contentW - gridLeft;
    const gridTop = colHeadY + colHeadH + Math.max(2, Math.round(4 * s));
    const gridAvailH = pageH - margin - gridTop;
    const cols = GREEN_DARK_100_STEPS.length; // 10
    const rows = GREEN_DARK_100_FAMILIES.length; // 10
    const gapX = Math.max(2, Math.round(5 * s));
    const gapY = Math.max(2, Math.round(5 * s));
    const cellW = Math.floor((gridAvailW - gapX * (cols - 1)) / cols);
    const cellH = Math.floor((gridAvailH - gapY * (rows - 1)) / rows);
    const labelH = Math.max(14, Math.round(36 * s));
    const swatchW = Math.max(20, cellW);
    const swatchH = Math.max(24, cellH - labelH);
    const totalGridW = cellW * cols + gapX * (cols - 1);
    const totalGridH = cellH * rows + gapY * (rows - 1);
    const originX = gridLeft + Math.floor((gridAvailW - totalGridW) / 2);
    const originY = gridTop + Math.floor((gridAvailH - totalGridH) / 2);
    // Column Darkness Headers (D1 → D10)
    ctx.fillStyle = '#f3f4f6';
    ctx.fillRect(originX, colHeadY, totalGridW, colHeadH);
    ctx.strokeStyle = '#d1d5db';
    ctx.lineWidth = Math.max(1, Math.round(1 * s));
    ctx.strokeRect(originX + 0.5, colHeadY + 0.5, totalGridW - 1, colHeadH - 1);
    const colHeadFont = Math.max(7, Math.round(13 * s));
    ctx.font = `700 ${colHeadFont}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    GREEN_DARK_100_STEPS.forEach((dark, cIdx) => {
        const cx = originX + cIdx * (cellW + gapX);
        ctx.fillStyle = cIdx === 0 ? '#047857' : '#111827';
        const pct = Math.round(dark * 100);
        ctx.fillText(cIdx === 0 ? 'D1 (Base)' : `D${cIdx + 1} (+${pct}% dk)`, cx + cellW / 2, colHeadY + colHeadH * 0.54);
    });
    // Precompute dual-depth word masks ONCE (Top = 15% Depth, Bottom = 24% Depth)
    const buildDualWordMasks = () => {
        const cleanWord = wordLabel;
        const halfH = Math.floor(swatchH / 2);
        const makeHalfMask = (centerY) => {
            const c = document.createElement('canvas');
            c.width = swatchW;
            c.height = swatchH;
            const mctx = c.getContext('2d');
            let fontSize = Math.max(11, Math.round(halfH * 0.64));
            mctx.font = `800 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
            const measured = mctx.measureText(cleanWord).width;
            const maxW = swatchW * 0.84;
            if (measured > maxW && measured > 0) {
                fontSize = Math.max(9, Math.floor(fontSize * (maxW / measured)));
                mctx.font = `800 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
            }
            mctx.fillStyle = '#000000';
            mctx.textAlign = 'center';
            mctx.textBaseline = 'middle';
            mctx.fillText(cleanWord, swatchW / 2, centerY + fontSize * 0.03);
            const data = mctx.getImageData(0, 0, swatchW, swatchH).data;
            const out = new Float32Array(swatchW * swatchH);
            for (let i = 0; i < out.length; i++)
                out[i] = data[i * 4 + 3] / 255;
            return out;
        };
        return {
            topMask: makeHalfMask(swatchH * 0.27),
            botMask: makeHalfMask(swatchH * 0.74),
        };
    };
    const { topMask, botMask } = buildDualWordMasks();
    const virtualW = Math.max(Math.round(swatchW * 2.6), Math.round(2.5 * effPpi));
    const virtualH = Math.max(Math.round(swatchH * 1.55), Math.round(1.35 * effPpi));
    const cropX = Math.floor((virtualW - swatchW) / 2);
    const cropY = Math.floor((virtualH - swatchH) / 2);
    const swatchCanvas = document.createElement('canvas');
    swatchCanvas.width = swatchW;
    swatchCanvas.height = swatchH;
    const sctx = swatchCanvas.getContext('2d');
    const rowTitleFont = Math.max(7, Math.round(14.5 * s));
    const rowSubFont = Math.max(6, Math.round(11.5 * s));
    const cellIdFont = Math.max(7, Math.round(14 * s));
    const cellHexFont = Math.max(6, Math.round(10 * s));
    GREEN_DARK_100_FAMILIES.forEach((fam, rIdx) => {
        const cy = originY + rIdx * (cellH + gapY);
        ctx.fillStyle = rIdx === 0 ? '#ecfdf5' : '#f9fafb';
        ctx.fillRect(contentX, cy, rowLabelW, cellH);
        ctx.strokeStyle = rIdx === 0 ? '#10b981' : '#d1d5db';
        ctx.lineWidth = Math.max(1, Math.round(1.2 * s));
        ctx.strokeRect(contentX + 0.5, cy + 0.5, rowLabelW - 1, cellH - 1);
        ctx.fillStyle = fam.colors[0];
        ctx.fillRect(contentX + 1, cy + 1, Math.max(3, Math.round(6 * s)), cellH - 2);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const textX = contentX + Math.max(7, Math.round(12 * s));
        ctx.fillStyle = '#047857';
        ctx.font = `800 ${rowTitleFont}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.fillText(fam.code, textX, cy + cellH * 0.32);
        ctx.fillStyle = '#111827';
        ctx.font = `700 ${Math.max(7, Math.round(13 * s))}px "Space Grotesk", "Inter", system-ui, sans-serif`;
        ctx.fillText(fam.label, textX, cy + cellH * 0.49);
        ctx.fillStyle = '#4b5563';
        ctx.font = `600 ${rowSubFont}px "Inter", system-ui, sans-serif`;
        ctx.fillText(fam.sublabel, textX, cy + cellH * 0.65);
        const dotSize = Math.max(4, Math.round(12 * s));
        const dotGap = Math.max(1, Math.round(2 * s));
        fam.colors.forEach((hex, ci) => {
            ctx.fillStyle = hex;
            ctx.fillRect(textX + ci * (dotSize + dotGap), cy + cellH * 0.77, dotSize, dotSize);
        });
        GREEN_DARK_100_STEPS.forEach((_dark, cIdx) => {
            const cx = originX + cIdx * (cellW + gapX);
            const cellNum = rIdx * cols + cIdx + 1;
            const pal = getGreenDark100Palette(rIdx, cIdx);
            const bg = enforcePassChannelFloor(pal.bgColor, pair, pal.greenCeiling);
            const colsPinned = pal.colors.map((h) => enforcePassChannelFloor(h, pair, pal.greenCeiling));
            const fullLayer = renderUniformBinaryLayer(virtualW, virtualH, options.texture, colsPinned, bg, bg);
            const baseData = fullLayer.getContext('2d').getImageData(cropX, cropY, swatchW, swatchH).data;
            // Embed Top word at 15% Depth and Bottom word at 24% Depth (Iso 0%, Hue 0% — pure G-channel / Magenta drop with no blue flash on dark greens!)
            const pass1 = renderComboSwatch(baseData, topMask, swatchW, swatchH, pair, 15, 0, 0, options.cmykPrintBoost, options.edgeDisruption, options.texture.seed);
            const pass2 = renderComboSwatch(pass1.data, botMask, swatchW, swatchH, pair, 24, 0, 0, options.cmykPrintBoost, options.edgeDisruption, options.texture.seed);
            sctx.putImageData(pass2, 0, 0);
            ctx.drawImage(swatchCanvas, cx, cy);
            ctx.strokeStyle = rIdx === 0 && cIdx === 0 ? '#059669' : '#d1d5db';
            ctx.lineWidth = Math.max(1, Math.round((rIdx === 0 && cIdx === 0 ? 2 : 1) * s));
            ctx.strokeRect(cx + 0.5, cy + 0.5, cellW - 1, cellH - 1);
            const ly = cy + swatchH;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(cx + 1, ly, cellW - 2, labelH - 1);
            ctx.fillStyle = '#d1d5db';
            ctx.fillRect(cx + 1, ly, cellW - 2, Math.max(1, Math.round(1 * s)));
            ctx.fillStyle = rIdx === 0 && cIdx === 0 ? '#047857' : '#111827';
            ctx.font = `800 ${cellIdFont}px "JetBrains Mono", ui-monospace, monospace`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            const numStr = `#${String(cellNum).padStart(2, '0')}`;
            ctx.fillText(`${numStr} ${fam.code}·D${cIdx + 1}`, cx + Math.round(5 * s), ly + labelH * 0.34);
            const chipW = Math.max(3, Math.round(9 * s));
            const chipH = Math.max(4, Math.round(9 * s));
            const chipGap = Math.max(1, Math.round(1.5 * s));
            const stripTotalW = colsPinned.length * chipW + (colsPinned.length - 1) * chipGap;
            const stripX = cx + cellW - Math.round(5 * s) - stripTotalW;
            const stripY = ly + Math.round(labelH * 0.34 - chipH / 2);
            colsPinned.forEach((hex, ci) => {
                ctx.fillStyle = hex;
                ctx.fillRect(stripX + ci * (chipW + chipGap), stripY, chipW, chipH);
            });
            ctx.fillStyle = '#4b5563';
            ctx.font = `600 ${cellHexFont}px "JetBrains Mono", ui-monospace, monospace`;
            ctx.textAlign = 'center';
            const hexNote = `G${pal.greenCeiling} ${colsPinned[0].toUpperCase()} bg${bg.slice(1).toUpperCase()}`;
            ctx.fillText(hexNote, cx + cellW / 2, ly + labelH * 0.76);
        });
    });
    return canvas;
}
/**
 * Renders a 10×10 = 100-combination "Classic-DNA" High-Contrast Green Calibration Sheet (US Letter @ 300 PPI).
 * Built around everything Classic Emerald/Lime/Gold (G=216) does right (high ΔY contrast, wide Yellow→Cyan
 * zero-magenta hue chaos, crisp light-to-mid background) across 10 fine-tuned Green ceiling steps (G=236→146).
 * Cell #03 (CG1·C3, G=216) is the exact Classic Base reference anchor!
 *  - Top word: 15% Secret Depth
 *  - Bottom word: 24% Secret Depth
 *  (Iso 0%, Hue 0% pure Magenta drop)
 */
export function renderGreenClassic100PageCanvas(options, renderScale = 1) {
    const pair = CHROMATIC_PAIRS['green-magenta'];
    const effPpi = Math.max(72, Math.round(options.ppi * renderScale));
    const pageW = Math.round(options.widthIn * effPpi);
    const pageH = Math.round(options.heightIn * effPpi);
    const s = effPpi / 300;
    const canvas = document.createElement('canvas');
    canvas.width = pageW;
    canvas.height = pageH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageW, pageH);
    const margin = Math.max(12, Math.round(options.marginIn * effPpi));
    const contentX = margin;
    const contentW = pageW - margin * 2;
    const headerH = Math.max(26, Math.round(54 * s));
    const headerY = margin;
    const dotR = Math.max(4, Math.round(10 * s));
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(contentX + dotR, headerY + headerH * 0.34, dotR, 0, Math.PI * 2);
    ctx.fill();
    const titleFontPx = Math.max(10, Math.round(23 * s));
    ctx.fillStyle = '#111318';
    ctx.font = `800 ${titleFontPx}px "Space Grotesk", "Inter", system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('GREEN / MAGENTA — 100 CLASSIC-DNA HIGH-CONTRAST VARIANTS (G=236 → G=146)', contentX + dotR * 2 + Math.round(10 * s), headerY + headerH * 0.34);
    const subFontPx = Math.max(8, Math.round(14.5 * s));
    ctx.fillStyle = '#374151';
    ctx.font = `600 ${subFontPx}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textAlign = 'left';
    const wordLabel = options.word.trim() || 'Test';
    const boostTag = options.cmykPrintBoost ? 'PrintBoost:ON' : 'PrintBoost:OFF';
    ctx.fillText(`10 Classic-DNA Families (#03 CG1·C3 = Exact Classic Base) × 10 Fine G-Ceilings (236→146)  |  Top "${wordLabel}": 15% • Bottom "${wordLabel}": 24% (Iso 0%, Hue 0%)  |  ${boostTag}`, contentX, headerY + headerH * 0.78);
    ctx.fillStyle = '#d1d5db';
    ctx.fillRect(contentX, headerY + headerH - Math.max(1, Math.round(2 * s)), contentW, Math.max(1, Math.round(2 * s)));
    const colHeadY = headerY + headerH + Math.max(3, Math.round(6 * s));
    const colHeadH = Math.max(12, Math.round(24 * s));
    const rowLabelW = Math.max(38, Math.round(112 * s));
    const gridLeft = contentX + rowLabelW + Math.max(3, Math.round(6 * s));
    const gridAvailW = contentX + contentW - gridLeft;
    const gridTop = colHeadY + colHeadH + Math.max(2, Math.round(4 * s));
    const gridAvailH = pageH - margin - gridTop;
    const cols = GREEN_CLASSIC_100_G_STEPS.length; // 10
    const rows = GREEN_CLASSIC_100_FAMILIES.length; // 10
    const gapX = Math.max(2, Math.round(5 * s));
    const gapY = Math.max(2, Math.round(5 * s));
    const cellW = Math.floor((gridAvailW - gapX * (cols - 1)) / cols);
    const cellH = Math.floor((gridAvailH - gapY * (rows - 1)) / rows);
    const labelH = Math.max(14, Math.round(36 * s));
    const swatchW = Math.max(20, cellW);
    const swatchH = Math.max(24, cellH - labelH);
    const totalGridW = cellW * cols + gapX * (cols - 1);
    const totalGridH = cellH * rows + gapY * (rows - 1);
    const originX = gridLeft + Math.floor((gridAvailW - totalGridW) / 2);
    const originY = gridTop + Math.floor((gridAvailH - totalGridH) / 2);
    // Column G-Ceiling Headers (C1 G=236 → C10 G=146; C3 G=216 highlighted!)
    ctx.fillStyle = '#f3f4f6';
    ctx.fillRect(originX, colHeadY, totalGridW, colHeadH);
    ctx.strokeStyle = '#d1d5db';
    ctx.lineWidth = Math.max(1, Math.round(1 * s));
    ctx.strokeRect(originX + 0.5, colHeadY + 0.5, totalGridW - 1, colHeadH - 1);
    const colHeadFont = Math.max(7, Math.round(13 * s));
    ctx.font = `700 ${colHeadFont}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    GREEN_CLASSIC_100_G_STEPS.forEach((gVal, cIdx) => {
        const cx = originX + cIdx * (cellW + gapX);
        const isBase = gVal === 216;
        ctx.fillStyle = isBase ? '#047857' : '#111827';
        ctx.fillText(isBase ? `C${cIdx + 1} G=216 ★` : `C${cIdx + 1} (G=${gVal})`, cx + cellW / 2, colHeadY + colHeadH * 0.54);
    });
    // Precompute dual-depth word masks ONCE (Top = 15%, Bottom = 24%)
    const buildDualWordMasks = () => {
        const cleanWord = wordLabel;
        const halfH = Math.floor(swatchH / 2);
        const makeHalfMask = (centerY) => {
            const c = document.createElement('canvas');
            c.width = swatchW;
            c.height = swatchH;
            const mctx = c.getContext('2d');
            let fontSize = Math.max(11, Math.round(halfH * 0.64));
            mctx.font = `800 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
            const measured = mctx.measureText(cleanWord).width;
            const maxW = swatchW * 0.84;
            if (measured > maxW && measured > 0) {
                fontSize = Math.max(9, Math.floor(fontSize * (maxW / measured)));
                mctx.font = `800 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
            }
            mctx.fillStyle = '#000000';
            mctx.textAlign = 'center';
            mctx.textBaseline = 'middle';
            mctx.fillText(cleanWord, swatchW / 2, centerY + fontSize * 0.03);
            const data = mctx.getImageData(0, 0, swatchW, swatchH).data;
            const out = new Float32Array(swatchW * swatchH);
            for (let i = 0; i < out.length; i++)
                out[i] = data[i * 4 + 3] / 255;
            return out;
        };
        return {
            topMask: makeHalfMask(swatchH * 0.27),
            botMask: makeHalfMask(swatchH * 0.74),
        };
    };
    const { topMask, botMask } = buildDualWordMasks();
    const virtualW = Math.max(Math.round(swatchW * 2.6), Math.round(2.5 * effPpi));
    const virtualH = Math.max(Math.round(swatchH * 1.55), Math.round(1.35 * effPpi));
    const cropX = Math.floor((virtualW - swatchW) / 2);
    const cropY = Math.floor((virtualH - swatchH) / 2);
    const swatchCanvas = document.createElement('canvas');
    swatchCanvas.width = swatchW;
    swatchCanvas.height = swatchH;
    const sctx = swatchCanvas.getContext('2d');
    const rowTitleFont = Math.max(7, Math.round(14.5 * s));
    const rowSubFont = Math.max(6, Math.round(11 * s));
    const cellIdFont = Math.max(7, Math.round(14 * s));
    const cellHexFont = Math.max(6, Math.round(10 * s));
    GREEN_CLASSIC_100_FAMILIES.forEach((fam, rIdx) => {
        const cy = originY + rIdx * (cellH + gapY);
        ctx.fillStyle = rIdx === 0 ? '#ecfdf5' : '#f9fafb';
        ctx.fillRect(contentX, cy, rowLabelW, cellH);
        ctx.strokeStyle = rIdx === 0 ? '#10b981' : '#d1d5db';
        ctx.lineWidth = Math.max(1, Math.round(1.2 * s));
        ctx.strokeRect(contentX + 0.5, cy + 0.5, rowLabelW - 1, cellH - 1);
        ctx.fillStyle = fam.colors[0];
        ctx.fillRect(contentX + 1, cy + 1, Math.max(3, Math.round(6 * s)), cellH - 2);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const textX = contentX + Math.max(7, Math.round(12 * s));
        ctx.fillStyle = '#047857';
        ctx.font = `800 ${rowTitleFont}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.fillText(fam.code, textX, cy + cellH * 0.32);
        ctx.fillStyle = '#111827';
        ctx.font = `700 ${Math.max(7, Math.round(12.5 * s))}px "Space Grotesk", "Inter", system-ui, sans-serif`;
        ctx.fillText(fam.label, textX, cy + cellH * 0.49);
        ctx.fillStyle = '#4b5563';
        ctx.font = `600 ${rowSubFont}px "Inter", system-ui, sans-serif`;
        ctx.fillText(fam.sublabel, textX, cy + cellH * 0.65);
        const dotSize = Math.max(4, Math.round(12 * s));
        const dotGap = Math.max(1, Math.round(2 * s));
        fam.colors.forEach((hex, ci) => {
            ctx.fillStyle = hex;
            ctx.fillRect(textX + ci * (dotSize + dotGap), cy + cellH * 0.77, dotSize, dotSize);
        });
        GREEN_CLASSIC_100_G_STEPS.forEach((gVal, cIdx) => {
            const cx = originX + cIdx * (cellW + gapX);
            const cellNum = rIdx * cols + cIdx + 1;
            const pal = getGreenClassic100Palette(rIdx, cIdx);
            const bg = enforcePassChannelFloor(pal.bgColor, pair, pal.greenCeiling);
            const colsPinned = pal.colors.map((h) => enforcePassChannelFloor(h, pair, pal.greenCeiling));
            const fullLayer = renderUniformBinaryLayer(virtualW, virtualH, options.texture, colsPinned, bg, bg);
            const baseData = fullLayer.getContext('2d').getImageData(cropX, cropY, swatchW, swatchH).data;
            const pass1 = renderComboSwatch(baseData, topMask, swatchW, swatchH, pair, 15, 0, 0, options.cmykPrintBoost, options.edgeDisruption, options.texture.seed);
            const pass2 = renderComboSwatch(pass1.data, botMask, swatchW, swatchH, pair, 24, 0, 0, options.cmykPrintBoost, options.edgeDisruption, options.texture.seed);
            sctx.putImageData(pass2, 0, 0);
            ctx.drawImage(swatchCanvas, cx, cy);
            const isAnchor = rIdx === 0 && gVal === 216;
            ctx.strokeStyle = isAnchor ? '#059669' : '#d1d5db';
            ctx.lineWidth = Math.max(1, Math.round((isAnchor ? 2.2 : 1) * s));
            ctx.strokeRect(cx + 0.5, cy + 0.5, cellW - 1, cellH - 1);
            const ly = cy + swatchH;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(cx + 1, ly, cellW - 2, labelH - 1);
            ctx.fillStyle = '#d1d5db';
            ctx.fillRect(cx + 1, ly, cellW - 2, Math.max(1, Math.round(1 * s)));
            ctx.fillStyle = isAnchor ? '#047857' : '#111827';
            ctx.font = `800 ${cellIdFont}px "JetBrains Mono", ui-monospace, monospace`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            const numStr = `#${String(cellNum).padStart(2, '0')}`;
            ctx.fillText(`${numStr} ${fam.code}·C${cIdx + 1}`, cx + Math.round(5 * s), ly + labelH * 0.34);
            const chipW = Math.max(3, Math.round(9 * s));
            const chipH = Math.max(4, Math.round(9 * s));
            const chipGap = Math.max(1, Math.round(1.5 * s));
            const stripTotalW = colsPinned.length * chipW + (colsPinned.length - 1) * chipGap;
            const stripX = cx + cellW - Math.round(5 * s) - stripTotalW;
            const stripY = ly + Math.round(labelH * 0.34 - chipH / 2);
            colsPinned.forEach((hex, ci) => {
                ctx.fillStyle = hex;
                ctx.fillRect(stripX + ci * (chipW + chipGap), stripY, chipW, chipH);
            });
            ctx.fillStyle = '#4b5563';
            ctx.font = `600 ${cellHexFont}px "JetBrains Mono", ui-monospace, monospace`;
            ctx.textAlign = 'center';
            const hexNote = `G${pal.greenCeiling} ${colsPinned[2].toUpperCase()} bg${bg.slice(1).toUpperCase()}`;
            ctx.fillText(hexNote, cx + cellW / 2, ly + labelH * 0.76);
        });
    });
    return canvas;
}
/**
 * Renders the 100 Distinct Green Color Variants Calibration Sheet (US Letter @ 300 PPI):
 *  - Single-page mode (default): 10×10 grid (B1–B10), 8% & 14% depth
 *  - 2-page 2x-font mode: 5 cols × 10 rows per page (Page 1: B1–B5, Page 2: B6–B10),
 *    18% (top) & 24% (bottom) depth with 2x larger "Test" typography!
 */
export function renderGreenVariants100PageCanvas(options, renderScale = 1, cfg = {}) {
    const topDepth = cfg.topDepth ?? 8;
    const bottomDepth = cfg.bottomDepth ?? 14;
    const totalPages = cfg.totalPages ?? 1;
    const pageIndex = totalPages === 2 ? cfg.pageIndex ?? 0 : 0;
    const fontMultiplier = cfg.fontMultiplier ?? 1;
    const colStart = totalPages === 2 ? pageIndex * 5 : 0;
    const colEnd = totalPages === 2 ? colStart + 5 : GREEN_VARIANTS_100_BG.length;
    const visibleBgs = GREEN_VARIANTS_100_BG.slice(colStart, colEnd);
    const pair = CHROMATIC_PAIRS['green-magenta'];
    const effPpi = Math.max(72, Math.round(options.ppi * renderScale));
    const pageW = Math.round(options.widthIn * effPpi);
    const pageH = Math.round(options.heightIn * effPpi);
    const s = effPpi / 300;
    const canvas = document.createElement('canvas');
    canvas.width = pageW;
    canvas.height = pageH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageW, pageH);
    const margin = Math.max(12, Math.round(options.marginIn * effPpi));
    const contentX = margin;
    const contentW = pageW - margin * 2;
    const headerH = Math.max(26, Math.round(54 * s));
    const headerY = margin;
    const dotR = Math.max(4, Math.round(10 * s));
    ctx.fillStyle = '#00c864';
    ctx.beginPath();
    ctx.arc(contentX + dotR, headerY + headerH * 0.34, dotR, 0, Math.PI * 2);
    ctx.fill();
    const titleFontPx = Math.max(10, Math.round(23 * s));
    ctx.fillStyle = '#111318';
    ctx.font = `800 ${titleFontPx}px "Space Grotesk", "Inter", system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const pageBadge = totalPages === 2
        ? ` — PAGE ${pageIndex + 1}/2 (${visibleBgs[0].code}–${visibleBgs[visibleBgs.length - 1].code})`
        : '';
    ctx.fillText(`GREEN / MAGENTA — 100 COLOR VARIANTS (${topDepth}% & ${bottomDepth}% STEALTH${fontMultiplier > 1 ? ', 2× TEXT' : ''})${pageBadge}`, contentX + dotR * 2 + Math.round(10 * s), headerY + headerH * 0.34);
    const subFontPx = Math.max(8, Math.round(14.5 * s));
    ctx.fillStyle = '#374151';
    ctx.font = `600 ${subFontPx}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textAlign = 'left';
    const wordLabel = options.word.trim() || 'Test';
    const boostTag = options.cmykPrintBoost ? 'PrintBoost:ON' : 'PrintBoost:OFF';
    ctx.fillText(`10 Foreground Palettes (V1 = Classic Base) × ${visibleBgs[0].code}–${visibleBgs[visibleBgs.length - 1].code} Paper Tints (all G=216)  |  Top "${wordLabel}": ${topDepth}% • Bottom "${wordLabel}": ${bottomDepth}% (Iso 0%, Hue 0%)  |  ${boostTag}`, contentX, headerY + headerH * 0.78);
    ctx.fillStyle = '#d1d5db';
    ctx.fillRect(contentX, headerY + headerH - Math.max(1, Math.round(2 * s)), contentW, Math.max(1, Math.round(2 * s)));
    const colHeadY = headerY + headerH + Math.max(3, Math.round(6 * s));
    const colHeadH = Math.max(14, Math.round(28 * s));
    const rowLabelW = Math.max(38, Math.round((totalPages === 2 ? 122 : 112) * s));
    const gridLeft = contentX + rowLabelW + Math.max(3, Math.round(6 * s));
    const gridAvailW = contentX + contentW - gridLeft;
    const gridTop = colHeadY + colHeadH + Math.max(2, Math.round(4 * s));
    const gridAvailH = pageH - margin - gridTop;
    const cols = visibleBgs.length; // 10 (1-page) or 5 (2-page)
    const totalColsAll = GREEN_VARIANTS_100_BG.length; // 10 (keeps global #01..#100 numbering identical!)
    const rows = GREEN_VARIANTS_100_FG.length; // 10
    const gapX = Math.max(2, Math.round((totalPages === 2 ? 7 : 5) * s));
    const gapY = Math.max(2, Math.round((totalPages === 2 ? 4 : 5) * s));
    const cellW = Math.floor((gridAvailW - gapX * (cols - 1)) / cols);
    const cellH = Math.floor((gridAvailH - gapY * (rows - 1)) / rows);
    const labelH = Math.max(14, Math.round((totalPages === 2 ? 34 : 36) * s));
    const swatchW = Math.max(20, cellW);
    const swatchH = Math.max(24, cellH - labelH);
    const totalGridW = cellW * cols + gapX * (cols - 1);
    const totalGridH = cellH * rows + gapY * (rows - 1);
    const originX = gridLeft + Math.floor((gridAvailW - totalGridW) / 2);
    const originY = gridTop + Math.floor((gridAvailH - totalGridH) / 2);
    // Column Background Headers (with actual G=216 tinted swatch pill!)
    const colHeadFont = Math.max(7, Math.round((totalPages === 2 ? 15 : 12.5) * s));
    visibleBgs.forEach((bgItem, localColIdx) => {
        const globalColIdx = colStart + localColIdx;
        const cx = originX + localColIdx * (cellW + gapX);
        ctx.fillStyle = bgItem.bgColor;
        ctx.fillRect(cx, colHeadY, cellW, colHeadH);
        ctx.strokeStyle = globalColIdx === 0 ? '#059669' : '#9ca3af';
        ctx.lineWidth = Math.max(1, Math.round((globalColIdx === 0 ? 1.6 : 1) * s));
        ctx.strokeRect(cx + 0.5, colHeadY + 0.5, cellW - 1, colHeadH - 1);
        ctx.fillStyle = '#111827';
        ctx.font = `800 ${colHeadFont}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const bgHexTag = totalPages === 2 ? ` (${bgItem.bgColor.toUpperCase()})` : '';
        ctx.fillText(`${bgItem.code} ${bgItem.label}${bgHexTag}`, cx + cellW / 2, colHeadY + colHeadH * 0.54);
    });
    // Precompute dual-depth word masks ONCE (Top = topDepth%, Bottom = bottomDepth%)
    const buildDualWordMasks = () => {
        const cleanWord = wordLabel;
        const halfH = Math.floor(swatchH / 2);
        const hasDescender = /[gjpqy,]/.test(cleanWord);
        const makeHalfMask = (centerY) => {
            const c = document.createElement('canvas');
            c.width = swatchW;
            c.height = swatchH;
            const mctx = c.getContext('2d');
            // Baseline 1x font size ~ 0.64 * halfH (~83px at 300 PPI); 2x mode targets true 2x (~160px at 300 PPI)!
            const heightRatio = fontMultiplier > 1 ? (hasDescender ? 1.06 : 1.22) : 0.64;
            let fontSize = Math.max(11, Math.round(halfH * heightRatio));
            mctx.font = `800 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
            const measured = mctx.measureText(cleanWord).width;
            const maxW = swatchW * (fontMultiplier > 1 ? 0.88 : 0.84);
            if (measured > maxW && measured > 0) {
                fontSize = Math.max(9, Math.floor(fontSize * (maxW / measured)));
                mctx.font = `800 ${fontSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
            }
            mctx.fillStyle = '#000000';
            mctx.textAlign = 'center';
            mctx.textBaseline = 'middle';
            mctx.fillText(cleanWord, swatchW / 2, centerY + fontSize * 0.03);
            const data = mctx.getImageData(0, 0, swatchW, swatchH).data;
            const out = new Float32Array(swatchW * swatchH);
            for (let i = 0; i < out.length; i++)
                out[i] = data[i * 4 + 3] / 255;
            return out;
        };
        return {
            topMask: makeHalfMask(swatchH * (fontMultiplier > 1 ? 0.255 : 0.27)),
            botMask: makeHalfMask(swatchH * (fontMultiplier > 1 ? 0.755 : 0.74)),
        };
    };
    const { topMask, botMask } = buildDualWordMasks();
    // Keep physical Suits+ matrix grain consistent (~2.5 in virtual card width at print PPI!)
    const virtualW = Math.max(swatchW + Math.round(80 * s), Math.round(2.5 * effPpi));
    const virtualH = Math.max(swatchH + Math.round(80 * s), Math.round(1.35 * effPpi));
    const cropX = Math.floor((virtualW - swatchW) / 2);
    const cropY = Math.floor((virtualH - swatchH) / 2);
    const swatchCanvas = document.createElement('canvas');
    swatchCanvas.width = swatchW;
    swatchCanvas.height = swatchH;
    const sctx = swatchCanvas.getContext('2d');
    const rowTitleFont = Math.max(7, Math.round(14.5 * s));
    const rowSubFont = Math.max(6, Math.round(11 * s));
    const cellIdFont = Math.max(7, Math.round((totalPages === 2 ? 16 : 14) * s));
    const cellHexFont = Math.max(6, Math.round((totalPages === 2 ? 12 : 9.8) * s));
    GREEN_VARIANTS_100_FG.forEach((fg, rIdx) => {
        const cy = originY + rIdx * (cellH + gapY);
        ctx.fillStyle = rIdx === 0 ? '#ecfdf5' : '#f9fafb';
        ctx.fillRect(contentX, cy, rowLabelW, cellH);
        ctx.strokeStyle = rIdx === 0 ? '#10b981' : '#d1d5db';
        ctx.lineWidth = Math.max(1, Math.round(1.2 * s));
        ctx.strokeRect(contentX + 0.5, cy + 0.5, rowLabelW - 1, cellH - 1);
        ctx.fillStyle = fg.colors[0];
        ctx.fillRect(contentX + 1, cy + 1, Math.max(3, Math.round(6 * s)), cellH - 2);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const textX = contentX + Math.max(7, Math.round(12 * s));
        ctx.fillStyle = '#047857';
        ctx.font = `800 ${rowTitleFont}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.fillText(fg.code, textX, cy + cellH * 0.32);
        ctx.fillStyle = '#111827';
        ctx.font = `700 ${Math.max(7, Math.round(12.5 * s))}px "Space Grotesk", "Inter", system-ui, sans-serif`;
        ctx.fillText(fg.label, textX, cy + cellH * 0.49);
        ctx.fillStyle = '#4b5563';
        ctx.font = `600 ${rowSubFont}px "Inter", system-ui, sans-serif`;
        ctx.fillText(fg.sublabel, textX, cy + cellH * 0.65);
        const dotSize = Math.max(4, Math.round(12 * s));
        const dotGap = Math.max(1, Math.round(2 * s));
        fg.colors.forEach((hex, ci) => {
            ctx.fillStyle = hex;
            ctx.fillRect(textX + ci * (dotSize + dotGap), cy + cellH * 0.77, dotSize, dotSize);
        });
        visibleBgs.forEach((bgItem, localColIdx) => {
            const globalColIdx = colStart + localColIdx;
            const cx = originX + localColIdx * (cellW + gapX);
            const cellNum = rIdx * totalColsAll + globalColIdx + 1;
            const pal = getGreenVariants100Palette(rIdx, globalColIdx);
            const bg = enforcePassChannelFloor(pal.bgColor, pair, 216);
            const colsPinned = pal.colors.map((h) => enforcePassChannelFloor(h, pair, 216));
            const fullLayer = renderUniformBinaryLayer(virtualW, virtualH, options.texture, colsPinned, bg, bg);
            const baseData = fullLayer.getContext('2d').getImageData(cropX, cropY, swatchW, swatchH).data;
            // Embed Top word at topDepth% and Bottom word at bottomDepth% (Iso 0%, Hue 0%)
            const pass1 = renderComboSwatch(baseData, topMask, swatchW, swatchH, pair, topDepth, 0, 0, options.cmykPrintBoost, options.edgeDisruption, options.texture.seed);
            const pass2 = renderComboSwatch(pass1.data, botMask, swatchW, swatchH, pair, bottomDepth, 0, 0, options.cmykPrintBoost, options.edgeDisruption, options.texture.seed);
            sctx.putImageData(pass2, 0, 0);
            ctx.drawImage(swatchCanvas, cx, cy);
            const isAnchor = rIdx === 0 && globalColIdx === 0;
            ctx.strokeStyle = isAnchor ? '#059669' : '#d1d5db';
            ctx.lineWidth = Math.max(1, Math.round((isAnchor ? 2.2 : 1) * s));
            ctx.strokeRect(cx + 0.5, cy + 0.5, cellW - 1, cellH - 1);
            const ly = cy + swatchH;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(cx + 1, ly, cellW - 2, labelH - 1);
            ctx.fillStyle = '#d1d5db';
            ctx.fillRect(cx + 1, ly, cellW - 2, Math.max(1, Math.round(1 * s)));
            if (totalPages === 2) {
                // Wide single-line footer with bold cell ID, palette chips, AND hex codes!
                ctx.fillStyle = isAnchor ? '#047857' : '#111827';
                ctx.font = `800 ${cellIdFont}px "JetBrains Mono", ui-monospace, monospace`;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                const numStr = `#${String(cellNum).padStart(2, '0')}`;
                ctx.fillText(`${numStr} ${fg.code}·${bgItem.code}`, cx + Math.round(8 * s), ly + labelH * 0.54);
                const chipW = Math.max(4, Math.round(11 * s));
                const chipH = Math.max(5, Math.round(11 * s));
                const chipGap = Math.max(1, Math.round(2 * s));
                const allChips = [...colsPinned, bg];
                const stripTotalW = allChips.length * chipW + (allChips.length - 1) * chipGap;
                const stripX = cx + cellW - Math.round(8 * s) - stripTotalW;
                const stripY = ly + Math.round(labelH * 0.54 - chipH / 2);
                allChips.forEach((hex, ci) => {
                    ctx.fillStyle = hex;
                    ctx.fillRect(stripX + ci * (chipW + chipGap), stripY, chipW, chipH);
                    if (ci === allChips.length - 1) {
                        ctx.strokeStyle = '#6b7280';
                        ctx.lineWidth = Math.max(1, Math.round(0.9 * s));
                        ctx.strokeRect(stripX + ci * (chipW + chipGap), stripY, chipW, chipH);
                    }
                });
                ctx.fillStyle = '#4b5563';
                ctx.font = `600 ${cellHexFont}px "JetBrains Mono", ui-monospace, monospace`;
                ctx.textAlign = 'center';
                const midX = (cx + Math.round(115 * s) + stripX) / 2;
                ctx.fillText(`${colsPinned[0].toUpperCase()} ${colsPinned[2].toUpperCase()} bg${bg.slice(1).toUpperCase()}`, midX, ly + labelH * 0.54);
            }
            else {
                ctx.fillStyle = isAnchor ? '#047857' : '#111827';
                ctx.font = `800 ${cellIdFont}px "JetBrains Mono", ui-monospace, monospace`;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                const numStr = `#${String(cellNum).padStart(2, '0')}`;
                ctx.fillText(`${numStr} ${fg.code}·${bgItem.code}`, cx + Math.round(5 * s), ly + labelH * 0.34);
                // 6 foreground chips + 1 outlined bg chip on top-right
                const chipW = Math.max(3, Math.round(8.5 * s));
                const chipH = Math.max(4, Math.round(9 * s));
                const chipGap = Math.max(1, Math.round(1.5 * s));
                const allChips = [...colsPinned, bg];
                const stripTotalW = allChips.length * chipW + (allChips.length - 1) * chipGap;
                const stripX = cx + cellW - Math.round(5 * s) - stripTotalW;
                const stripY = ly + Math.round(labelH * 0.34 - chipH / 2);
                allChips.forEach((hex, ci) => {
                    ctx.fillStyle = hex;
                    ctx.fillRect(stripX + ci * (chipW + chipGap), stripY, chipW, chipH);
                    if (ci === allChips.length - 1) {
                        ctx.strokeStyle = '#6b7280';
                        ctx.lineWidth = Math.max(1, Math.round(0.8 * s));
                        ctx.strokeRect(stripX + ci * (chipW + chipGap), stripY, chipW, chipH);
                    }
                });
                ctx.fillStyle = '#4b5563';
                ctx.font = `600 ${cellHexFont}px "JetBrains Mono", ui-monospace, monospace`;
                ctx.textAlign = 'center';
                const hexNote = `${colsPinned[0].toUpperCase()} ${colsPinned[2].toUpperCase()} bg${bg.slice(1).toUpperCase()}`;
                ctx.fillText(hexNote, cx + cellW / 2, ly + labelH * 0.76);
            }
        });
    });
    return canvas;
}
/**
 * Renders one full-page calibration sheet:
 *  - '225-sweep' (default): 3 Iso-Lum (0,50,100%) × 3 Hue Stealth (0,50,100%) × 25 Depth (4..100% +4)
 *  - '216-matrix': classic 6 Depth × 6 Iso-Lum × 6 Hue Stealth super-blocks
 *  - 'blue-100-colors': 10×10 = 100 Light-Blue color combinations (Soft Periwinkle & lighter)
 *  - 'green-100-colors': 10×10 = 100 Light-Green color combinations (15% & 24% Depth)
 *  - 'green-dark-100-colors': 10×10 = 100 Darker-Green color combinations (Darkness Lift L→R, 15% & 24% Depth)
 *  - 'green-classic-100-colors': 10×10 = 100 Classic-DNA high-contrast Green combinations (G=236→146)
 *  - 'green-variants-100': 10×10 = 100 distinct Green color combinations (V1–V10 × B1–B10, G=216, 8% & 14% Depth)
 *  - 'green-variants-100-2x': 2-page 2x-font Green color variants (Page 1: B1–B5, Page 2: B6–B10, 18% & 24% Depth)
 */
export function renderCalibrationPageCanvas(pairId, options, renderScale = 1, pageIndex = 0) {
    if (options.layoutMode === 'blue-100-colors') {
        return renderBluePalette100PageCanvas(options, renderScale);
    }
    if (options.layoutMode === 'green-100-colors') {
        return renderGreenPalette100PageCanvas(options, renderScale);
    }
    if (options.layoutMode === 'green-dark-100-colors') {
        return renderGreenDarkPalette100PageCanvas(options, renderScale);
    }
    if (options.layoutMode === 'green-classic-100-colors') {
        return renderGreenClassic100PageCanvas(options, renderScale);
    }
    if (options.layoutMode === 'green-variants-100') {
        return renderGreenVariants100PageCanvas(options, renderScale, {
            topDepth: 8,
            bottomDepth: 14,
            totalPages: 1,
            fontMultiplier: 1,
        });
    }
    if (options.layoutMode === 'green-variants-100-2x') {
        return renderGreenVariants100PageCanvas(options, renderScale, {
            topDepth: 18,
            bottomDepth: 24,
            totalPages: 2,
            pageIndex,
            fontMultiplier: 2,
        });
    }
    if (options.layoutMode === '225-sweep') {
        return renderCalibration225PageCanvas(pairId, options, renderScale);
    }
    const pair = CHROMATIC_PAIRS[pairId];
    const depthSteps = getDepthStepsForPair(pairId, options.greenDepthPreset, options.customDepthSteps);
    const paletteId = getPaletteIdForPair(pairId, options.palettes);
    const targetMedium = options.cmykPrintBoost ? 'print' : 'screen';
    const paletteObj = pair.palettes.find((p) => p.id === paletteId) ?? pair.palettes[0];
    const effPpi = Math.max(72, Math.round(options.ppi * renderScale));
    const pageW = Math.round(options.widthIn * effPpi);
    const pageH = Math.round(options.heightIn * effPpi);
    const s = effPpi / 300; // Relative scale factor vs 300 PPI baseline
    const canvas = document.createElement('canvas');
    canvas.width = pageW;
    canvas.height = pageH;
    const ctx = canvas.getContext('2d');
    // Clean white paper background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageW, pageH);
    const margin = Math.max(12, Math.round(options.marginIn * effPpi));
    const contentX = margin;
    const contentW = pageW - margin * 2;
    // Compact single-line page header (maximizes space for the 216 test cells!)
    const headerH = Math.max(22, Math.round(44 * s));
    const headerY = margin;
    // Color swatch dot + crisp dark title
    const dotR = Math.max(4, Math.round(10 * s));
    ctx.fillStyle = pair.lensAColor;
    ctx.beginPath();
    ctx.arc(contentX + dotR, headerY + headerH * 0.45, dotR, 0, Math.PI * 2);
    ctx.fill();
    const titleFontPx = Math.max(10, Math.round(24 * s));
    ctx.fillStyle = '#111318';
    ctx.font = `800 ${titleFontPx}px "Space Grotesk", "Inter", system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const titleText = `${pair.name.toUpperCase()} — 216 CALIBRATION MATRIX`;
    ctx.fillText(titleText, contentX + dotR * 2 + Math.round(10 * s), headerY + headerH * 0.46);
    // Right-aligned concise legend & settings tag
    const metaFontPx = Math.max(8, Math.round(16 * s));
    ctx.fillStyle = '#374151';
    ctx.font = `600 ${metaFontPx}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textAlign = 'right';
    const boostTag = options.cmykPrintBoost ? 'PrintBoost:ON' : 'PrintBoost:OFF';
    const depthTag = pairId === 'green-magenta' || options.customDepthSteps
        ? `Depth: ${depthSteps.join(',')}%`
        : 'Depth: 0–100% (+20)';
    const legendText = `D, I, H (%)  |  ${depthTag}  |  "${options.word.trim() || 'Test'}"  |  ${paletteObj.name.split('(')[0].trim()}  |  ${boostTag}`;
    ctx.fillText(legendText, contentX + contentW, headerY + headerH * 0.46);
    // Hairline rule below page header
    ctx.fillStyle = '#d1d5db';
    ctx.fillRect(contentX, headerY + headerH - Math.max(1, Math.round(2 * s)), contentW, Math.max(1, Math.round(2 * s)));
    // 2 × 3 super-blocks (12 cols × 18 rows = 216 cells!)
    const gridTop = headerY + headerH + Math.max(4, Math.round(8 * s));
    const gridH = pageH - margin - gridTop;
    const superCols = 2;
    const superRows = 3;
    const superGapX = Math.max(6, Math.round(16 * s));
    const superGapY = Math.max(6, Math.round(16 * s));
    const blockW = Math.floor((contentW - superGapX * (superCols - 1)) / superCols);
    const blockH = Math.floor((gridH - superGapY * (superRows - 1)) / superRows);
    // Center slight integer rounding remainder evenly
    const gridStartX = contentX + Math.floor((contentW - (blockW * superCols + superGapX * (superCols - 1))) / 2);
    const gridStartY = gridTop + Math.floor((gridH - (blockH * superRows + superGapY * (superRows - 1))) / 2);
    const blockPad = Math.max(2, Math.round(3 * s));
    const blockHeadH = Math.max(11, Math.round(22 * s));
    const cellGap = Math.max(1, Math.round(2 * s));
    const innerW = blockW - blockPad * 2;
    const innerH = blockH - blockHeadH - blockPad * 2;
    const cellW = Math.floor((innerW - cellGap * 5) / 6);
    const cellH = Math.floor((innerH - cellGap * 5) / 6);
    const labelH = Math.max(11, Math.round(23 * s));
    const swatchW = Math.max(16, cellW);
    const swatchH = Math.max(16, cellH - labelH);
    // Precompute the controlled base camouflage tile & test-word alpha mask ONCE for all 216 cells!
    const basePixels = buildBaseSwatchPixels(pair, paletteId, options.texture, targetMedium, swatchW, swatchH, effPpi);
    const wordMask = buildWordMaskForSwatch(options.word, swatchW, swatchH);
    // Reusable scratch canvas for blitting each swatch ImageData cleanly
    const swatchCanvas = document.createElement('canvas');
    swatchCanvas.width = swatchW;
    swatchCanvas.height = swatchH;
    const sctx = swatchCanvas.getContext('2d');
    const blockHeadFontPx = Math.max(8, Math.round(15 * s));
    const cellLabelFontPx = Math.max(7, Math.round(16.5 * s));
    depthSteps.forEach((depthPct, blockIdx) => {
        const sCol = blockIdx % superCols;
        const sRow = Math.floor(blockIdx / superCols);
        const bx = gridStartX + sCol * (blockW + superGapX);
        const by = gridStartY + sRow * (blockH + superGapY);
        // Subtle crisp frame around each Secret Depth super-block
        ctx.strokeStyle = '#9ca3af';
        ctx.lineWidth = Math.max(1, Math.round(1.5 * s));
        ctx.strokeRect(bx + 0.5, by + 0.5, blockW - 1, blockH - 1);
        // Compact super-block title bar
        ctx.fillStyle = '#f3f4f6';
        ctx.fillRect(bx + 1, by + 1, blockW - 2, blockHeadH - 1);
        // Left accent tab inside block header
        ctx.fillStyle = pair.lensAColor;
        ctx.fillRect(bx + 1, by + 1, Math.max(3, Math.round(6 * s)), blockHeadH - 1);
        ctx.fillStyle = '#111827';
        ctx.font = `800 ${blockHeadFontPx}px "Space Grotesk", "Inter", system-ui, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const effDepthPct = options.cmykPrintBoost
            ? Math.round(Math.min(0.95, (depthPct / 100) * 1.15 + 0.05) * 100)
            : depthPct;
        const depthHeading = options.cmykPrintBoost
            ? `DEPTH ${depthPct}% (eff ${effDepthPct}%)`
            : `DEPTH ${depthPct}%`;
        ctx.fillText(depthHeading, bx + Math.max(7, Math.round(14 * s)), by + blockHeadH * 0.54);
        ctx.fillStyle = '#4b5563';
        ctx.font = `600 ${Math.max(7, Math.round(12.5 * s))}px "JetBrains Mono", ui-monospace, monospace`;
        ctx.textAlign = 'right';
        ctx.fillText('Rows: Iso 0→100 • Cols: Hue 0→100', bx + blockW - Math.max(4, Math.round(8 * s)), by + blockHeadH * 0.54);
        const cellsOriginX = bx + blockPad + Math.floor((innerW - (cellW * 6 + cellGap * 5)) / 2);
        const cellsOriginY = by + blockHeadH + blockPad + Math.floor((innerH - (cellH * 6 + cellGap * 5)) / 2);
        CALIBRATION_STEPS.forEach((isoPct, rIdx) => {
            CALIBRATION_STEPS.forEach((huePct, cIdx) => {
                const cx = cellsOriginX + cIdx * (cellW + cellGap);
                const cy = cellsOriginY + rIdx * (cellH + cellGap);
                const imgData = renderComboSwatch(basePixels, wordMask, swatchW, swatchH, pair, depthPct, isoPct, huePct, options.cmykPrintBoost, options.edgeDisruption, options.texture.seed);
                sctx.putImageData(imgData, 0, 0);
                ctx.drawImage(swatchCanvas, cx, cy);
                // Crisp white footer band with exact (D, I, H) combination comment
                const ly = cy + swatchH;
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(cx, ly, cellW, labelH);
                // Subtle separator line between swatch and label
                ctx.fillStyle = '#d1d5db';
                ctx.fillRect(cx, ly, cellW, Math.max(1, Math.round(1 * s)));
                ctx.fillStyle = '#111827';
                ctx.font = `700 ${cellLabelFontPx}px "JetBrains Mono", ui-monospace, monospace`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(`${depthPct}, ${isoPct}, ${huePct}`, cx + cellW / 2, ly + labelH * 0.56);
            });
        });
    });
    return canvas;
}
function colorSlug(pairId) {
    return pairId === 'red-cyan' ? 'red' : pairId === 'green-magenta' ? 'green' : 'blue';
}
function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}
/**
 * Exports a single color's 216-combination calibration sheet as a print-ready PNG with embedded PPI metadata.
 */
export async function exportCalibrationPagePNG(pairId, options, pageIndex = 0) {
    const canvas = renderCalibrationPageCanvas(pairId, options, 1, pageIndex);
    const blob = await canvasToPngBlobWithPpi(canvas, options.ppi);
    const boostSlug = options.cmykPrintBoost ? 'printboost' : 'raw';
    if (options.layoutMode === 'blue-100-colors') {
        const filename = `chromaveil-calibration-blue-100-light-colors-${boostSlug}-${Math.round(options.ppi)}ppi.png`;
        triggerDownload(blob, filename);
        return { filename, widthPx: canvas.width, heightPx: canvas.height };
    }
    if (options.layoutMode === 'green-100-colors') {
        const filename = `chromaveil-calibration-green-100-light-colors-${boostSlug}-${Math.round(options.ppi)}ppi.png`;
        triggerDownload(blob, filename);
        return { filename, widthPx: canvas.width, heightPx: canvas.height };
    }
    if (options.layoutMode === 'green-dark-100-colors') {
        const filename = `chromaveil-calibration-green-100-dark-colors-${boostSlug}-${Math.round(options.ppi)}ppi.png`;
        triggerDownload(blob, filename);
        return { filename, widthPx: canvas.width, heightPx: canvas.height };
    }
    if (options.layoutMode === 'green-classic-100-colors') {
        const filename = `chromaveil-calibration-green-100-classic-variants-${boostSlug}-${Math.round(options.ppi)}ppi.png`;
        triggerDownload(blob, filename);
        return { filename, widthPx: canvas.width, heightPx: canvas.height };
    }
    if (options.layoutMode === 'green-variants-100') {
        const filename = `chromaveil-calibration-green-100-variants-8-14-${boostSlug}-${Math.round(options.ppi)}ppi.png`;
        triggerDownload(blob, filename);
        return { filename, widthPx: canvas.width, heightPx: canvas.height };
    }
    if (options.layoutMode === 'green-variants-100-2x') {
        const pgTag = pageIndex === 0 ? 'page1-b1-b5' : 'page2-b6-b10';
        const filename = `chromaveil-calibration-green-100-variants-18-24-2x-${pgTag}-${boostSlug}-${Math.round(options.ppi)}ppi.png`;
        triggerDownload(blob, filename);
        return { filename, widthPx: canvas.width, heightPx: canvas.height };
    }
    const countSlug = options.layoutMode === '225-sweep' ? '225' : '216';
    const rangeSlug = options.layoutMode === '216-matrix' && pairId === 'green-magenta'
        ? `-${options.greenDepthPreset}`
        : '';
    const filename = `chromaveil-calibration-${colorSlug(pairId)}${rangeSlug}-${countSlug}-${boostSlug}-${Math.round(options.ppi)}ppi.png`;
    triggerDownload(blob, filename);
    return { filename, widthPx: canvas.width, heightPx: canvas.height };
}
/**
 * Exports all 3 color pages (Red, Green, Blue) as separate print-ready PNGs with embedded PPI metadata.
 */
export async function exportAllCalibrationPNGs(options) {
    if (options.layoutMode === 'blue-100-colors') {
        const res = await exportCalibrationPagePNG('blue-yellow', options);
        return [res.filename];
    }
    if (options.layoutMode === 'green-variants-100-2x') {
        const res1 = await exportCalibrationPagePNG('green-magenta', options, 0);
        await new Promise((r) => window.setTimeout(r, 180));
        const res2 = await exportCalibrationPagePNG('green-magenta', options, 1);
        return [res1.filename, res2.filename];
    }
    if (options.layoutMode === 'green-100-colors' ||
        options.layoutMode === 'green-dark-100-colors' ||
        options.layoutMode === 'green-classic-100-colors' ||
        options.layoutMode === 'green-variants-100') {
        const res = await exportCalibrationPagePNG('green-magenta', options);
        return [res.filename];
    }
    const pairs = ['red-cyan', 'green-magenta', 'blue-yellow'];
    const names = [];
    for (const pid of pairs) {
        const res = await exportCalibrationPagePNG(pid, options);
        names.push(res.filename);
        // Tiny pause so browsers don't coalesce sequential downloads
        await new Promise((r) => window.setTimeout(r, 180));
    }
    return names;
}
/**
 * Opens a clean US Letter print sheet (3 pages for Red/Green/Blue, or 1 page for Blue/Green 100 Light Colors)
 * ready for direct printing or Save as PDF via the browser's Print dialog!
 */
export async function printAllThreeCalibrationPages(options) {
    const dataUrls = [];
    if (options.layoutMode === 'green-variants-100-2x') {
        dataUrls.push(renderCalibrationPageCanvas('green-magenta', options, 1, 0).toDataURL('image/png'));
        dataUrls.push(renderCalibrationPageCanvas('green-magenta', options, 1, 1).toDataURL('image/png'));
    }
    else {
        const pairs = options.layoutMode === 'blue-100-colors'
            ? ['blue-yellow']
            : options.layoutMode === 'green-100-colors' ||
                options.layoutMode === 'green-dark-100-colors' ||
                options.layoutMode === 'green-classic-100-colors' ||
                options.layoutMode === 'green-variants-100'
                ? ['green-magenta']
                : ['red-cyan', 'green-magenta', 'blue-yellow'];
        for (const pid of pairs) {
            const canvas = renderCalibrationPageCanvas(pid, options, 1);
            dataUrls.push(canvas.toDataURL('image/png'));
        }
    }
    const win = window.open('', '_blank', 'width=960,height=1100');
    if (!win) {
        throw new Error('Popup blocked — allow popups or use Download PNG instead.');
    }
    const imgsHtml = dataUrls
        .map((src, idx) => `<div class="sheet"><img src="${src}" alt="Calibration Page ${idx + 1}" /></div>`)
        .join('\n');
    const docTitle = options.layoutMode === 'blue-100-colors'
        ? 'ChromaVeil Blue 100 Light-Color Calibration Sheet'
        : options.layoutMode === 'green-100-colors'
            ? 'ChromaVeil Green 100 Light-Color Calibration Sheet'
            : options.layoutMode === 'green-dark-100-colors'
                ? 'ChromaVeil Green 100 Darker-Green Calibration Sheet'
                : options.layoutMode === 'green-classic-100-colors'
                    ? 'ChromaVeil Green 100 Classic-DNA Calibration Sheet'
                    : options.layoutMode === 'green-variants-100'
                        ? 'ChromaVeil Green 100 Color Variants (8% / 14% Stealth)'
                        : options.layoutMode === 'green-variants-100-2x'
                            ? 'ChromaVeil Green 100 Color Variants 2× (18% / 24% Stealth — 2 Pages)'
                            : `ChromaVeil ${options.layoutMode === '225-sweep' ? '225' : '216'} Calibration Sheets (Red / Green / Blue)`;
    win.document.open();
    win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${docTitle}</title>
  <style>
    @page { size: ${options.widthIn}in ${options.heightIn}in; margin: 0; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #111318; display: flex; flex-direction: column; align-items: center; gap: 18px; padding: 18px; }
    .sheet { width: ${options.widthIn}in; height: ${options.heightIn}in; background: #ffffff; page-break-after: always; break-after: page; overflow: hidden; box-shadow: 0 12px 36px rgba(0,0,0,0.5); }
    .sheet:last-child { page-break-after: auto; break-after: auto; }
    .sheet img { display: block; width: 100%; height: 100%; object-fit: contain; }
    @media print {
      body { background: #ffffff; gap: 0; padding: 0; display: block; }
      .sheet { box-shadow: none; }
    }
  </style>
</head>
<body>
  ${imgsHtml}
  <script>
    window.onload = function() { setTimeout(function() { window.print(); }, 250); };
  </script>
</body>
</html>`);
    win.document.close();
}
