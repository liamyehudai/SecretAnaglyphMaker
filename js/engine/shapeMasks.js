/**
 * Traces the requested shape mask path onto a 2D canvas context.
 * Inspired by Example 5 (speech bubble) and Example 2 (circular badge).
 */
export function traceShapeMask(ctx, shape, width, height, marginRatio) {
    const m = Math.min(width, height) * marginRatio;
    const x = m;
    const y = m;
    const w = width - m * 2;
    const h = height - m * 2;
    const cx = width / 2;
    const cy = height / 2;
    ctx.beginPath();
    switch (shape) {
        case 'rectangle': {
            ctx.rect(x, y, w, h);
            break;
        }
        case 'rounded-card': {
            const r = Math.min(w, h) * 0.08;
            ctx.roundRect(x, y, w, h, r);
            break;
        }
        case 'circle': {
            const radius = Math.min(w, h) * 0.48;
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            break;
        }
        case 'speech-bubble': {
            // Example 5 style organic speech bubble with swept lower-left tail
            const rx = w * 0.46;
            const ry = h * 0.41;
            const bcx = cx + w * 0.02;
            const bcy = cy - h * 0.04;
            const startAngle = Math.PI * 0.78;
            const endAngle = Math.PI * 0.61;
            ctx.ellipse(bcx, bcy, rx, ry, 0, startAngle, endAngle + Math.PI * 2, false);
            // Swept tail pointing bottom-left
            const tailTipX = bcx - rx * 0.88;
            const tailTipY = bcy + ry * 1.14;
            const tailInnerX = bcx - rx * 0.56;
            const tailInnerY = bcy + ry * 0.92;
            const startX = bcx + rx * Math.cos(startAngle);
            const startY = bcy + ry * Math.sin(startAngle);
            ctx.quadraticCurveTo(tailInnerX, tailInnerY, tailTipX, tailTipY);
            ctx.quadraticCurveTo(bcx - rx * 0.68, bcy + ry * 0.86, startX, startY);
            ctx.closePath();
            break;
        }
        case 'heart': {
            const s = Math.min(w, h) * 0.46;
            const topY = cy - s * 0.35;
            ctx.moveTo(cx, cy + s * 0.92);
            ctx.bezierCurveTo(cx - s * 1.25, cy + s * 0.22, cx - s * 1.05, topY - s * 0.65, cx, topY);
            ctx.bezierCurveTo(cx + s * 1.05, topY - s * 0.65, cx + s * 1.25, cy + s * 0.22, cx, cy + s * 0.92);
            ctx.closePath();
            break;
        }
        case 'star': {
            const spikes = 5;
            const outerR = Math.min(w, h) * 0.48;
            const innerR = outerR * 0.46;
            let rot = -Math.PI / 2;
            const step = Math.PI / spikes;
            ctx.moveTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
            for (let i = 0; i < spikes; i++) {
                rot += step;
                ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
                rot += step;
                ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
            }
            ctx.closePath();
            break;
        }
        case 'hexagon': {
            const r = Math.min(w, h) * 0.48;
            for (let i = 0; i < 6; i++) {
                const angle = (Math.PI / 3) * i - Math.PI / 6;
                const px = cx + r * Math.cos(angle);
                const py = cy + r * Math.sin(angle);
                if (i === 0)
                    ctx.moveTo(px, py);
                else
                    ctx.lineTo(px, py);
            }
            ctx.closePath();
            break;
        }
    }
}
/**
 * Generates an alpha mask Uint8ClampedArray (0 outside shape, 255 inside shape)
 */
export function createShapeMaskBuffer(shape, width, height, marginRatio) {
    if (shape === 'rectangle' && marginRatio <= 0.001)
        return null;
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    traceShapeMask(ctx, shape, width, height, marginRatio);
    ctx.fill();
    const data = ctx.getImageData(0, 0, width, height).data;
    const alpha = new Uint8ClampedArray(width * height);
    for (let i = 0; i < width * height; i++) {
        alpha[i] = data[i * 4 + 3];
    }
    return alpha;
}
