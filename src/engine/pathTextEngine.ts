import { PathAnchor, PathTextLayer, SvgZoneObject } from '../types';

export interface SampledPoint {
  x: number;
  y: number;
  dist: number; // cumulative arc length in px
}

export interface PolylineCurve {
  points: SampledPoint[];
  totalLength: number;
}

/**
 * Evaluates a cubic Bezier segment at parameter t in [0, 1].
 */
function evalCubic(
  p0x: number,
  p0y: number,
  c1x: number,
  c1y: number,
  c2x: number,
  c2y: number,
  p1x: number,
  p1y: number,
  t: number
): { x: number; y: number } {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const mt3 = mt2 * mt;
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: mt3 * p0x + 3 * mt2 * t * c1x + 3 * mt * t2 * c2x + t3 * p1x,
    y: mt3 * p0y + 3 * mt2 * t * c1y + 3 * mt * t2 * c2y + t3 * p1y,
  };
}

/**
 * Computes effective cubic Bezier control points between anchor i and anchor i+1
 * in pixel coordinates — supporting BOTH explicit Illustrator-style dragged handles
 * AND automatic Catmull-Rom smooth spline tangents for clicked anchor points!
 */
export function getSegmentControls(
  anchors: PathAnchor[],
  i: number,
  smooth: boolean,
  offsetX: number,
  offsetY: number,
  width: number,
  height: number
): {
  p0x: number;
  p0y: number;
  c1x: number;
  c1y: number;
  c2x: number;
  c2y: number;
  p1x: number;
  p1y: number;
} {
  const toX = (nx: number) => (nx + offsetX) * width;
  const toY = (ny: number) => (ny + offsetY) * height;

  const a0 = anchors[i];
  const a1 = anchors[i + 1];
  const p0x = toX(a0.x);
  const p0y = toY(a0.y);
  const p1x = toX(a1.x);
  const p1y = toY(a1.y);

  // Outgoing handle from a0
  let c1x = p0x + (p1x - p0x) / 3;
  let c1y = p0y + (p1y - p0y) / 3;
  if (a0.handleOut) {
    c1x = toX(a0.handleOut.x);
    c1y = toY(a0.handleOut.y);
  } else if (smooth) {
    const prev = anchors[Math.max(0, i - 1)];
    const px = toX(prev.x);
    const py = toY(prev.y);
    c1x = p0x + (p1x - px) / 6;
    c1y = p0y + (p1y - py) / 6;
  }

  // Incoming handle to a1
  let c2x = p1x - (p1x - p0x) / 3;
  let c2y = p1y - (p1y - p0y) / 3;
  if (a1.handleIn) {
    c2x = toX(a1.handleIn.x);
    c2y = toY(a1.handleIn.y);
  } else if (smooth) {
    const next = anchors[Math.min(anchors.length - 1, i + 2)];
    const nx = toX(next.x);
    const ny = toY(next.y);
    c2x = p1x - (nx - p0x) / 6;
    c2y = p1y - (ny - p0y) / 6;
  }

  return { p0x, p0y, c1x, c1y, c2x, c2y, p1x, p1y };
}

/**
 * Samples a PathTextLayer (or in-progress Pen Tool anchors) into a dense arc-length
 * parameterized polyline ready for smooth Type-on-a-Path rendering & hit testing.
 */
export function buildPolylineFromAnchors(
  anchors: PathAnchor[],
  smooth: boolean,
  offsetX: number,
  offsetY: number,
  width: number,
  height: number,
  reverse = false,
  stepsPerSegment = 44
): PolylineCurve {
  if (anchors.length < 2) {
    return { points: [], totalLength: 0 };
  }

  const raw: { x: number; y: number }[] = [];
  for (let i = 0; i < anchors.length - 1; i++) {
    const seg = getSegmentControls(anchors, i, smooth, offsetX, offsetY, width, height);
    const startStep = i === 0 ? 0 : 1;
    for (let s = startStep; s <= stepsPerSegment; s++) {
      const t = s / stepsPerSegment;
      raw.push(
        evalCubic(seg.p0x, seg.p0y, seg.c1x, seg.c1y, seg.c2x, seg.c2y, seg.p1x, seg.p1y, t)
      );
    }
  }

  if (reverse) {
    raw.reverse();
  }

  const points: SampledPoint[] = [];
  let total = 0;
  for (let i = 0; i < raw.length; i++) {
    if (i > 0) {
      total += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y);
    }
    points.push({ x: raw[i].x, y: raw[i].y, dist: total });
  }

  return { points, totalLength: total };
}

/**
 * Binary-searches the polyline for exact position & smoothed tangent angle at arc length `d`.
 */
