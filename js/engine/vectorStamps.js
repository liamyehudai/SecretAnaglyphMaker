export const VECTOR_STAMPS = [
    { id: 'none', label: 'None' },
    { id: 'apple-worm', label: 'Apple & Worm' },
    { id: 'australia-map', label: 'Continent Map' },
    { id: 'compass', label: 'Compass Rose' },
    { id: 'key', label: 'Skeleton Key' },
    { id: 'heart', label: 'Heart' },
    { id: 'star', label: 'Star' },
    { id: 'skull', label: 'Skull' },
    { id: 'crown', label: 'Crown' },
    { id: 'lock', label: 'Padlock' },
    { id: 'map-pin', label: 'Location Pin' },
];
/**
 * Draws crisp vector artwork centered at (0,0) in a normalized [-100, 100] coordinate frame.
 */
export function drawVectorStamp(ctx, id, strokeOnly) {
    if (id === 'none')
        return;
    ctx.save();
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#000000';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = strokeOnly ? 6 : 5;
    const paint = () => {
        if (strokeOnly)
            ctx.stroke();
        else
            ctx.fill();
    };
    switch (id) {
        case 'apple-worm': {
            // Homage to Example 2's delicate line-art hidden apple with leaf & worm!
            ctx.lineWidth = strokeOnly ? 3.2 : 4.5;
            // Apple body
            ctx.beginPath();
            ctx.moveTo(0, -45);
            ctx.bezierCurveTo(-30, -72, -88, -50, -82, 8);
            ctx.bezierCurveTo(-76, 65, -36, 92, -10, 82);
            ctx.quadraticCurveTo(0, 76, 10, 82);
            ctx.bezierCurveTo(36, 92, 76, 65, 82, 8);
            ctx.bezierCurveTo(88, -50, 30, -72, 0, -45);
            ctx.closePath();
            if (strokeOnly)
                ctx.stroke();
            else {
                ctx.globalAlpha = 0.22;
                ctx.fill();
                ctx.globalAlpha = 1;
                ctx.stroke();
            }
            // Stem
            ctx.beginPath();
            ctx.moveTo(0, -48);
            ctx.quadraticCurveTo(6, -78, 22, -92);
            ctx.stroke();
            // Leaf
            ctx.beginPath();
            ctx.moveTo(2, -62);
            ctx.bezierCurveTo(-18, -94, -58, -92, -62, -68);
            ctx.bezierCurveTo(-36, -62, -14, -58, 2, -62);
            ctx.closePath();
            paint();
            // Cute worm peeking out right side
            ctx.beginPath();
            ctx.arc(54, -2, 8, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(58, -6);
            ctx.bezierCurveTo(86, -26, 96, -54, 78, -62);
            ctx.bezierCurveTo(64, -68, 56, -48, 70, -40);
            ctx.stroke();
            // Worm eye
            ctx.beginPath();
            ctx.arc(76, -53, 2.2, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'australia-map': {
            // Stylized Australia continent silhouette (homage to Example 3!)
            ctx.beginPath();
            ctx.moveTo(-78, -18);
            ctx.lineTo(-62, -46);
            ctx.lineTo(-34, -56);
            ctx.lineTo(-16, -72);
            ctx.lineTo(4, -64);
            ctx.lineTo(14, -46);
            ctx.lineTo(28, -50);
            ctx.lineTo(36, -80);
            ctx.lineTo(52, -52);
            ctx.lineTo(74, -22);
            ctx.lineTo(88, 12);
            ctx.lineTo(76, 46);
            ctx.lineTo(52, 62);
            ctx.lineTo(30, 56);
            ctx.lineTo(14, 34);
            ctx.lineTo(-18, 26);
            ctx.lineTo(-48, 36);
            ctx.lineTo(-76, 30);
            ctx.lineTo(-86, 4);
            ctx.closePath();
            paint();
            // Tasmania
            ctx.beginPath();
            ctx.moveTo(36, 72);
            ctx.lineTo(54, 72);
            ctx.lineTo(46, 90);
            ctx.closePath();
            paint();
            break;
        }
        case 'compass': {
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.arc(0, 0, 74, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, 0, 62, 0, Math.PI * 2);
            ctx.stroke();
            // 4-point star
            const drawNeedle = (angle, len, width) => {
                ctx.save();
                ctx.rotate(angle);
                ctx.beginPath();
                ctx.moveTo(0, -len);
                ctx.lineTo(width, 0);
                ctx.lineTo(0, len * 0.25);
                ctx.lineTo(-width, 0);
                ctx.closePath();
                paint();
                ctx.restore();
            };
            drawNeedle(0, 88, 16);
            drawNeedle(Math.PI / 2, 72, 13);
            drawNeedle(Math.PI, 72, 13);
            drawNeedle(-Math.PI / 2, 72, 13);
            ctx.beginPath();
            ctx.arc(0, 0, 9, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'key': {
            ctx.lineWidth = 8;
            // Bow
            ctx.beginPath();
            ctx.arc(-48, 0, 32, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(-48, 0, 14, 0, Math.PI * 2);
            ctx.stroke();
            // Shaft
            ctx.beginPath();
            ctx.moveTo(-16, 0);
            ctx.lineTo(84, 0);
            ctx.stroke();
            // Teeth
            ctx.beginPath();
            ctx.moveTo(50, 0);
            ctx.lineTo(50, 28);
            ctx.moveTo(68, 0);
            ctx.lineTo(68, 22);
            ctx.moveTo(82, 0);
            ctx.lineTo(82, 32);
            ctx.stroke();
            break;
        }
        case 'heart': {
            ctx.beginPath();
            ctx.moveTo(0, 78);
            ctx.bezierCurveTo(-96, 18, -92, -62, -42, -72);
            ctx.bezierCurveTo(-14, -78, 0, -48, 0, -36);
            ctx.bezierCurveTo(0, -48, 14, -78, 42, -72);
            ctx.bezierCurveTo(92, -62, 96, 18, 0, 78);
            ctx.closePath();
            paint();
            break;
        }
        case 'star': {
            ctx.beginPath();
            const spikes = 5;
            for (let i = 0; i < spikes * 2; i++) {
                const r = i % 2 === 0 ? 86 : 38;
                const a = (i * Math.PI) / spikes - Math.PI / 2;
                const x = Math.cos(a) * r;
                const y = Math.sin(a) * r;
                if (i === 0)
                    ctx.moveTo(x, y);
                else
                    ctx.lineTo(x, y);
            }
            ctx.closePath();
            paint();
            break;
        }
        case 'skull': {
            ctx.lineWidth = 7;
            ctx.beginPath();
            ctx.arc(0, -16, 62, Math.PI * 0.85, Math.PI * 0.15, false);
            ctx.lineTo(42, 46);
            ctx.lineTo(36, 76);
            ctx.lineTo(-36, 76);
            ctx.lineTo(-42, 46);
            ctx.closePath();
            ctx.stroke();
            // Eyes
            ctx.beginPath();
            ctx.arc(-24, -10, 16, 0, Math.PI * 2);
            ctx.arc(24, -10, 16, 0, Math.PI * 2);
            paint();
            // Nose
            ctx.beginPath();
            ctx.moveTo(0, 10);
            ctx.lineTo(-10, 30);
            ctx.lineTo(10, 30);
            ctx.closePath();
            paint();
            // Teeth
            for (const tx of [-20, -6, 8, 22]) {
                ctx.beginPath();
                ctx.moveTo(tx, 52);
                ctx.lineTo(tx, 76);
                ctx.stroke();
            }
            break;
        }
        case 'crown': {
            ctx.beginPath();
            ctx.moveTo(-76, 54);
            ctx.lineTo(-84, -32);
            ctx.lineTo(-38, 8);
            ctx.lineTo(0, -64);
            ctx.lineTo(38, 8);
            ctx.lineTo(84, -32);
            ctx.lineTo(76, 54);
            ctx.closePath();
            paint();
            ctx.fillRect(-76, 62, 152, 14);
            break;
        }
        case 'lock': {
            ctx.lineWidth = 10;
            // Shackle
            ctx.beginPath();
            ctx.arc(0, -34, 34, Math.PI, 0);
            ctx.lineTo(34, -4);
            ctx.moveTo(-34, -34);
            ctx.lineTo(-34, -4);
            ctx.stroke();
            // Body
            ctx.lineWidth = 7;
            ctx.beginPath();
            ctx.roundRect(-58, -6, 116, 86, 14);
            if (strokeOnly) {
                ctx.stroke();
            }
            else {
                ctx.fill();
                ctx.globalCompositeOperation = 'destination-out';
            }
            // Keyhole
            ctx.beginPath();
            ctx.arc(0, 28, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(-6, 34);
            ctx.lineTo(-10, 58);
            ctx.lineTo(10, 58);
            ctx.lineTo(6, 34);
            ctx.closePath();
            ctx.fill();
            break;
        }
        case 'map-pin': {
            ctx.beginPath();
            ctx.moveTo(0, 88);
            ctx.bezierCurveTo(-54, 30, -64, -10, -64, -26);
            ctx.arc(0, -26, 64, Math.PI, 0, false);
            ctx.bezierCurveTo(64, -10, 54, 30, 0, 88);
            ctx.closePath();
            if (strokeOnly) {
                ctx.stroke();
                ctx.beginPath();
                ctx.arc(0, -26, 24, 0, Math.PI * 2);
                ctx.stroke();
            }
            else {
                ctx.fill();
                ctx.globalCompositeOperation = 'destination-out';
                ctx.beginPath();
                ctx.arc(0, -26, 24, 0, Math.PI * 2);
                ctx.fill();
            }
            break;
        }
    }
    ctx.restore();
}
