export function hexToRgb(hex) {
    const clean = hex.replace('#', '').trim();
    const full = clean.length === 3
        ? clean
            .split('')
            .map((c) => c + c)
            .join('')
        : clean;
    const num = parseInt(full, 16);
    return {
        r: (num >> 16) & 255,
        g: (num >> 8) & 255,
        b: num & 255,
    };
}
export function rgbToHex({ r, g, b }) {
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    return ('#' +
        [clamp(r), clamp(g), clamp(b)]
            .map((v) => v.toString(16).padStart(2, '0'))
            .join(''));
}
/**
 * Pins any camouflage color to the pair's exact optical pass-channel ceiling
 * (R=255 for Red/Cyan, G=216 for Green/Magenta, B=255 for Blue/Yellow)
 * so that 100% of camouflage colors vanish to a spotless flat field under the decoder lens!
 */
export function enforcePassChannelFloor(hex, pair, floor) {
    const target = floor ?? pair.passCeiling;
    const rgb = hexToRgb(hex);
    const arr = [rgb.r, rgb.g, rgb.b];
    arr[pair.passIndex] = target;
    return rgbToHex({ r: arr[0], g: arr[1], b: arr[2] });
}
/**
 * Full Tri-Pair Chromatic Registry:
 *  - Red / Cyan       (Pass R: 29.9% luminance weight)
 *  - Green / Magenta  (Pass G: 58.7% luminance weight — peak eye sensitivity, gentler depth + stronger iso-comp)
 *  - Blue / Yellow    (Pass B: 11.4% luminance weight — ultra-stealthy naked eye, bold depth for crisp blue reveal)
 *
 * Notice all 3 pairs share the exact same 6 palette-slot order so switching pairs preserves the aesthetic mood!
 */
