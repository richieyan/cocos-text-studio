import { clusters, type Glyph, type Run } from './ArcLayout';

export interface LetterStyle {
    text: string;
    family: string;
    weight: number;
    topColor: string;
    bottomColor: string;
    outlineColor: string;
    shadowColor: string;
    outline: number;   // outer thickness in em
    depth: number;     // extrusion in em
}
export interface Tile { x: number; y: number; w: number; h: number }
export interface Atlas extends Run {
    sheet: HTMLCanvasElement;
    tiles: Map<string, Tile>;
}

function facePaint(c: CanvasRenderingContext2D, style: LetterStyle, top: number, bottom: number) {
    if (style.topColor === style.bottomColor || !c.createLinearGradient) return style.topColor;
    try {
        const paint = c.createLinearGradient(0, top, 0, bottom);
        paint.addColorStop(0, style.topColor);
        paint.addColorStop(.36, style.topColor);
        paint.addColorStop(1, style.bottomColor);
        return paint;
    } catch {
        // Some native adapters expose the Canvas gradient API without implementing it.
        return style.topColor;
    }
}

export function buildAtlas(style: LetterStyle): Atlas {
    // The font size on screen is independent of raster resolution. Reuse this atlas
    // for changes to size, spacing, curvature, orientation and animation.
    const em = 112;
    const letters = clusters(style.text);
    if (letters.length > 80) throw new RangeError('CurvedSingleText supports up to 80 graphemes per title');
    const sheet = document.createElement('canvas');
    const c = sheet.getContext('2d');
    if (!c) throw new Error('CurvedSingleText requires a Canvas 2D context');
    const font = style.weight + ' ' + em + 'px ' + style.family;
    c.font = font;
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    const shapes = new Map<string, Glyph>();
    const substitutes = new Map<string, string>();
    const glyphs: Glyph[] = [];
    let ascent = 0, descent = 0;
    for (const text of letters) {
        let shape = shapes.get(text);
        if (!shape) {
            let m = c.measureText(text);
            // Width-only canvases cannot locate the ink inside a full-width punctuation cell.
            // Keep grapheme indices and atlas keys intact when substituting the narrower glyph.
            if ((text === '！' || text === '？') && !(m.actualBoundingBoxLeft + m.actualBoundingBoxRight > 0)) {
                const glyph = text === '！' ? '!' : '?';
                substitutes.set(text, glyph);
                m = c.measureText(glyph);
            }
            const ink = m.actualBoundingBoxLeft + m.actualBoundingBoxRight > 0;
            const vertical = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent > 0;
            shape = {
                text, advance: m.width, kern: 0,
                left: ink ? -m.actualBoundingBoxLeft : 0, right: ink ? m.actualBoundingBoxRight : m.width,
                ascent: vertical ? m.actualBoundingBoxAscent : em * .88,
                descent: vertical ? m.actualBoundingBoxDescent : em * .12,
            };
            if (text.trim()) {
                ascent = Math.max(ascent, shape.ascent);
                descent = Math.max(descent, shape.descent);
            }
            shapes.set(text, shape);
        }
        const prev = glyphs[glyphs.length - 1];
        const kern = prev && /^[a-zA-Z0-9]{2}$/.test(prev.text + text)
            ? c.measureText(prev.text + text).width - prev.advance - shape.advance : 0;
        glyphs.push({ ...shape, kern });
    }
    const mid = (ascent - descent) / 2;
    if (![style.outline, style.depth].every(v => Number.isFinite(v) && v >= 0)) {
        throw new RangeError('outline and depth must be finite, non-negative em values');
    }
    const stroke = Math.round(em * style.outline), depth = Math.round(em * style.depth);
    // Store each unique glyph once in two planes. Draw all outlines before any
    // faces, so tight kerning never puts the next stroke over a previous letter.
    const tiles = new Map<string, Tile>();
    const h = 2 * Math.ceil((ascent + descent) / 2 + stroke + depth + 4);
    let x = 0, y = 0, width = 1;
    const sizes = Array.from(shapes.values()).filter(g => g.text.trim()).map(g => ({
        text: g.text, w: 2 * Math.ceil((g.right - g.left) / 2 + stroke + 4),
    }));
    const total = sizes.reduce((sum, g) => sum + g.w, 0);
    const row = Math.min(2048, Math.max(512, Math.ceil(Math.sqrt(2 * h * total) * 1.25)));
    for (const tile of sizes) {
        if (x && x + tile.w > row) { y += h; x = 0; }
        tiles.set(tile.text, { x, y, w: tile.w, h });
        x += tile.w;
        width = Math.max(width, x);
    }
    if (width > 2048 || (y + h) * 2 > 2048) throw new RangeError('Title atlas exceeds 2048px');
    sheet.width = width;
    sheet.height = (y + h) * 2;
    c.font = font;
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    c.lineJoin = 'round';
    for (const [text, tile] of tiles) {
        const g = shapes.get(text)!;
        const glyph = substitutes.get(text) ?? text;
        const px = tile.x + tile.w / 2 - (g.left + g.right) / 2;
        const base = tile.y + h / 2 + mid;
        if (stroke || depth) {
            c.strokeStyle = c.fillStyle = style.shadowColor;
            c.lineWidth = Math.max(1, 2 * stroke);
            for (let d = depth; d >= 0; d -= Math.max(stroke, 1)) {
                if (stroke) c.strokeText(glyph, px, base + d);
                if (depth) c.fillText(glyph, px, base + d);
            }
            if (stroke) {
                c.strokeStyle = style.outlineColor;
                c.lineWidth = stroke * 2;
                c.strokeText(glyph, px, base);
            }
        }
        const top = base + sheet.height / 2;
        c.fillStyle = facePaint(c, style, top - ascent, top + descent);
        c.fillText(glyph, px, top);
    }
    return { glyphs, tiles, sheet, em, stroke, depth, mid };
}
