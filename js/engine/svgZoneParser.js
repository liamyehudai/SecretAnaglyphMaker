/**
 * Classifies any CSS color string (named colors like "blue", "lime", "red", "black",
 * hex "#00ff00", or "rgb(0, 255, 0)") into one of our 4 optical zone channels.
 */
export function classifyColorToZone(colorStr) {
    if (!colorStr)
        return null;
    const trimmed = colorStr.trim().toLowerCase();
    if (!trimmed || trimmed === 'none' || trimmed === 'transparent')
        return null;
    // Use offscreen 1x1 canvas to resolve ANY valid CSS color name/hex/hsl/rgb accurately
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#010203';
    ctx.fillStyle = trimmed;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    if (a < 20)
        return null;
    // Black / very dark charcoal
    if (r < 55 && g < 55 && b < 55)
        return 'black';
    // Dominant RGB channel
    if (r >= g && r >= b && r - Math.max(g, b) > 35)
        return 'red';
    if (g >= r && g >= b && g - Math.max(r, b) > 35)
        return 'green';
    if (b >= r && b >= g && b - Math.max(r, g) > 35)
        return 'blue';
    // Fallbacks for bright secondary/neutral colors
    if (r > 180 && g < 120)
        return 'red';
    if (g > 180 && r < 140)
        return 'green';
    if (b > 180 && r < 140)
        return 'blue';
    return 'black';
}
/**
 * Converts any basic SVG geometry element into a clean SVG path `d` string
 * so all objects can be rendered & hit-tested uniformly with Canvas Path2D.
 */
function elementToPathData(el) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'path') {
        return el.getAttribute('d');
    }
    if (tag === 'rect') {
        const x = parseFloat(el.getAttribute('x') || '0');
        const y = parseFloat(el.getAttribute('y') || '0');
        const w = parseFloat(el.getAttribute('width') || '0');
        const h = parseFloat(el.getAttribute('height') || '0');
        if (w <= 0 || h <= 0)
            return null;
        const rx = Math.min(w / 2, parseFloat(el.getAttribute('rx') || '0'));
        const ry = Math.min(h / 2, parseFloat(el.getAttribute('ry') || String(rx)));
        if (rx > 0 || ry > 0) {
            return `M${x + rx},${y} H${x + w - rx} A${rx},${ry} 0 0 1 ${x + w},${y + ry} V${y + h - ry} A${rx},${ry} 0 0 1 ${x + w - rx},${y + h} H${x + rx} A${rx},${ry} 0 0 1 ${x},${y + h - ry} V${y + ry} A${rx},${ry} 0 0 1 ${x + rx},${y} Z`;
        }
        return `M${x},${y} H${x + w} V${y + h} H${x} Z`;
    }
    if (tag === 'circle') {
        const cx = parseFloat(el.getAttribute('cx') || '0');
        const cy = parseFloat(el.getAttribute('cy') || '0');
        const r = parseFloat(el.getAttribute('r') || '0');
        if (r <= 0)
            return null;
        return `M${cx - r},${cy} A${r},${r} 0 1,0 ${cx + r},${cy} A${r},${r} 0 1,0 ${cx - r},${cy} Z`;
    }
    if (tag === 'ellipse') {
        const cx = parseFloat(el.getAttribute('cx') || '0');
        const cy = parseFloat(el.getAttribute('cy') || '0');
        const rx = parseFloat(el.getAttribute('rx') || '0');
        const ry = parseFloat(el.getAttribute('ry') || '0');
        if (rx <= 0 || ry <= 0)
            return null;
        return `M${cx - rx},${cy} A${rx},${ry} 0 1,0 ${cx + rx},${cy} A${rx},${ry} 0 1,0 ${cx - rx},${cy} Z`;
    }
    if (tag === 'polygon' || tag === 'polyline') {
        const pts = (el.getAttribute('points') || '')
            .trim()
            .split(/[\s,]+/)
            .map(parseFloat)
            .filter((n) => !Number.isNaN(n));
        if (pts.length < 4)
            return null;
        let d = `M${pts[0]},${pts[1]}`;
        for (let i = 2; i < pts.length - 1; i += 2) {
            d += ` L${pts[i]},${pts[i + 1]}`;
        }
        if (tag === 'polygon')
            d += ' Z';
        return d;
    }
    if (tag === 'line') {
        const x1 = parseFloat(el.getAttribute('x1') || '0');
        const y1 = parseFloat(el.getAttribute('y1') || '0');
        const x2 = parseFloat(el.getAttribute('x2') || '0');
        const y2 = parseFloat(el.getAttribute('y2') || '0');
        return `M${x1},${y1} L${x2},${y2}`;
    }
    return null;
}
/**
 * Parses an SVG length attribute (e.g. "2.82126in", "110mm", "15cm", "216pt") into physical inches.
 * Returns null if missing, percentage, or unitless.
 */