export const CHROMATIC_PAIRS = {
    'red-cyan': {
        id: 'red-cyan',
        name: 'Red / Cyan',
        shortLabel: 'Red / Cyan',
        enabled: true,
        description: 'Red filter transmits R (hiding Red, Orange, Yellow, Pink & White) and blocks G+B (revealing Cyan, Teal & Sky-Blue secrets as dark strokes).',
        opticsTip: 'Red carries 29.9% of perceived brightness — balanced stealth & crisp contrast at 35–55% depth.',
        printTip: 'Pure Magenta + Yellow (vermilion, orange, gold) avoids K/C toner contamination so reds vanish under real red cellophane.',
        lensAName: 'Red Filter',
        lensAShort: 'Red Acrylic',
        lensBName: 'Cyan Filter',
        lensBShort: 'Cyan Lens',
        lensAColor: '#ff3333',
        lensBColor: '#00e5ff',
        passChannelChar: 'R',
        blockChannelLabel: 'G+B',
        secretInkName: 'Cyan',
        passIndex: 0,
        blockIndices: [1, 2],
        passCeiling: 255,
        recommendedStrength: 0.42,
        recommendedIsoComp: 0.45,
        recommendedHueStealth: 0.0,
        isoBoostWeights: [0.78, 0.22],
        acrylicFilterTint: [1.0, 0.055, 0.04],
        printBlockFloors: [34, 24],
        clarityTargetDelta: 148,
        badgeDefaultHeadline: 'Red',
        badgeDefaultSubline: 'Reveal',
        printInstructionText: 'VIEW THROUGH A RED DECODER LENS TO REVEAL THE HIDDEN MESSAGE',
        palettes: [
            {
                id: 'classic-decoder',
                name: 'Classic Decoder (Red / Yellow / Orange)',
                colors: ['#ff2a1f', '#ff5a26', '#ff8c2b', '#ffd426', '#fff252', '#ff4747'],
                bgColor: '#ffffff',
            },
            {
                id: 'scribble-duo',
                name: 'Crimson & Hot Pink (Scribble)',
                colors: ['#ff1733', '#ff2e63', '#ff4d88', '#ff6333', '#ff1f4c', '#ff7a5c'],
                bgColor: '#ffffff',
            },
            {
                id: 'pure-core',
                name: 'Pure Vermilion & Coral',
                colors: ['#ff241c', '#ff3b2e', '#ff5247', '#ff1a1a', '#ff6b52'],
                bgColor: '#ffffff',
            },
            {
                id: 'confetti-pop',
                name: 'Confetti Sunset (High Chaos)',
                colors: ['#ff1f2d', '#ff6b1a', '#ffd91a', '#ff3399', '#ff9e3d', '#ff4757'],
                bgColor: '#ffffff',
            },
            {
                id: 'pastel-light',
                name: 'Soft Coral & Gold (Light Paper)',
                colors: ['#ff6e59', '#ff9466', '#ffbc59', '#ffea66', '#ff7aa8', '#ff574d'],
                bgColor: '#ffffff',
            },
            {
                id: 'monochrome',
                name: 'Monochrome Ruby Red',
                colors: ['#ff1414', '#ff2929', '#ff4242', '#ff0a18', '#ff5c5c'],
                bgColor: '#ffffff',
            },
        ],
        printSafePalette: {
            id: 'print-safe',
            name: 'CMYK Print-Verified Warm',
            colors: ['#ff3b1f', '#ff6e26', '#ffb81c', '#ffe824', '#ff5247', '#ff8c42'],
            bgColor: '#ffffff',
        },
        darkSecretColors: ['#ff1c1c', '#ff6a00', '#ffbe00', '#ff3b7f', '#ff4524'],
        darkDecoyColors: ['#00c84b', '#0f8cff', '#00d2dc', '#1b5eff', '#00a878', '#226ce0'],
    },
    'green-magenta': {
        id: 'green-magenta',
        name: 'Green / Magenta',
        shortLabel: 'Green / Magenta',
        enabled: true,
        description: 'Green filter transmits G (hiding Blue-Green, Teal, Cerulean, Periwinkle & Whisper-Orchid all locked at G=216) and reveals darkened-G secrets cleanly.',
        opticsTip: 'Green carries 58.7% of brightness. Locking all camouflage (Blue-Green, Teal, Ocean Blue, Periwinkle & Whisper-Blush) at G=216 lets the camouflage share the EXACT same hue & brightness range as the secret — while vanishing 100% flat under a Green lens!',
        printTip: 'Pure Cyan + Yellow inks (blue-green, turquoise, aqua, mint) with light magenta-free tints keep green reflectance flat under physical green cellophane.',
        lensAName: 'Green Filter',
        lensAShort: 'Green Acrylic',
        lensBName: 'Magenta Filter',
        lensBShort: 'Magenta Lens',
        lensAColor: '#00e68a',
        lensBColor: '#ff2ad4',
        passChannelChar: 'G',
        blockChannelLabel: 'R+B',
        secretInkName: 'Magenta',
        passIndex: 1,
        blockIndices: [2, 0], // Blue first, Red second — keeps iso-comp cool ocean-blue instead of neon pink!
        passCeiling: 216,
        recommendedStrength: 0.30,
        recommendedIsoComp: 0.85,
        recommendedHueStealth: 0.85,
        isoBoostWeights: [0.95, 0.05],
        acrylicFilterTint: [0.04, 1.0, 0.08],
        printBlockFloors: [22, 24],
        clarityTargetDelta: 80,
        badgeDefaultHeadline: 'Green',
        badgeDefaultSubline: 'Reveal',
        printInstructionText: 'VIEW THROUGH A GREEN DECODER LENS TO REVEAL THE HIDDEN MESSAGE',
        palettes: [
            {
                id: 'classic-decoder',
                name: 'Classic Emerald, Lime & Gold (G=216)',
                // ALL colors + bgColor locked at EXACT G = 216 (0xd8) -> 100% invisible to Green filter!
                colors: ['#08d838', '#68d81a', '#c8d81a', '#00d89e', '#00d8eb'],
                bgColor: '#d4d8d4',
            },
            {
                id: 'monochrome',
                name: 'Blue-Green & Ocean Teal (Max Stealth)',
                colors: ['#00d88c', '#00d8be', '#00d8ee', '#1ad8ff', '#5cd8ff', '#00d864'],
                bgColor: '#c8d8de',
            },
            {
                id: 'scribble-duo',
                name: 'Deep Blue-Green & Cerulean Coils',
                colors: ['#00d884', '#00d8b8', '#00d8e6', '#24d8ff', '#6ed8ff', '#00d89e'],
                bgColor: '#cad8de',
            },
            {
                id: 'pure-core',
                name: 'Pure Blue-Green & Seafoam',
                colors: ['#00d878', '#00d8a4', '#00d8d4', '#14d8ff', '#4cd8ff'],
                bgColor: '#c8d8dc',
            },
            {
                id: 'confetti-pop',
                name: 'Lagoon Teal, Cyan & Seafoam Confetti',
                colors: ['#00d886', '#00d8c8', '#00d8ff', '#5ad8ff', '#00d854', '#26d8d4'],
                bgColor: '#cad8de',
            },
            {
                id: 'pastel-light',
                name: 'Soft Seafoam & Ice Aqua (Light Paper)',
                colors: ['#4cd8b0', '#4cd8dc', '#78d8ff', '#9cd8ff', '#62d896', '#38d8ea'],
                bgColor: '#d0d8e0',
            },
        ],
        printSafePalette: {
            id: 'gm-print-safe',
            name: 'CMYK Print-Verified Blue-Green',
            colors: ['#1cd898', '#1cd8cc', '#24d8ff', '#6cd8ff', '#26d870', '#aad8ff'],
            bgColor: '#ccd8de',
        },
        darkSecretColors: ['#00ff99', '#00ffdd', '#00ff44', '#6eff00', '#00f0ff'],
        darkDecoyColors: ['#ff00c8', '#ff143c', '#9d14ff', '#2b3dff', '#e6007a', '#c41cff'],
    },
    'blue-yellow': {
        id: 'blue-yellow',
        name: 'Blue / Yellow',
        shortLabel: 'Blue / Yellow',
        enabled: true,
        description: 'Blue filter transmits B (hiding Cobalt, Sky Cyan, Violet, Orchid & Magenta) and blocks R+G (revealing sunny Yellow, Gold & Amber secrets as jet-black strokes).',
        opticsTip: 'Blue carries only 11.4% of perceived brightness — the ultimate stealth illusion! You can safely push depth to 65–82% for jet-black blue-lens clarity while naked-eye brightness barely shifts.',
        printTip: 'Pure Yellow secret ink (100% Y) is the cleanest CMYK absorber on paper! Pair with bright Cyan + Light Magenta camouflage (sky blue, violet, periwinkle) avoiding dark K-heavy navy.',
        lensAName: 'Blue Filter',
        lensAShort: 'Blue Acrylic',
        lensBName: 'Yellow Filter',
        lensBShort: 'Yellow Lens',
        lensAColor: '#3b7bff',
        lensBColor: '#ffd91a',
        passChannelChar: 'B',
        blockChannelLabel: 'R+G',
        secretInkName: 'Yellow',
        passIndex: 2,
        blockIndices: [0, 1],
        passCeiling: 255,
        recommendedStrength: 0.56,
        recommendedIsoComp: 0.52,
        recommendedHueStealth: 0.08,
        isoBoostWeights: [0.30, 0.70],
        // Sapphire acrylic tint keeps human S-cone / M-cone legibility crisp on LCD/OLED screens
        acrylicFilterTint: [0.08, 0.24, 1.0],
        printBlockFloors: [24, 34],
        clarityTargetDelta: 150,
        badgeDefaultHeadline: 'Blue',
        badgeDefaultSubline: 'Reveal',
        printInstructionText: 'VIEW THROUGH A BLUE DECODER LENS TO REVEAL THE HIDDEN MESSAGE',
        palettes: [
            {
                id: 'classic-decoder',
                name: 'Classic Cobalt / Cyan / Violet',
                colors: ['#1a45ff', '#009dff', '#00e5ff', '#7c2eff', '#d42eff', '#4d73ff'],
                bgColor: '#ffffff',
            },
            {
                id: 'scribble-duo',
                name: 'Electric Indigo & Orchid (Scribble)',
                colors: ['#243dff', '#6e2bff', '#c42bff', '#ff2ee6', '#00aaff', '#4c66ff'],
                bgColor: '#ffffff',
            },
            {
                id: 'pure-core',
                name: 'Pure Sapphire & Sky',
                colors: ['#1a4dff', '#3366ff', '#4d82ff', '#0d3bff', '#6699ff'],
                bgColor: '#ffffff',
            },
            {
                id: 'confetti-pop',
                name: 'Ultraviolet & Aqua Confetti',
                colors: ['#1f4cff', '#00d4ff', '#9c2bff', '#ff26e2', '#2684ff', '#6640ff'],
                bgColor: '#ffffff',
            },
            {
                id: 'pastel-light',
                name: 'Soft Periwinkle & Lilac (Light Paper)',
                colors: ['#5c7aff', '#5cc8ff', '#a86bff', '#e07aff', '#7599ff', '#5ce6ff'],
                bgColor: '#ffffff',
            },
            {
                id: 'monochrome',
                name: 'Monochrome Electric Cobalt',
                colors: ['#1440ff', '#2b55ff', '#456dff', '#0833ff', '#6185ff'],
                bgColor: '#ffffff',
            },
            {
                id: 'mint-sky-aqua',
                name: 'Mint-Sky & Cool Aqua (F8·L1 Print)',
                colors: ['#66f5ff', '#7debff', '#78bcff', '#8fccff', '#5ce4ff', '#99dcff'],
                bgColor: '#ffffff',
            },
        ],
        printSafePalette: {
            id: 'by-print-safe',
            name: 'CMYK Print-Verified Blue',
            colors: ['#2b66ff', '#1fc2ff', '#944dff', '#de4dff', '#4d88ff', '#1ae0ff'],
            bgColor: '#ffffff',
        },
        darkSecretColors: ['#2b68ff', '#00d4ff', '#943bff', '#ff2eff', '#6e8bff'],
        darkDecoyColors: ['#ffe600', '#ff8400', '#ff2400', '#8ce000', '#ffb800', '#e65500'],
    },
};
export const CHROMATIC_PAIR_LIST = [
    CHROMATIC_PAIRS['red-cyan'],
    CHROMATIC_PAIRS['green-magenta'],
    CHROMATIC_PAIRS['blue-yellow'],
];
export function getActivePalette(pair, paletteId, targetMedium) {
    const found = pair.palettes.find((p) => p.id === paletteId) ?? pair.palettes[0];
    if (targetMedium === 'print') {
        const [floor0, floor1] = pair.printBlockFloors;
        return {
            ...found,
            bgColor: enforcePassChannelFloor(found.bgColor, pair),
            colors: found.colors.map((hex) => {
                const rgb = hexToRgb(hex);
                const arr = [rgb.r, rgb.g, rgb.b];
                arr[pair.passIndex] = pair.passCeiling;
                const [b0, b1] = pair.blockIndices;
                arr[b0] = Math.max(arr[b0], floor0);
                arr[b1] = Math.max(arr[b1], floor1);
                return rgbToHex({ r: arr[0], g: arr[1], b: arr[2] });
            }),
        };
    }
    return found;
}
