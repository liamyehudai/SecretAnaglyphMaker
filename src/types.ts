export type ChromaticPairId = 'red-cyan' | 'green-magenta' | 'blue-yellow';

export type TextureEngineId =
  | 'binary-mosaic'     // Example 1: Pixel confetti + binary/ASCII matrix
  | 'tangled-scribble'  // Example 4: Dense overlapping Bezier scribble loops
  | 'spirograph-arcs'   // Example 5: Geometric spirograph/circular web arcs
  | 'confetti-stipple'  // Example 2 (Apple): Organic confetti pebbles & stipples
  | 'decoy-text'        // Example 2 (TOP SECRET / Jaffa Cakes): Overlapping decoy text
  | 'logo-mosaic'       // Example 3 (Yallingup Maze): Pixel mosaic + repeating geometric/logo tiles
  | 'dark-letter-grid'  // Example 2 (Black banner): Black bg high-R vs low-R letter/dot grid
  | 'badge-labyrinth';  // Example 2 (Red Reveal circle): Solid red badge + white decoy text + maze lines

export type BlendScienceId =
  | 'channel-multiply'  // Modulates ONLY pass channel (R) — pro stealth (Example 1 & 4)
  | 'subtractive-cmy'   // Classic CMY cyan-ink multiply overprint (Example 2 & 3)
  | 'ink-weave';        // Modulates ink strokes + subtle gap veil (Example 5)

export type ShapeMaskId =
  | 'rectangle'
  | 'rounded-card'
  | 'circle'
  | 'speech-bubble'
  | 'heart'
  | 'star'
  | 'hexagon';

export type ImageProcessMode =
  | 'grayscale'
  | 'threshold'
  | 'edge-art'
  | 'dither';

export type FilterViewMode =
  | 'naked'
  | 'spy-lens'
  | 'split-wipe'
  | 'lens-a'
  | 'pass-pure'
  | 'lens-b'
  | 'luminance-audit';

export type TargetMedium = 'screen' | 'print';
export type CanvasSizeUnit = 'in' | 'cm' | 'mm' | 'px';

export type SecretStampId =
  | 'none'
  | 'apple-worm'
  | 'compass'
  | 'key'
  | 'heart'
  | 'star'
  | 'skull'
  | 'crown'
  | 'lock'
  | 'map-pin'
  | 'australia-map';

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface PalettePreset {
  id: string;
  name: string;
  colors: string[]; // Hex strings guaranteed high pass-channel
  bgColor: string;
}

export interface ChromaticPairConfig {
  id: ChromaticPairId;
  name: string;
  shortLabel: string;
  enabled: boolean;
  phaseLabel?: string;
  description: string;
  opticsTip: string;
  printTip: string;
  lensAName: string;
  lensAShort: string;
  lensBName: string;
  lensBShort: string;
  lensAColor: string;
  lensBColor: string;
  passChannelChar: 'R' | 'G' | 'B';
  blockChannelLabel: string;
  secretInkName: string;
  passIndex: 0 | 1 | 2;
  blockIndices: [0 | 1 | 2, 0 | 1 | 2];
  // Optical ceiling for camouflage pass channel (255 for R & B; 216 for G so Blue-Green + Periwinkle + Orchid decoys all vanish at exact G=216!)
  passCeiling: number;
  // Perceptually tuned defaults based on human luminance weights (R=0.299, G=0.587, B=0.114)
  recommendedStrength: number;
  recommendedIsoComp: number;
  // Suppresses clashing opponent hue (e.g., turns obvious pink/magenta into cool sky-blue/teal under Green/Magenta!)
  recommendedHueStealth: number;
  // Distribution weights for iso-luminant boost across blockIndices [b0, b1]
  isoBoostWeights: [number, number];
  // Realistic translucent acrylic tint factors applied to [R, G, B] relative to pass channel luminance
  acrylicFilterTint: [number, number, number];
  // Minimum floor on blocked channels in CMYK print mode so dark K/counter-ink doesn't contaminate camouflage
  printBlockFloors: [number, number];
  // Delta required for ~95% reveal clarity score (Green needs less due to peak cone sensitivity, Blue needs more)
  clarityTargetDelta: number;
  badgeDefaultHeadline: string;
  badgeDefaultSubline: string;
  printInstructionText: string;
  palettes: PalettePreset[];
  printSafePalette: PalettePreset;
  darkSecretColors: string[];
  darkDecoyColors: string[];
}

export interface SecretTextConfig {
  enabled: boolean;
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  italic: boolean;
  outlineOnly: boolean;
  outlineWidth: number;
  lineHeight: number;
  letterSpacing: number;
  align: 'left' | 'center' | 'right';
  offsetX: number; // -0.5..0.5 of canvas width
  offsetY: number; // -0.5..0.5 of canvas height
  rotation: number; // degrees
}