function parseSvgLengthToInches(raw) {
    if (!raw)
        return null;
    const m = raw.trim().match(/^([+-]?\d*\.?\d+(?:e[+-]?\d+)?)\s*(in|cm|mm|pt|pc|px)?$/i);
    if (!m)
        return null;
    const val = parseFloat(m[1]);
    if (!Number.isFinite(val) || val <= 0)
        return null;
    const unit = (m[2] || '').toLowerCase();
    if (unit === 'in')
        return val;
    if (unit === 'cm')
        return val / 2.54;
    if (unit === 'mm')
        return val / 25.4;
    if (unit === 'pt')
        return val / 72;
    if (unit === 'pc')
        return val / 6;
    if (unit === 'px')
        return val / 96;
    return null;
}
/**
 * Generates friendly object labels (with nice auto-recognition for PigAndSuch.svg shapes!).
 */
function inferObjectName(title, index, tag, zone, isBg, hasStroke, hasFill, bbox, cardW, cardH) {
    if (isBg)
        return 'Blue Card Canvas';
    if (title.toLowerCase().includes('pigandsuch')) {
        if (hasStroke && !hasFill && zone === 'red')
            return 'Red Spiral';
        if (zone === 'green') {
            const nx = bbox.cx / Math.max(1, cardW);
            const ny = bbox.cy / Math.max(1, cardH);
            if (nx > 0.3 && nx < 0.75 && ny > 0.3 && ny < 0.72)
                return 'Center Pig';
            if (ny < 0.45 && nx > 0.55)
                return 'Diamond ♦';
            if (ny > 0.55 && nx < 0.5)
                return 'Dollar Sign $';
        }
        if (zone === 'black') {
            const ny = bbox.cy / Math.max(1, cardH);
            if (ny < 0.48)
                return 'Club ♣';
            return 'Spade ♠';
        }
    }
    const zoneLabel = zone.charAt(0).toUpperCase() + zone.slice(1);
    const kind = hasStroke && !hasFill ? 'Stroke' : tag.charAt(0).toUpperCase() + tag.slice(1);
    return `${zoneLabel} ${kind} #${index + 1}`;
}
function extractSvgDocument(svgText, fallbackName = 'Custom SVG') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) {
        throw new Error('Invalid SVG file: no <svg> root element found.');
    }
    const titleEl = svgEl.querySelector('title');
    const title = titleEl?.textContent?.trim() || fallbackName.replace(/\.svg$/i, '');
    // Mount temporarily into an offscreen SVG host so native getBBox() and getCTM() work with 100% accuracy!
    // Note: do NOT set visibility:hidden on host (visibility inherits to SVG children!).
    const host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.left = '-99999px';
    host.style.top = '-99999px';
    host.style.width = '0';
    host.style.height = '0';
    host.style.overflow = 'hidden';
    host.style.pointerEvents = 'none';
    host.style.color = '#000000';
    document.body.appendChild(host);
    try {
        const importedSvg = document.importNode(svgEl, true);
        const rawSvgWidthIn = parseSvgLengthToInches(importedSvg.getAttribute('width'));
        const rawSvgHeightIn = parseSvgLengthToInches(importedSvg.getAttribute('height'));
        // Ensure explicit pixel width/height matching viewBox so getCTM() stays in exact viewBox units
        const vbAttr = importedSvg.getAttribute('viewBox');
        let vb = { x: 0, y: 0, w: 200, h: 200 };
        if (vbAttr) {
            const parts = vbAttr
                .trim()
                .split(/[\s,]+/)
                .map(parseFloat);
            if (parts.length === 4 && parts.every((n) => !Number.isNaN(n))) {
                vb = { x: parts[0], y: parts[1], w: parts[2], h: parts[3] };
            }
        }
        else {
            vb.w = parseFloat(importedSvg.getAttribute('width') || '200') || 200;
            vb.h = parseFloat(importedSvg.getAttribute('height') || '200') || 200;
        }
        importedSvg.setAttribute('width', String(vb.w));
        importedSvg.setAttribute('height', String(vb.h));
        importedSvg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
        host.appendChild(importedSvg);
        const drawableSelector = 'path, rect, circle, ellipse, polygon, polyline, line';
        const rawNodes = Array.from(importedSvg.querySelectorAll(drawableSelector));
        const rootCtm = importedSvg.getScreenCTM() || new DOMMatrix();
        const invRoot = rootCtm.inverse();
        const items = [];
        for (const node of rawNodes) {
            // Skip elements inside <defs>, <clipPath>, <mask>, <symbol>
            if (node.closest('defs, clipPath, mask, symbol'))
                continue;
            const geom = node;
            const pathData = elementToPathData(node);
            if (!pathData)
                continue;
            const style = window.getComputedStyle(node);
            if (style.display === 'none' ||
                style.visibility === 'hidden' ||
                parseFloat(style.opacity || '1') <= 0.01) {
                continue;
            }
            const attrFill = node.getAttribute('fill');
            const attrStroke = node.getAttribute('stroke');
            const fillVal = attrFill && attrFill.trim().toLowerCase() !== 'currentcolor' ? attrFill : style.fill;
            const strokeVal = attrStroke && attrStroke.trim().toLowerCase() !== 'currentcolor'
                ? attrStroke
                : style.stroke;
            const fillZone = classifyColorToZone(fillVal);
            const strokeZone = classifyColorToZone(strokeVal);
            const fillOpacity = parseFloat(style.fillOpacity || '1');
            const strokeOpacity = parseFloat(style.strokeOpacity || '1');
            const strokeWidth = parseFloat(node.getAttribute('stroke-width') || style.strokeWidth || '1') || 1;
            const hasFill = fillZone !== null && fillOpacity > 0.01;
            const hasStroke = strokeZone !== null &&
                strokeOpacity > 0.01 &&
                parseFloat(style.strokeWidth || String(strokeWidth)) > 0;
            if (!hasFill && !hasStroke)
                continue;
            const zone = (hasFill ? fillZone : strokeZone) ?? 'black';
            const elCtm = geom.getScreenCTM();
            const relMatrix = elCtm ? invRoot.multiply(elCtm) : new DOMMatrix();
            let localBox;
            try {
                localBox = geom.getBBox();
            }
            catch {
                localBox = new DOMRect(0, 0, 10, 10);
            }
            const strokePad = hasStroke ? strokeWidth * 0.5 : 0;
            const lx0 = localBox.x - strokePad;
            const ly0 = localBox.y - strokePad;
            const lx1 = localBox.x + localBox.width + strokePad;
            const ly1 = localBox.y + localBox.height + strokePad;
            // Transform the 4 corners of localBox by relMatrix to get exact bounds in SVG root coords
            const corners = [
                new DOMPoint(lx0, ly0).matrixTransform(relMatrix),
                new DOMPoint(lx1, ly0).matrixTransform(relMatrix),
                new DOMPoint(lx0, ly1).matrixTransform(relMatrix),
                new DOMPoint(lx1, ly1).matrixTransform(relMatrix),
            ];
            const minX = Math.min(...corners.map((p) => p.x));
            const maxX = Math.max(...corners.map((p) => p.x));
            const minY = Math.min(...corners.map((p) => p.y));
            const maxY = Math.max(...corners.map((p) => p.y));
            const cap = (node.getAttribute('stroke-linecap') || style.strokeLinecap || 'butt');
            const join = (node.getAttribute('stroke-linejoin') || style.strokeLinejoin || 'miter');
            const rawFillRule = (node.getAttribute('fill-rule') || style.fillRule || 'nonzero').toLowerCase();
            const fillRule = rawFillRule === 'evenodd' ? 'evenodd' : 'nonzero';
            items.push({
                tag: node.tagName.toLowerCase(),
                pathData,
                zone,
                hasFill,
                hasStroke,
                strokeWidth,
                strokeLinecap: cap === 'round' || cap === 'square' ? cap : 'butt',
                strokeLinejoin: join === 'round' || join === 'bevel' ? join : 'miter',
                fillRule,
                matrix: relMatrix,
                localBbox: { x: lx0, y: ly0, width: lx1 - lx0, height: ly1 - ly0 },
                svgBbox: { x: minX, y: minY, width: maxX - minX, height: maxY - minY },
                area: (maxX - minX) * (maxY - minY),
            });
        }
        return { title, vb, rawSvgWidthIn, rawSvgHeightIn, items };
    }
    finally {
        document.body.removeChild(host);
    }
}
/**
 * Parses an SVG string into discrete movable/scalable/rotatable SvgZoneObject items
 * and determines the card canvas rectangle (automatically preferring the blue background <rect>!).
 */
