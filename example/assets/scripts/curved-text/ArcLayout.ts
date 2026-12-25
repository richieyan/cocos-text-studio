// Layout in font units first, then fit the rotated ink (not the texture padding).
export interface Glyph {
    text: string;
    advance: number;
    kern: number;
    left: number;
    right: number;
    ascent: number;
    descent: number;
}
export interface ArcOptions {
    fontSize: number;
    spacing: number;
    angle: number;       // signed degrees from first glyph centre to last
    radius: number;      // 0 = derive radius from angle, otherwise signed design units
    tilt: number;        // 0 = upright, 1 = tangent
    maxWidth: number;
    maxHeight: number;
}
export interface Run {
    glyphs: Glyph[];
    em: number;
    mid: number;
    stroke: number;
    depth: number;
}
export type Pose = { index: number; x: number; y: number; rotation: number };
export type Layout = {
    poses: Pose[];
    width: number;
    height: number;
    scale: number;
    angle: number;
    radius: number;
};

export function clusters(text: string): string[] {
    const value = text.replace(/[\r\n\t]+/g, ' ').trim();
    const normalized = value.normalize ? value.normalize('NFC') : value;
    const Segmenter = typeof Intl !== 'undefined' && (Intl as any).Segmenter;
    if (Segmenter) {
        return Array.from(new Segmenter(undefined, { granularity: 'grapheme' }).segment(normalized),
            (part: { segment: string }) => part.segment);
    }
    // Older mini-game hosts: preserve combined accents, selectors and ZWJ emoji.
    const out: string[] = [];
    for (const cp of normalized) {
        const prev = out[out.length - 1];
        const n = cp.codePointAt(0)!;
        if (prev && (prev.endsWith('\u200d') || /[\u0300-\u036f\u200d\ufe00-\ufe0f]/.test(cp)
            || (n >= 0x1f3fb && n <= 0x1f3ff))) out[out.length - 1] += cp;
        else out.push(cp);
    }
    return out;
}

export function layoutArc(run: Run, options: ArcOptions): Layout {
    const { glyphs, em, stroke, depth, mid } = run;
    if (!Number.isFinite(options.fontSize) || options.fontSize <= 0) {
        throw new RangeError('fontSize must be positive and finite');
    }
    const unit = options.fontSize / em;
    const poses: Pose[] = [];
    let cursor = 0;
    for (const [index, g] of glyphs.entries()) {
        const punctuation = /^[！？：；，。、]$/.test(g.text);
        const advance = punctuation ? Math.min(g.advance, g.right - g.left + em * .12) : g.advance;
        cursor += g.kern;
        if (g.text.trim()) {
            // Keep equal cells for Han, natural bearings and pair kerning for Latin.
            const inset = punctuation || /^[\u3400-\u9fff]$/.test(g.text) ? advance / 2 : (g.left + g.right) / 2;
            poses.push({ index, x: cursor + inset, y: 0, rotation: 0 });
        }
        cursor += Math.max(advance * .5, advance + options.spacing / unit);
    }
    if (!poses.length) return { poses, width: 0, height: 0, scale: 1, radius: 0, angle: 0 };
    const first = poses[0].x, last = poses[poses.length - 1].x;
    const span = last - first;
    const degrees = options.radius ? span * unit / options.radius * 180 / Math.PI : options.angle;
    const angle = span > 0 ? Math.max(-180, Math.min(180, degrees)) : 0;
    const radians = angle * Math.PI / 180;
    const radius = radians ? span / radians : 0;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of poses) {
        const g = glyphs[p.index];
        const dx = p.x - (first + last) / 2;
        const t = radius ? dx / radius : 0;
        p.x = radius ? radius * Math.sin(t) : dx;
        // Half-angle formula avoids cancellation near zero curvature.
        p.y = -2 * radius * Math.sin(t / 2) ** 2;
        const turn = -t * options.tilt;
        p.rotation = turn * 180 / Math.PI;
        const cos = Math.cos(turn), sin = Math.sin(turn);
        const half = (g.right - g.left) / 2 + stroke;
        for (const x of [-half, half]) {
            for (const y of [g.ascent - mid + stroke, -g.descent - mid - stroke - depth]) {
                const px = p.x + x * cos - y * sin, py = p.y + x * sin + y * cos;
                minX = Math.min(minX, px); maxX = Math.max(maxX, px);
                minY = Math.min(minY, py); maxY = Math.max(maxY, py);
            }
        }
    }
    const w = maxX - minX, h = maxY - minY;
    const scale = Math.min(unit, options.maxWidth > 0 && w ? options.maxWidth / w : unit,
        options.maxHeight > 0 && h ? options.maxHeight / h : unit);
    for (const p of poses) {
        p.x = (p.x - (minX + maxX) / 2) * scale;
        p.y = (p.y - (minY + maxY) / 2) * scale;
    }
    return { poses, scale, width: w * scale, height: h * scale, angle, radius: radius * scale };
}

export type Motion = 'pop' | 'wave' | 'type' | 'together';
export interface MotionConfig {
    motion: Motion;
    duration: number;
    stagger: number;
    fontSize: number;
}
export interface GlyphTransform {
    scale?: number;
    x?: number;
    y?: number;
    rotation?: number;
    opacity?: number;
    tint?: string;
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Stagger applies only to visible glyphs. Spaces keep their advance but use no animation time. */
export function motionSeconds(layout: Layout, config: MotionConfig): number {
    const gaps = config.motion === 'together' ? 0 : Math.max(0, layout.poses.length - 1);
    return config.duration + gaps * config.stagger;
}

/** Sample a visible pose in the title's local space. Y points up and rotation is in degrees.
 * Read its optional edit with layout.poses[i].index, the index in the original grapheme run. */
export function glyphPose(layout: Layout, i: number, config: MotionConfig, fraction: number, edit?: GlyphTransform) {
    const p = layout.poses[i];
    const { motion, duration, stagger, fontSize } = config;
    const group = motion === 'together';
    const elapsed = clamp(fraction) * motionSeconds(layout, config);
    const t = fraction >= 1 ? 1 : clamp((elapsed - (group ? 0 : i * stagger)) / Math.max(.001, duration));
    const pop = 1 + 2.55 * (t - 1) ** 3 + 1.55 * (t - 1) ** 2;
    const k = motion === 'pop' || group ? pop : 1;
    const lift = motion === 'wave' ? Math.sin(t * Math.PI) * (1 - t) * fontSize * .56 : 0;
    const opacity = (edit?.opacity ?? 1) * (motion === 'type' ? +(t >= 1) : clamp(t * 5));
    return {
        x: p.x * (group ? k : 1) + (edit?.x ?? 0),
        y: p.y * (group ? k : 1) + (edit?.y ?? 0) + lift,
        rotation: p.rotation + (edit?.rotation ?? 0),
        scale: layout.scale * k * Math.max(0, edit?.scale ?? 1),
        opacity: clamp(opacity),
    };
}