export interface SecretImageConfig {
  enabled: boolean;
  dataUrl: string | null;
  fileName: string | null;
  processMode: ImageProcessMode;
  scale: number; // 0.1..2.0
  offsetX: number;
  offsetY: number;
  rotation: number;
  contrast: number; // 0.3..3.0
  brightness: number; // -100..100
  threshold: number; // 0..255
  invert: boolean;
}

export interface SecretStampConfig {
  id: SecretStampId;
  scale: number;
  offsetX: number;
  offsetY: number;
  strokeOnly: boolean;
}

export interface DualLayerConfig {
  enabled: boolean;
  text: string;
  fontSize: number;
  strength: number; // 0.1..0.9
}

export interface SecretConfig {
  text: SecretTextConfig;
  image: SecretImageConfig;
  stamp: SecretStampConfig;
  drawingEnabled: boolean;
  dualLayer: DualLayerConfig;
}

export type MatrixCharsetId = 'binary' | 'hex' | 'symbols' | 'suits' | 'suits-plus' | 'custom';

export interface CamouflageConfig {
  engine: TextureEngineId;
  paletteId: string;
  seed: number;
  density: number; // 0.15..1.0
  scale: number; // 0.4..2.2
  strokeWidth: number; // 1..8
  chaos: number; // 0..1
  // Engine-specific parameters
  matrixCharset: MatrixCharsetId;
  matrixCustomChars: string;
  decoyText: string;
  decoyFontStyle: 'mixed' | 'monospace' | 'serif' | 'bold-sans';
  decoyOverlapStyle: 'interleaved' | 'scramble' | 'alternating';
  tileMotif: 'maze' | 'rings' | 'stripes' | 'dots' | 'diamond' | 'custom-logo';
  customLogoUrl: string | null;
  badgeHeadline: string;
  badgeSubline: string;
  darkGridCols: number;
  darkGridRows: number;
  darkUseImageMosaic: boolean;
  shapeMask: ShapeMaskId;
  maskMargin: number; // 0..0.15
  outerBgColor: string;
}

export interface OpticsConfig {
  pairId: ChromaticPairId;
  blendScience: BlendScienceId;
  strength: number; // 0.15..1.0 (stealth vs contrast)
  isoLuminanceComp: number; // 0..1.0
  hueStealth: number; // 0..1.0 (suppresses opponent color clash like neon pink on green-magenta)
  edgeDisruption: number; // 0..1.0
  targetMedium: TargetMedium;
  canvasWidth: number;
  canvasHeight: number;
  // Physical artwork print size in inches (canonical; canvas IS artwork print size, not paper size!)
  artworkWidthIn?: number;
  artworkHeightIn?: number;
  canvasUnit?: CanvasSizeUnit;
}

export interface StudioProject {
  secret: SecretConfig;
  camouflage: CamouflageConfig;
  optics: OpticsConfig;
}

export interface OpticalTelemetry {
  stealthScore: number;      // 0..100 (higher = harder to spot with naked eye)
  revealClarity: number;     // 0..100 (higher = clearer through red lens)
  passChannelDelta: number;  // avg R difference between secret & background
  nakedLuminanceDelta: number; // avg perceived luminance difference
  printReadiness: 'Optimal' | 'Good' | 'Low Contrast';
}

export interface StudioPreset {
  id: string;
  name: string;
  inspiredBy: string;
  tagline: string;
  accentColor: string;
  project: StudioProject;
}

// ============================================================
// MULTI-ZONE SVG MODE TYPES
// ============================================================
export type ZoneColorId = 'red' | 'green' | 'blue' | 'black';

export type BlackZoneStyle = 'dark-matrix' | 'solid-black' | 'inverted-matrix';

export interface SvgSubPath {
  pathData: string;
  baseMatrix: [number, number, number, number, number, number];
  zone: ZoneColorId;
  hasFill: boolean;
  hasStroke: boolean;
  strokeWidth: number;
  strokeLinecap: CanvasLineCap;
  strokeLinejoin: CanvasLineJoin;
  fillRule?: 'nonzero' | 'evenodd';
  localBbox?: { x: number; y: number; width: number; height: number };
}

