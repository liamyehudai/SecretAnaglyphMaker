import { CHROMATIC_PAIRS } from './colorSystems.js';
/**
 * Intelligently re-calibrates a StudioProject when switching between Red/Cyan,
 * Green/Magenta, and Blue/Yellow — scaling secret depth & iso-luminance compensation
 * to each channel's human-eye luminance weight (R=0.299, G=0.587, B=0.114).
 */
export function adaptProjectToPair(project, nextPairId) {
    const prevPair = CHROMATIC_PAIRS[project.optics.pairId];
    const nextPair = CHROMATIC_PAIRS[nextPairId];
    if (prevPair.id === nextPair.id)
        return project;
    const next = structuredClone(project);
    next.optics.pairId = nextPairId;
    // Preserve relative user adjustment ratio around the pair's optimal default strength!
    const relStrength = project.optics.strength / Math.max(0.1, prevPair.recommendedStrength);
    next.optics.strength = Number(Math.max(0.01, Math.min(1.0, nextPair.recommendedStrength * relStrength)).toFixed(2));
    // Smoothly nudge iso-luminance compensation & opponent hue stealth towards target pair's sweet spot
    const relIso = project.optics.isoLuminanceComp - prevPair.recommendedIsoComp;
    next.optics.isoLuminanceComp = Number(Math.max(0, Math.min(1, nextPair.recommendedIsoComp + relIso * 0.6)).toFixed(2));
    next.optics.hueStealth = nextPair.recommendedHueStealth;
    // Map palette seamlessly by matching slot id (fallback to first)
    if (!nextPair.palettes.some((p) => p.id === next.camouflage.paletteId)) {
        next.camouflage.paletteId = nextPair.palettes[0].id;
    }
    // Update default badge headline if it still matches the previous pair's default
    if (next.camouflage.badgeHeadline.trim().toLowerCase() ===
        prevPair.badgeDefaultHeadline.toLowerCase()) {
        next.camouflage.badgeHeadline = nextPair.badgeDefaultHeadline;
    }
    // Update default pair-named cipher sample text if untouched
    const prevRevealPhrase = `${prevPair.badgeDefaultHeadline.toUpperCase()} REVEAL`;
    const nextRevealPhrase = `${nextPair.badgeDefaultHeadline.toUpperCase()} REVEAL`;
    if (next.secret.text.text.includes(prevRevealPhrase)) {
        next.secret.text.text = next.secret.text.text.replace(prevRevealPhrase, nextRevealPhrase);
    }
    if (next.camouflage.decoyText.includes(prevRevealPhrase)) {
        next.camouflage.decoyText = next.camouflage.decoyText.replace(prevRevealPhrase, nextRevealPhrase);
    }
    const prevUnder = `UNDER ${prevPair.badgeDefaultHeadline.toUpperCase()}!`;
    const nextUnder = `UNDER ${nextPair.badgeDefaultHeadline.toUpperCase()}!`;
    if (next.secret.text.text.includes(prevUnder)) {
        next.secret.text.text = next.secret.text.text.replace(prevUnder, nextUnder);
    }
    // Update default dual-layer clue label if untouched
    if (next.secret.dualLayer.text.trim().toUpperCase() ===
        `${prevPair.secretInkName.toUpperCase()} LENS CLUE`) {
        next.secret.dualLayer.text = `${nextPair.secretInkName.toUpperCase()} LENS CLUE`;
    }
    return next;
}
export function createBaseProject() {
    return {
        secret: {
            text: {
                enabled: true,
                text: "73° 19' 51.41\" N;\n44° 28' 39.90\" W\n30° 49' 49.81\" N;\n0° 35' 12.39\" W",
                fontFamily: '"Playfair Display", Georgia, serif',
                fontSize: 64,
                fontWeight: 600,
                italic: true,
                outlineOnly: false,
                outlineWidth: 3,
                lineHeight: 1.32,
                letterSpacing: 1.5,
                align: 'center',
                offsetX: 0,
                offsetY: 0,
                rotation: 0,
            },
            image: {
                enabled: false,
                dataUrl: null,
                fileName: null,
                processMode: 'edge-art',
                scale: 1,
                offsetX: 0,
                offsetY: 0,
                rotation: 0,
                contrast: 1.25,
                brightness: 0,
                threshold: 135,
                invert: false,
            },
            stamp: {
                id: 'none',
                scale: 1,
                offsetX: 0,
                offsetY: 0,
                strokeOnly: true,
            },
            drawingEnabled: false,
            dualLayer: {
                enabled: false,
                text: 'CYAN LENS CLUE',
                fontSize: 64,
                strength: 0.42,
            },
        },
        camouflage: {
            engine: 'binary-mosaic',
            paletteId: 'classic-decoder',
            seed: 4219,
            density: 0.68,
            scale: 1.0,
            strokeWidth: 2.8,
            chaos: 0.35,
            matrixCharset: 'binary',
            matrixCustomChars: '♥♣♠♦﹩𓃟꩜∞֍✺aG',
            decoyText: 'TOP SECRET ',
            decoyFontStyle: 'mixed',
            decoyOverlapStyle: 'interleaved',
            tileMotif: 'maze',
            customLogoUrl: null,
            badgeHeadline: 'Red',
            badgeSubline: 'Reveal',
            darkGridCols: 18,
            darkGridRows: 4,
            darkUseImageMosaic: false,
            shapeMask: 'rectangle',
            maskMargin: 0,
            outerBgColor: '#f5f5f4',
        },
        optics: {
            pairId: 'red-cyan',
            blendScience: 'channel-multiply',
            strength: 0.42,
            isoLuminanceComp: 0.45,
            hueStealth: 0.0,
            edgeDisruption: 0.2,
            targetMedium: 'screen',
            canvasWidth: 860,
            canvasHeight: 680,
        },
    };
}
export const STUDIO_PRESETS = [
    {
        id: 'binary-coordinates',
        name: 'Binary Coordinates',
        inspiredBy: 'Example 1',
        tagline: 'Pixel confetti + 0/1 matrix with whisper-subtle R-channel stealth',
        accentColor: '#ff3b2e',
        project: createBaseProject(),
    },
    {
        id: 'tangled-scribble',
        name: 'Tangled Scribble',
        inspiredBy: 'Example 4',
        tagline: 'Dense crimson & hot-pink overlapping pen coils hiding bold copy',
        accentColor: '#ff2e63',
        project: {
            ...createBaseProject(),
            secret: {
                ...createBaseProject().secret,
                text: {
                    ...createBaseProject().secret.text,
                    text: 'PERSONALISED\nWITH\nYOUR\nOWN\nHIDDEN\nMESSAGE',
                    fontFamily: '"Space Grotesk", sans-serif',
                    fontSize: 56,
                    fontWeight: 700,
                    italic: false,
                    lineHeight: 1.42,
                    letterSpacing: 6,
                },
            },
            camouflage: {
                ...createBaseProject().camouflage,
                engine: 'tangled-scribble',
                paletteId: 'scribble-duo',
                seed: 7812,
                density: 0.78,
                scale: 0.95,
                strokeWidth: 2.8,
                chaos: 0.65,
                shapeMask: 'rounded-card',
                maskMargin: 0.03,
            },
            optics: {
                ...createBaseProject().optics,
                blendScience: 'channel-multiply',
                strength: 0.46,
                isoLuminanceComp: 0.55,
                edgeDisruption: 0.28,
                canvasWidth: 680,
                canvasHeight: 880,
            },
        },
    },
    {
        id: 'speech-spirograph',
        name: 'Speech Bubble Web',
        inspiredBy: 'Example 5',
        tagline: 'Spirograph rosette web clipped to an organic speech bubble mask',
        accentColor: '#ff4238',
        project: {
            ...createBaseProject(),
            secret: {
                ...createBaseProject().secret,
                text: {
                    ...createBaseProject().secret.text,
                    text: 'YOU FOUND\nTHE SECRET\nWHISPER!',
                    fontFamily: '"Space Grotesk", sans-serif',
                    fontSize: 66,
                    fontWeight: 800,
                    italic: false,
                    lineHeight: 1.24,
                    letterSpacing: 2,
                    offsetY: -0.04,
                },
            },
            camouflage: {
                ...createBaseProject().camouflage,
                engine: 'spirograph-arcs',
                paletteId: 'pure-core',
                seed: 3109,
                density: 0.78,
                scale: 0.92,
                strokeWidth: 3.1,
                chaos: 0.42,
                shapeMask: 'speech-bubble',
                maskMargin: 0.04,
                outerBgColor: '#f3f3f1',
            },
            optics: {
                ...createBaseProject().optics,
                blendScience: 'ink-weave',
                strength: 0.36,
                isoLuminanceComp: 0.62,
                edgeDisruption: 0.28,
                canvasWidth: 760,
                canvasHeight: 760,
            },
        },
    },
    {
        id: 'maze-postcard',
        name: 'Maze Postcard + Map',
        inspiredBy: 'Example 3',
        tagline: 'Repeating labyrinth tiles & pixel noise hiding artwork + copy',
        accentColor: '#ff5e24',
        project: {
            ...createBaseProject(),
            secret: {
                ...createBaseProject().secret,
                text: {
                    ...createBaseProject().secret.text,
                    text: 'DID YOU KNOW?\nHIDDEN MAPS & PHOTOS\nAPPEAR UNDER RED!',
                    fontFamily: '"Space Grotesk", sans-serif',
                    fontSize: 32,
                    fontWeight: 700,
                    italic: false,
                    align: 'left',
                    offsetX: -0.02,
                    offsetY: 0.2,
                    lineHeight: 1.48,
                    letterSpacing: 0.8,
                },
                stamp: {
                    id: 'australia-map',
                    scale: 0.86,
                    offsetX: 0.21,
                    offsetY: -0.1,
                    strokeOnly: true,
                },
            },
            camouflage: {
                ...createBaseProject().camouflage,
                engine: 'logo-mosaic',
                paletteId: 'confetti-pop',
                seed: 5520,
                density: 0.78,
                scale: 1.0,
                tileMotif: 'maze',
            },
            optics: {
                ...createBaseProject().optics,
                blendScience: 'channel-multiply',
                strength: 0.36,
                isoLuminanceComp: 0.52,
                edgeDisruption: 0.22,
                canvasWidth: 920,
                canvasHeight: 660,
            },
        },
    },
    {
        id: 'dark-letter-matrix',
        name: 'Dark Cipher Grid',
        inspiredBy: 'Example 2 (Top)',
        tagline: 'Black canvas where cool green/blue decoys vanish into darkness',
        accentColor: '#ff9500',
        project: {
            ...createBaseProject(),
            secret: {
                ...createBaseProject().secret,
                text: {
                    ...createBaseProject().secret.text,
                    text: 'CHROMAVEIL\nSECRET CODE\nRED REVEAL',
                    fontFamily: '"Space Grotesk", sans-serif',
                    fontSize: 56,
                    fontWeight: 800,
                    italic: false,
                },
            },
            camouflage: {
                ...createBaseProject().camouflage,
                engine: 'dark-letter-grid',
                seed: 8821,
                darkGridCols: 18,
                darkGridRows: 3,
                darkUseImageMosaic: false,
            },
            optics: {
                ...createBaseProject().optics,
                canvasWidth: 900,
                canvasHeight: 420,
            },
        },
    },
    {
        id: 'red-reveal-badge',
        name: 'Red Reveal Badge',
        inspiredBy: 'Example 2 (Badge)',
        tagline: 'Solid red circle with white decoy headline that vanishes completely',
        accentColor: '#ff1a1a',
        project: {
            ...createBaseProject(),
            secret: {
                ...createBaseProject().secret,
                text: {
                    ...createBaseProject().secret.text,
                    text: "It's\nmagic!",
                    fontFamily: '"Space Grotesk", sans-serif',
                    fontSize: 122,
                    fontWeight: 800,
                    italic: false,
                    outlineOnly: true,
                    outlineWidth: 3.2,
                    lineHeight: 1.08,
                },
            },
            camouflage: {
                ...createBaseProject().camouflage,
                engine: 'badge-labyrinth',
                paletteId: 'pure-core',
                seed: 1933,
                density: 0.88,
                scale: 0.95,
                strokeWidth: 3.5,
                badgeHeadline: 'Red',
                badgeSubline: 'Reveal',
                shapeMask: 'circle',
                maskMargin: 0.04,
                outerBgColor: '#ffffff',
            },
            optics: {
                ...createBaseProject().optics,
                blendScience: 'channel-multiply',
                strength: 0.32,
                isoLuminanceComp: 0.65,
                edgeDisruption: 0.16,
                canvasWidth: 720,
                canvasHeight: 720,
            },
        },
    },
    {
        id: 'confetti-apple',
        name: 'Confetti Line-Art',
        inspiredBy: 'Example 2 (Apple)',
        tagline: 'Organic pebble confetti concealing delicate line-art illustrations',
        accentColor: '#ff6b1a',
        project: {
            ...createBaseProject(),
            secret: {
                ...createBaseProject().secret,
                text: {
                    ...createBaseProject().secret.text,
                    enabled: false,
                    text: '',
                },
                stamp: {
                    id: 'apple-worm',
                    scale: 1.08,
                    offsetX: 0,
                    offsetY: 0.02,
                    strokeOnly: true,
                },
            },
            camouflage: {
                ...createBaseProject().camouflage,
                engine: 'confetti-stipple',
                paletteId: 'confetti-pop',
                seed: 6411,
                density: 0.84,
                scale: 0.92,
                chaos: 0.62,
            },
            optics: {
                ...createBaseProject().optics,
                blendScience: 'channel-multiply',
                strength: 0.36,
                isoLuminanceComp: 0.55,
                edgeDisruption: 0.22,
                canvasWidth: 740,
                canvasHeight: 740,
            },
        },
    },
    {
        id: 'decoy-text-overlap',
        name: 'Decoy Text Overlap',
        inspiredBy: 'Example 2 (Text)',
        tagline: 'Multiply-blended warm decoy text woven directly over your secret',
        accentColor: '#ff3366',
        project: {
            ...createBaseProject(),
            secret: {
                ...createBaseProject().secret,
                text: {
                    ...createBaseProject().secret.text,
                    text: 'FREE PASS GRANTED!\nMEET AT THE SECRET\nGALLERY AT MIDNIGHT',
                    fontFamily: '"JetBrains Mono", monospace',
                    fontSize: 44,
                    fontWeight: 700,
                    italic: false,
                    lineHeight: 1.45,
                    letterSpacing: 1,
                },
            },
            camouflage: {
                ...createBaseProject().camouflage,
                engine: 'decoy-text',
                paletteId: 'classic-decoder',
                seed: 9042,
                density: 0.82,
                scale: 1.35,
                chaos: 0.45,
                decoyText: 'TOP SECRET CLASSIFIED RED REVEAL ',
                decoyFontStyle: 'monospace',
                decoyOverlapStyle: 'alternating',
            },
            optics: {
                ...createBaseProject().optics,
                blendScience: 'channel-multiply',
                strength: 0.34,
                isoLuminanceComp: 0.48,
                edgeDisruption: 0.08,
                canvasWidth: 880,
                canvasHeight: 540,
            },
        },
    },
];