function samplePolylineAt(
  curve: PolylineCurve,
  d: number
): { x: number; y: number; angle: number } | null {
  const pts = curve.points;
  if (pts.length < 2 || d < 0 || d > curve.totalLength) return null;

  const evalPos = (targetD: number) => {
    const clamped = Math.max(0, Math.min(curve.totalLength, targetD));
    let lo = 0;
    let hi = pts.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (pts[mid].dist <= clamped) lo = mid;
      else hi = mid;
    }
    const p0 = pts[lo];
    const p1 = pts[hi];
    const segLen = Math.max(1e-5, p1.dist - p0.dist);
    const frac = (clamped - p0.dist) / segLen;
    return {
      x: p0.x + (p1.x - p0.x) * frac,
      y: p0.y + (p1.y - p0.y) * frac,
    };
  };

  const pos = evalPos(d);
  // Compute smoothed tangent over a ±2.5px chord so glyphs never jitter on sharp bends
  const chord = Math.min(3.0, curve.totalLength * 0.04);
  const pBack = evalPos(d - chord);
  const pFwd = evalPos(d + chord);
  const angle = Math.atan2(pFwd.y - pBack.y, pFwd.x - pBack.x);
  return { x: pos.x, y: pos.y, angle };
}

/**
 * Traces the smooth stroke path onto a Canvas2D context (for guide lines, selection halos, or baked strokes).
 */
export function traceAnchorPath(
  ctx: CanvasRenderingContext2D,
  anchors: PathAnchor[],
  smooth: boolean,
  offsetX: number,
  offsetY: number,
  width: number,
  height: number
): void {
  if (anchors.length === 0) return;
  const firstX = (anchors[0].x + offsetX) * width;
  const firstY = (anchors[0].y + offsetY) * height;
  ctx.beginPath();
  ctx.moveTo(firstX, firstY);
  for (let i = 0; i < anchors.length - 1; i++) {
    const seg = getSegmentControls(anchors, i, smooth, offsetX, offsetY, width, height);
    ctx.bezierCurveTo(seg.c1x, seg.c1y, seg.c2x, seg.c2y, seg.p1x, seg.p1y);
  }
}

/**
 * Renders Illustrator-grade Type-on-a-Path (characters sitting cleanly on top of the curve)
 * onto the given 2D canvas context (used for embedding into secret masks AND live Pen Tool previews).
 */