export function parseSvgIntoZones(svgText, fallbackName = 'Custom SVG') {
    const { title, vb, rawSvgWidthIn, rawSvgHeightIn, items } = extractSvgDocument(svgText, fallbackName);
    // Determine Card Canvas Rectangle:
    // Prefer the largest blue <rect> (as requested: "I want the canvas to be the size of the blue rectangle")!
    const blueRects = items.filter((it) => it.tag === 'rect' && it.zone === 'blue' && it.hasFill);
    let cardRect = { x: vb.x, y: vb.y, width: vb.w, height: vb.h };
    let bgItem = null;
    if (blueRects.length > 0) {
        bgItem = blueRects.reduce((best, cur) => (cur.area > best.area ? cur : best), blueRects[0]);
        cardRect = { ...bgItem.svgBbox };
    }
    const objects = items.map((it, idx) => {
        const isBackground = it === bgItem;
        const localX = it.svgBbox.x - cardRect.x;
        const localY = it.svgBbox.y - cardRect.y;
        const bbox = {
            x: localX,
            y: localY,
            width: it.svgBbox.width,
            height: it.svgBbox.height,
            cx: localX + it.svgBbox.width / 2,
            cy: localY + it.svgBbox.height / 2,
        };
        const m = it.matrix;
        return {
            id: `svg-obj-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            name: inferObjectName(title, idx, it.tag, it.zone, isBackground, it.hasStroke, it.hasFill, bbox, cardRect.width, cardRect.height),
            tag: it.tag,
            zone: it.zone,
            isBackground,
            visible: true,
            pathData: it.pathData,
            baseMatrix: [m.a, m.b, m.c, m.d, m.e, m.f],
            hasFill: it.hasFill,
            hasStroke: it.hasStroke,
            strokeWidth: it.strokeWidth,
            strokeLinecap: it.strokeLinecap,
            strokeLinejoin: it.strokeLinejoin,
            fillRule: it.fillRule,
            bbox,
            offsetX: 0,
            offsetY: 0,
            scale: 1,
            rotation: 0,
            strokeWidthScale: 1,
        };
    });
    // Compute physical artwork print size in inches for the cardRect from SVG root units (or clean 5" tall default)
    const cardAspect = cardRect.width / Math.max(1e-4, cardRect.height);
    let physWIn;
    let physHIn;
    if (rawSvgWidthIn && rawSvgHeightIn && vb.w > 0 && vb.h > 0) {
        physWIn = (cardRect.width / vb.w) * rawSvgWidthIn;
        physHIn = (cardRect.height / vb.h) * rawSvgHeightIn;
    }
    else if (rawSvgHeightIn && vb.h > 0) {
        physHIn = (cardRect.height / vb.h) * rawSvgHeightIn;
        physWIn = physHIn * cardAspect;
    }
    else if (rawSvgWidthIn && vb.w > 0) {
        physWIn = (cardRect.width / vb.w) * rawSvgWidthIn;
        physHIn = physWIn / Math.max(0.05, cardAspect);
    }
    else {
        physHIn = 5;
        physWIn = 5 * cardAspect;
    }
    const physicalSizeIn = {
        width: Math.max(0.5, Math.min(36, Number(physWIn.toFixed(3)))),
        height: Math.max(0.5, Math.min(36, Number(physHIn.toFixed(3)))),
    };
    return { title, cardRect, physicalSizeIn, objects };
}
/**
 * Parses an external SVG file into a SINGLE movable/scalable/rotatable SvgZoneObject layer
 * placed cleanly centered on the existing canvas without replacing the canvas or other layers!
 * Multi-shape SVGs remain grouped via `subPaths` (and can be split into individual shapes anytime).
 */
export function parseSvgAsLayerObject(svgText, fallbackName, cardRect, options = {}) {
    const { title, items } = extractSvgDocument(svgText, fallbackName);
    if (items.length === 0) {
        throw new Error(`No drawable vector shapes found in "${fallbackName}".`);
    }
    const minX = Math.min(...items.map((it) => it.svgBbox.x));
    const minY = Math.min(...items.map((it) => it.svgBbox.y));
    const maxX = Math.max(...items.map((it) => it.svgBbox.x + it.svgBbox.width));
    const maxY = Math.max(...items.map((it) => it.svgBbox.y + it.svgBbox.height));
    const srcW = Math.max(1e-3, maxX - minX);
    const srcH = Math.max(1e-3, maxY - minY);
    const srcCx = minX + srcW / 2;
    const srcCy = minY + srcH / 2;
    const fitFraction = options.fitFraction ?? 0.55;
    const fitScale = Math.min((cardRect.width * fitFraction) / srcW, (cardRect.height * fitFraction) / srcH);
    const targetCx = cardRect.x + cardRect.width / 2;
    const targetCy = cardRect.y + cardRect.height / 2;
    const placeM = new DOMMatrix()
        .translate(targetCx, targetCy)
        .scale(fitScale, fitScale)
        .translate(-srcCx, -srcCy);
    const mappedW = srcW * fitScale;
    const mappedH = srcH * fitScale;
    const bbox = {
        x: cardRect.width / 2 - mappedW / 2,
        y: cardRect.height / 2 - mappedH / 2,
        width: mappedW,
        height: mappedH,
        cx: cardRect.width / 2,
        cy: cardRect.height / 2,
    };
    // Determine dominant zone color by total area (and whether the SVG uses multiple distinct zones)
    const zoneAreas = { red: 0, green: 0, blue: 0, black: 0 };
    const distinctZones = new Set();
    for (const it of items) {
        zoneAreas[it.zone] += Math.max(1, it.area);
        distinctZones.add(it.zone);
    }
    const dominantZone = ['red', 'green', 'blue', 'black'].reduce((best, z) => (zoneAreas[z] > zoneAreas[best] ? z : best), items[0].zone);
    const subPaths = items.map((it) => {
        const m = placeM.multiply(it.matrix);
        return {
            pathData: it.pathData,
            baseMatrix: [m.a, m.b, m.c, m.d, m.e, m.f],
            zone: it.zone,
            hasFill: it.hasFill,
            hasStroke: it.hasStroke,
            strokeWidth: it.strokeWidth,
            strokeLinecap: it.strokeLinecap,
            strokeLinejoin: it.strokeLinejoin,
            fillRule: it.fillRule,
            localBbox: { ...it.localBbox },
        };
    });
    const first = subPaths[0];
    const isCompound = subPaths.length > 1;
    const anyFill = subPaths.some((s) => s.hasFill);
    const anyStroke = subPaths.some((s) => s.hasStroke);
    return {
        id: `svg-layer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: title || 'SVG Layer',
        tag: isCompound ? 'svg' : items[0].tag,
        zone: dominantZone,
        isBackground: false,
        visible: true,
        pathData: first.pathData,
        baseMatrix: first.baseMatrix,
        hasFill: isCompound ? anyFill : first.hasFill,
        hasStroke: isCompound ? anyStroke : first.hasStroke,
        strokeWidth: first.strokeWidth,
        strokeLinecap: first.strokeLinecap,
        strokeLinejoin: first.strokeLinejoin,
        fillRule: first.fillRule,
        subPaths: isCompound ? subPaths : undefined,
        useSubPathZones: isCompound && distinctZones.size > 1,
        bbox,
        offsetX: options.offsetX ?? 0,
        offsetY: options.offsetY ?? 0,
        scale: 1,
        rotation: 0,
        strokeWidthScale: 1,
    };
}
/**
 * Splits a compound multi-path SVG layer into individual movable SvgZoneObject layers
 * while keeping every sub-shape at its exact current on-canvas position, scale, and rotation!
 */
export function ungroupSvgZoneObject(obj, cardRect) {
    if (!obj.subPaths || obj.subPaths.length <= 1)
        return [obj];
    const userM = new DOMMatrix()
        .translate(cardRect.x, cardRect.y)
        .translate(obj.bbox.cx + obj.offsetX, obj.bbox.cy + obj.offsetY)
        .rotate(obj.rotation)
        .scale(obj.scale, obj.scale)
        .translate(-obj.bbox.cx, -obj.bbox.cy)
        .translate(-cardRect.x, -cardRect.y);
    return obj.subPaths.map((sub, idx) => {
        const subM = new DOMMatrix(sub.baseMatrix);
        const baked = userM.multiply(subM);
        const lb = sub.localBbox ?? { x: 0, y: 0, width: 10, height: 10 };
        const corners = [
            new DOMPoint(lb.x, lb.y).matrixTransform(baked),
            new DOMPoint(lb.x + lb.width, lb.y).matrixTransform(baked),
            new DOMPoint(lb.x, lb.y + lb.height).matrixTransform(baked),
            new DOMPoint(lb.x + lb.width, lb.y + lb.height).matrixTransform(baked),
        ];
        const minX = Math.min(...corners.map((p) => p.x));
        const maxX = Math.max(...corners.map((p) => p.x));
        const minY = Math.min(...corners.map((p) => p.y));
        const maxY = Math.max(...corners.map((p) => p.y));
        const localX = minX - cardRect.x;
        const localY = minY - cardRect.y;
        const w = Math.max(1e-3, maxX - minX);
        const h = Math.max(1e-3, maxY - minY);
        return {
            id: `svg-part-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            name: `${obj.name} #${idx + 1}`,
            tag: 'path',
            zone: obj.useSubPathZones ? sub.zone : obj.zone,
            isBackground: false,
            visible: obj.visible,
            pathData: sub.pathData,
            baseMatrix: [baked.a, baked.b, baked.c, baked.d, baked.e, baked.f],
            hasFill: sub.hasFill,
            hasStroke: sub.hasStroke,
            strokeWidth: sub.strokeWidth,
            strokeLinecap: sub.strokeLinecap,
            strokeLinejoin: sub.strokeLinejoin,
            fillRule: sub.fillRule,
            bbox: {
                x: localX,
                y: localY,
                width: w,
                height: h,
                cx: localX + w / 2,
                cy: localY + h / 2,
            },
            offsetX: 0,
            offsetY: 0,
            scale: 1,
            rotation: 0,
            strokeWidthScale: obj.strokeWidthScale,
        };
    });
}
/**
 * Returns the concrete vector parts to render/hit-test for an SvgZoneObject (handles both single-path
 * shapes and compound multi-path SVG layers uniformly).
 */
export function getObjectRenderParts(obj) {
    if (obj.subPaths && obj.subPaths.length > 0) {
        if (obj.useSubPathZones)
            return obj.subPaths;
        return obj.subPaths.map((sub) => ({ ...sub, zone: obj.zone }));
    }
    return [
        {
            pathData: obj.pathData,
            baseMatrix: obj.baseMatrix,
            zone: obj.zone,
            hasFill: obj.hasFill,
            hasStroke: obj.hasStroke,
            strokeWidth: obj.strokeWidth,
            strokeLinecap: obj.strokeLinecap,
            strokeLinejoin: obj.strokeLinejoin,
            fillRule: obj.fillRule,
        },
    ];
}
/**
 * Applies an SvgZoneObject's full transform (card normalization + interactive move/scale/rotate)
 * onto a Canvas2D context sized (canvasW, canvasH).
 */
export function applyZoneObjectTransform(ctx, obj, cardRect, canvasW, canvasH, overrideBaseMatrix) {
    const sx = canvasW / cardRect.width;
    const sy = canvasH / cardRect.height;
    // Step 1: Map card-local coords (0..cardW, 0..cardH) to canvas pixels (0..canvasW, 0..canvasH)
    ctx.scale(sx, sy);
    // Step 2: Interactive user transform around the object's center in card-local coords
    const cx = obj.bbox.cx + obj.offsetX;
    const cy = obj.bbox.cy + obj.offsetY;
    ctx.translate(cx, cy);
    if (Math.abs(obj.rotation) > 0.001) {
        ctx.rotate((obj.rotation * Math.PI) / 180);
    }
    if (Math.abs(obj.scale - 1) > 0.0005) {
        ctx.scale(obj.scale, obj.scale);
    }
    ctx.translate(-obj.bbox.cx, -obj.bbox.cy);
    // Step 3: Shift SVG root coords so cardRect origin sits at (0, 0)
    ctx.translate(-cardRect.x, -cardRect.y);
    // Step 4: Apply the object's original SVG CTM matrix
    const [a, b, c, d, e, f] = overrideBaseMatrix ?? obj.baseMatrix;
    ctx.transform(a, b, c, d, e, f);
}
/**
 * Pixel-exact Path2D hit-testing from topmost object down to bottommost.
 * Clicking a Red Spiral arm selects the Spiral; clicking any part of an added SVG layer selects that layer!
 */
export function hitTestZoneObject(objects, cardRect, canvasW, canvasH, px, py) {
    const tmp = document.createElement('canvas');
    tmp.width = 1;
    tmp.height = 1;
    const ctx = tmp.getContext('2d');
    const canvasScale = canvasW / Math.max(1e-4, cardRect.width);
    // Traverse from topmost (last painted) down to bottommost; skip locked background
    for (let i = objects.length - 1; i >= 0; i--) {
        const obj = objects[i];
        if (!obj.visible || obj.isBackground)
            continue;
        const parts = getObjectRenderParts(obj);
        for (const part of parts) {
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            applyZoneObjectTransform(ctx, obj, cardRect, canvasW, canvasH, part.baseMatrix);
            const path = new Path2D(part.pathData);
            let hit = false;
            if (part.hasFill && ctx.isPointInPath(path, px, py, part.fillRule ?? 'nonzero')) {
                hit = true;
            }
            if (!hit && part.hasStroke) {
                const [a, b, c, d] = part.baseMatrix;
                const matScale = Math.max(1e-5, Math.sqrt(Math.abs(a * d - b * c)) || Math.hypot(a, b));
                const pxPerLocal = canvasScale * Math.max(0.05, obj.scale) * matScale;
                const minHitWidth = 7 / Math.max(1e-5, pxPerLocal);
                ctx.lineWidth = Math.max(minHitWidth, part.strokeWidth * obj.strokeWidthScale);
                ctx.lineCap = part.strokeLinecap;
                ctx.lineJoin = part.strokeLinejoin;
                if (ctx.isPointInStroke(path, px, py)) {
                    hit = true;
                }
            }
            ctx.restore();
            if (hit)
                return obj;
        }
    }
    return null;
}