export interface SvgZoneObject {
  id: string;
  name: string;
  tag: string;
  zone: ZoneColorId;
  isBackground: boolean;
  visible: boolean;
  // Original geometry normalized to card-local coordinates (0..cardW, 0..cardH)
  pathData: string; // SVG path d string (converted from rect/circle/ellipse/polygon/path)
  baseMatrix: [number, number, number, number, number, number]; // a, b, c, d, e, f in SVG coords before card normalization
  hasFill: boolean;
  hasStroke: boolean;
  strokeWidth: number;
  strokeLinecap: CanvasLineCap;
  strokeLinejoin: CanvasLineJoin;
  fillRule?: 'nonzero' | 'evenodd';
  // Optional compound SVG sub-paths when an entire multi-shape SVG is added as its own layer
  subPaths?: SvgSubPath[];
  useSubPathZones?: boolean;
  // Computed bounding box in card-local units (0..cardWidth, 0..cardHeight)
  bbox: { x: number; y: number; width: number; height: number; cx: number; cy: number };
  // Interactive user transforms (in normalized card-relative units)
  offsetX: number; // in card-local units
  offsetY: number; // in card-local units
  scale: number;
  rotation: number; // degrees
  strokeWidthScale: number;
}

export interface ParsedSvgZones {
  title: string;
  cardRect: { x: number; y: number; width: number; height: number };
  physicalSizeIn: { width: number; height: number };
  objects: SvgZoneObject[];
}

export interface ZoneRevealSettings {
  paletteId: string;
  strength: number;
  isoLuminanceComp: number;
  hueStealth: number;
  edgeDisruption: number;
  secretTextEnabled: boolean;
  secretText: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  italic: boolean;
  lineHeight: number;
  offsetX: number; // -0.5..0.5
  offsetY: number; // -0.5..0.5
  rotation: number;
  secretImageEnabled: boolean;
  secretImageUrl: string | null;
  secretImageName: string | null;
  secretImageMode: ImageProcessMode;
  secretImageScale: number;
  secretImageThreshold: number;
  secretImageInvert: boolean;
}

export interface MultiZoneTextureConfig {
  seed: number;
  density: number;
  scale: number;
  chaos: number;
  matrixCharset: MatrixCharsetId;
  matrixCustomChars: string;
  targetMedium: TargetMedium;
  blackStyle: BlackZoneStyle;
  baseHeight: number; // Card pixel height (width derived automatically from blue rect aspect ratio!)
}

export interface PathAnchor {
  x: number; // normalized 0..1 of canvas width
  y: number; // normalized 0..1 of canvas height
  // Optional explicit Bezier control handles in normalized 0..1 coords (pulled by click+drag with Pen Tool)
  handleIn?: { x: number; y: number } | null;
  handleOut?: { x: number; y: number } | null;
}

export interface PathTextLayer {
  id: string;
  name: string;
  visible: boolean;
  targetZone: 'red' | 'green' | 'blue' | 'all';
  anchors: PathAnchor[];
  smooth: boolean; // Auto Catmull-Rom smooth curves through un-handled anchors
  // Whole-layer offset in normalized 0..1 coords (when dragging path body)
  offsetX: number;
  offsetY: number;
  // Typography on path
  text: string;
  fontFamily: string;
  fontSize: number; // px at 680px base width
  fontWeight: number;
  italic: boolean;
  letterSpacing: number;
  startOffset: number; // 0..1 fraction along path length
  align: 'left' | 'center' | 'right';
  baselineOffset: number; // px perpendicular above (+) or below (-) the stroke line (positive = sitting on top of line)
  flipSide: boolean;
  reversePath: boolean;
  repeatToFill: boolean;
  // Optional visible stroke line baked into the secret mask under the text
  includeStrokeInSecret: boolean;
  secretStrokeWidth: number;
}

export interface SecretImageLayer {
  id: string;
  name: string;
  visible: boolean;
  targetZone: 'red' | 'green' | 'blue' | 'all';
  dataUrl: string;
  processMode: ImageProcessMode;
  scale: number; // 0.1..2.4
  offsetX: number; // -0.5..0.5
  offsetY: number; // -0.5..0.5
  rotation: number; // degrees
  contrast: number; // 0.4..2.6
  brightness: number; // -80..80
  threshold: number; // 20..235
  invert: boolean;
}

export interface MultiZoneState {
  svgTitle: string;
  cardRect: { x: number; y: number; width: number; height: number };
  originalCardRect?: { x: number; y: number; width: number; height: number };
  // Physical artwork print size in inches (canvas size = artwork print size, independent of paper size!)
  artworkSizeIn?: { width: number; height: number };
  originalArtworkSizeIn?: { width: number; height: number };
  canvasUnit?: CanvasSizeUnit;
  objects: SvgZoneObject[];
  pathTexts: PathTextLayer[];
  secretImages: SecretImageLayer[];
  texture: MultiZoneTextureConfig;
  useSharedSecret: boolean;
  sharedSecret: ZoneRevealSettings;
  zones: {
    red: ZoneRevealSettings;
    green: ZoneRevealSettings;
    blue: ZoneRevealSettings;
  };
}