export function renderPathTextLayer(
  ctx: CanvasRenderingContext2D,
  layer: PathTextLayer,
  width: number,
  height: number,
  color = '#000000'
): void {
  if (layer.anchors.length < 2) return;
  const curve = buildPolylineFromAnchors(
    layer.anchors,
    layer.smooth,
    layer.offsetX,
    layer.offsetY,
    width,
    height,
    layer.reversePath
  );
  if (curve.totalLength < 4) return;

  const resScale = width / 680;

  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;

  // Optional baked stroke line underneath the text (if user wants the line itself in the secret!)
  if (layer.includeStrokeInSecret) {
    ctx.save();
    ctx.lineWidth = Math.max(1, layer.secretStrokeWidth * resScale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    traceAnchorPath(ctx, layer.anchors, layer.smooth, layer.offsetX, layer.offsetY, width, height);
    ctx.stroke();
    ctx.restore();
  }

  const rawText = layer.text;
  if (!rawText || rawText.length === 0) {
    ctx.restore();
    return;
  }

  const fontSize = Math.max(8, layer.fontSize * resScale);
  const tracking = layer.letterSpacing * resScale;
  const style = layer.italic ? 'italic' : 'normal';
  ctx.font = `${style} ${layer.fontWeight} ${fontSize}px ${layer.fontFamily}`;
  ctx.textAlign = 'center';
  // 'alphabetic' makes characters naturally sit ON TOP of the stroke line!
  ctx.textBaseline = 'alphabetic';

  const baseGlyphs = Array.from(rawText);
  const baseWidths = baseGlyphs.map((ch) => ctx.measureText(ch).width);
  const singleTextLen =
    baseWidths.reduce((a, b) => a + b, 0) + Math.max(0, baseGlyphs.length - 1) * tracking;

  // Build final glyph stream (optionally repeating along long curves like spirals!)
  let glyphs = baseGlyphs;
  let widths = baseWidths;
  let totalTextLen = singleTextLen;

  if (layer.repeatToFill && singleTextLen > 4) {
    const sep = '   •   ';
    const unitGlyphs = Array.from(rawText + sep);
    const unitWidths = unitGlyphs.map((ch) => ctx.measureText(ch).width);
    const unitLen =
      unitWidths.reduce((a, b) => a + b, 0) + Math.max(0, unitGlyphs.length - 1) * tracking;
    const copies = Math.min(40, Math.ceil((curve.totalLength * 1.15) / Math.max(10, unitLen)));
    glyphs = [];
    widths = [];
    for (let c = 0; c < copies; c++) {
      glyphs.push(...unitGlyphs);
      widths.push(...unitWidths);
    }
    totalTextLen = unitLen * copies;
  }

  // Compute starting arc distance based on alignment & startOffset
  let cursor = layer.startOffset * curve.totalLength;
  if (!layer.repeatToFill) {
    if (layer.align === 'center') {
      cursor = Math.max(0, (curve.totalLength - totalTextLen) / 2) + (layer.startOffset - 0.5) * curve.totalLength;
    } else if (layer.align === 'right') {
      cursor = curve.totalLength - totalTextLen - layer.startOffset * curve.totalLength;
    }
  }

  // Positive baselineOffset lifts text cleanly ABOVE the stroke line (default +4px = crisp sitting on top!)
  const perpLift = layer.baselineOffset * resScale;

  for (let i = 0; i < glyphs.length; i++) {
    const ch = glyphs[i];
    const adv = widths[i];
    const centerDist = cursor + adv / 2;

    if (centerDist >= 0 && centerDist <= curve.totalLength) {
      const sample = samplePolylineAt(curve, centerDist);
      if (sample) {
        ctx.save();
        ctx.translate(sample.x, sample.y);
        const rot = layer.flipSide ? sample.angle + Math.PI : sample.angle;
        ctx.rotate(rot);
        ctx.fillText(ch, 0, -perpLift);
        ctx.restore();
      }
    }
    cursor += adv + tracking;
  }

  ctx.restore();
}

/**
 * Draws interactive guide path, Bezier handle sticks, and draggable anchor points
 * on the viewport overlay when editing or drawing a Type-on-a-Path layer.
 */
export function drawPathEditOverlay(
  ctx: CanvasRenderingContext2D,
  anchors: PathAnchor[],
  smooth: boolean,
  offsetX: number,
  offsetY: number,
  width: number,
  height: number,
  accentColor: string,
  isSelected: boolean,
  previewCursor?: { x: number; y: number } | null,
  opacity = 1
): void {
  if (anchors.length === 0) return;

  ctx.save();
  ctx.globalAlpha = opacity;

  // Stroke guide line (dark halo + bright accent dashes so it's legible on any bright mosaic)
  if (anchors.length >= 2) {
    traceAnchorPath(ctx, anchors, smooth, offsetX, offsetY, width, height);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.lineWidth = isSelected ? 4.2 : 2.6;
    ctx.setLineDash([]);
    ctx.stroke();

    ctx.strokeStyle = isSelected ? accentColor : 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = isSelected ? 2.2 : 1.3;
    ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Live elastic rubber-band line from last point to cursor while using Pen Tool
  if (previewCursor && anchors.length >= 1) {
    const last = anchors[anchors.length - 1];
    ctx.beginPath();
    ctx.moveTo((last.x + offsetX) * width, (last.y + offsetY) * height);
    ctx.lineTo(previewCursor.x * width, previewCursor.y * height);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (isSelected) {
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const ax = (a.x + offsetX) * width;
      const ay = (a.y + offsetY) * height;

      // Draw explicit Bezier handles if present
      for (const h of [a.handleIn, a.handleOut]) {
        if (!h) continue;
        const hx = (h.x + offsetX) * width;
        const hy = (h.y + offsetY) * height;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(hx, hy);
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1.3;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(hx, hy, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#00e5ff';
        ctx.fill();
        ctx.strokeStyle = '#090a0e';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // Anchor point node (first point slightly distinct so start direction is obvious!)
      ctx.beginPath();
      if (i === 0) {
        ctx.rect(ax - 5.5, ay - 5.5, 11, 11);
      } else {
        ctx.arc(ax, ay, 5.5, 0, Math.PI * 2);
      }
      ctx.fillStyle = i === 0 ? accentColor : '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#090a0e';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  ctx.restore();
}

export type PathHitResult =
  | { type: 'anchor'; layerId: string; anchorIdx: number }
  | { type: 'handleIn'; layerId: string; anchorIdx: number }
  | { type: 'handleOut'; layerId: string; anchorIdx: number }
  | { type: 'body'; layerId: string }
  | null;

/**
 * Hit-tests PathTextLayers on canvas:
 *  1. First checks handles & anchor points on the currently selected PathTextLayer
 *  2. Then checks proximity to any visible PathTextLayer curve (so clicking text on canvas selects it!)
 */
export function hitTestPathTextLayers(
  layers: PathTextLayer[],
  selectedLayerId: string | null,
  px: number,
  py: number,
  width: number,
  height: number,
  preferredZone?: 'red' | 'green' | 'blue' | null
): PathHitResult {
  const nodeRadius = 11;

  // Priority 1: Anchor points & handles on selected layer
  if (selectedLayerId) {
    const sel = layers.find((l) => l.id === selectedLayerId && l.visible);
    if (sel) {
      for (let i = 0; i < sel.anchors.length; i++) {
        const a = sel.anchors[i];
        if (a.handleIn) {
          const hx = (a.handleIn.x + sel.offsetX) * width;
          const hy = (a.handleIn.y + sel.offsetY) * height;
          if (Math.hypot(px - hx, py - hy) <= nodeRadius) {
            return { type: 'handleIn', layerId: sel.id, anchorIdx: i };
          }
        }
        if (a.handleOut) {
          const hx = (a.handleOut.x + sel.offsetX) * width;
          const hy = (a.handleOut.y + sel.offsetY) * height;
          if (Math.hypot(px - hx, py - hy) <= nodeRadius) {
            return { type: 'handleOut', layerId: sel.id, anchorIdx: i };
          }
        }
        const ax = (a.x + sel.offsetX) * width;
        const ay = (a.y + sel.offsetY) * height;
        if (Math.hypot(px - ax, py - ay) <= nodeRadius) {
          return { type: 'anchor', layerId: sel.id, anchorIdx: i };
        }
      }
    }
  }

  // Priority 2: Click near any visible PathTextLayer's curve or text strip (preferred lens zone first, topmost first)
  const checkPass = (onlyPreferred: boolean): PathHitResult => {
    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i];
      if (!layer.visible || layer.anchors.length < 2) continue;
      if (preferredZone) {
        const matches = layer.targetZone === preferredZone || layer.targetZone === 'all';
        if (onlyPreferred && !matches) continue;
        if (!onlyPreferred && matches) continue;
      }
      const curve = buildPolylineFromAnchors(
        layer.anchors,
        layer.smooth,
        layer.offsetX,
        layer.offsetY,
        width,
        height,
        false,
        20
      );
      const hitBand = Math.max(16, layer.fontSize * (width / 680) * 0.65);
      for (let k = 0; k < curve.points.length; k++) {
        const pt = curve.points[k];
        if (Math.hypot(px - pt.x, py - pt.y) <= hitBand) {
          return { type: 'body', layerId: layer.id };
        }
      }
    }
    return null;
  };

  if (preferredZone) {
    return checkPass(true) ?? checkPass(false);
  }
  return checkPass(false);
}

/**
 * Samples an existing SvgZoneObject's vector path (like the Red Spiral in PigAndSuch.svg!)
 * into normalized PathAnchor points so users can 1-click attach curved text right onto any SVG stroke!
 */
export function sampleAnchorsFromSvgObject(
  obj: SvgZoneObject,
  cardRect: { x: number; y: number; width: number; height: number },
  sampleCount = 28
): PathAnchor[] {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.style.position = 'fixed';
  svg.style.left = '-99999px';
  svg.style.visibility = 'hidden';
  document.body.appendChild(svg);

  const candidates =
    obj.subPaths && obj.subPaths.length > 0
      ? obj.subPaths.map((s) => ({ pathData: s.pathData, baseMatrix: s.baseMatrix }))
      : [{ pathData: obj.pathData, baseMatrix: obj.baseMatrix }];

  let bestPath: SVGPathElement | null = null;
  let bestMatrix: [number, number, number, number, number, number] = obj.baseMatrix;
  let total = 0;

  for (const cand of candidates) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', cand.pathData);
    svg.appendChild(p);
    let len = 0;
    try {
      len = p.getTotalLength();
    } catch {
      len = 0;
    }
    if (len > total) {
      total = len;
      bestPath = p;
      bestMatrix = cand.baseMatrix;
    }
  }

  const anchors: PathAnchor[] = [];
  if (bestPath && total > 1) {
    const [a, b, c, d, e, f] = bestMatrix;
    const baseM = new DOMMatrix([a, b, c, d, e, f]);

    // Build exact card-local transform matching applyZoneObjectTransform (in normalized 0..1 coords)
    const cx = obj.bbox.cx + obj.offsetX;
    const cy = obj.bbox.cy + obj.offsetY;
    const userM = new DOMMatrix()
      .translate(cx, cy)
      .rotate(obj.rotation)
      .scale(obj.scale, obj.scale)
      .translate(-obj.bbox.cx, -obj.bbox.cy)
      .translate(-cardRect.x, -cardRect.y)
      .multiply(baseM);

    const count = Math.max(6, sampleCount);
    for (let i = 0; i < count; i++) {
      const pt = bestPath.getPointAtLength((i / (count - 1)) * total);
      const tr = new DOMPoint(pt.x, pt.y).matrixTransform(userM);
      anchors.push({
        x: tr.x / cardRect.width,
        y: tr.y / cardRect.height,
      });
    }
  }

  document.body.removeChild(svg);
  return anchors;
}
