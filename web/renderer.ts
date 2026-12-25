import {
    glyphPose,
    layoutArc,
    motionSeconds,
    type ArcOptions,
    type GlyphTransform,
    type MotionConfig,
    type Layout,
} from '../example/assets/scripts/curved-text/ArcLayout';
import { buildAtlas, type Atlas, type LetterStyle } from '../example/assets/scripts/curved-text/GlyphAtlas';

type Config = ArcOptions & LetterStyle & MotionConfig;
type Edits = Record<number, GlyphTransform>;
type Pose = ReturnType<typeof glyphPose>;

// The two renderers share measurement, atlas pixels, circle geometry and the animation clock.
// Only the final quad draw differs between Canvas 2D and Creator's batched sprites.
export class CanvasTitle {
    atlas!: Atlas;
    layout!: Layout;
    config!: Config;
    edits!: Edits;
    private key = '';
    private tinted = new Map<number, { color: string; tile: HTMLCanvasElement }>();

    update(config: Config, edits: Edits, force = false) {
        const { text, family, weight, topColor, bottomColor, outlineColor, shadowColor, outline, depth } = config;
        const style = { text, family, weight, topColor, bottomColor, outlineColor, shadowColor, outline, depth };
        const key = JSON.stringify(style);
        if (force || key !== this.key) {
            this.atlas = buildAtlas(style);
            this.key = key;
            this.tinted.clear();
        }
        this.layout = layoutArc(this.atlas, config);
        this.config = config;
        this.edits = edits;
    }

    get seconds() {
        return motionSeconds(this.layout, this.config);
    }
    poses(progress: number) {
        return this.layout.poses.map(({ index }, i) =>
            glyphPose(this.layout, i, this.config, progress, this.edits[index])
        );
    }

    private source(index: number, face: boolean) {
        const { sheet, tiles, glyphs } = this.atlas;
        const { x, y, w, h } = tiles.get(glyphs[index].text)!;
        const top = y + (face ? sheet.height / 2 : 0);
        const color = this.edits[index]?.tint;
        if (!face || !color || color === '#ffffff') return { image: sheet, x, y: top, w, h };
        const prev = this.tinted.get(index);
        if (prev?.color === color) return { image: prev.tile, x: 0, y: 0, w, h };
        const tile = document.createElement('canvas');
        tile.width = w;
        tile.height = h;
        const ctx = tile.getContext('2d')!;
        ctx.drawImage(sheet, x, top, w, h, 0, 0, w, h);
        const pixels = ctx.getImageData(0, 0, w, h);
        const rgb = [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16) / 255);
        for (let i = 0; i < pixels.data.length; i += 4) {
            for (let j = 0; j < 3; j++) pixels.data[i + j] *= rgb[j];
        }
        ctx.putImageData(pixels, 0, 0);
        this.tinted.set(index, { color, tile });
        return { image: tile, x: 0, y: 0, w, h };
    }

    private paint(c: CanvasRenderingContext2D, poses: Pose[]) {
        for (const face of [false, true]) {
            if (!face && !this.atlas.stroke && !this.atlas.depth) continue;
            poses.forEach((p, i) => {
                if (p.opacity <= 0 || p.scale <= 0) return;
                const { image, x, y, w, h } = this.source(this.layout.poses[i].index, face);
                c.save();
                c.translate(p.x, -p.y);
                c.rotate((-p.rotation * Math.PI) / 180);
                c.scale(p.scale, p.scale);
                c.globalAlpha = p.opacity;
                c.drawImage(image, x, y, w, h, -w / 2, -h / 2, w, h);
                c.restore();
            });
        }
    }

    render(canvas: HTMLCanvasElement, progress = 1, guides = false, selected = -1) {
        const c = canvas.getContext('2d')!;
        const scale = canvas.width / 960;
        c.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
        c.clearRect(-480, -270, 960, 540);
        const poses = this.poses(progress);
        this.paint(c, poses);
        c.save();
        if (guides) {
            c.strokeStyle = '#e9f5ffbd';
            c.lineWidth = 1.5;
            c.setLineDash([6, 6]);
            const { width, height } = this.layout;
            c.strokeRect(-width / 2, -height / 2, width, height);
            c.beginPath();
            c.moveTo(0, -270);
            c.lineTo(0, 270);
            c.moveTo(-480, 0);
            c.lineTo(480, 0);
            c.stroke();
            c.setLineDash([]);
            c.strokeStyle = '#61f5df';
            c.lineWidth = 2;
            c.beginPath();
            for (const p of poses) c.lineTo(p.x, -p.y);
            c.stroke();
        }
        poses.forEach((p, i) => {
            const active = selected === this.layout.poses[i].index;
            if (!active && !guides) return;
            c.beginPath();
            c.arc(p.x, -p.y, active ? 8 : 4, 0, Math.PI * 2);
            c.fillStyle = active ? '#a68eff' : '#61f5df';
            c.fill();
            c.strokeStyle = active ? 'white' : '#113f4d';
            c.lineWidth = 2;
            c.stroke();
        });
        c.restore();
    }

    // Fit rotated tiles at their edited positions, even if they extend beyond the preview.
    png(scale = 2) {
        const poses = this.poses(1);
        let left = Infinity,
            top = Infinity,
            right = -Infinity,
            bottom = -Infinity;
        poses.forEach((p, i) => {
            if (p.opacity <= 0 || p.scale <= 0) return;
            const { w, h } = this.source(this.layout.poses[i].index, true);
            const t = (p.rotation * Math.PI) / 180;
            const dx = ((Math.abs(w * Math.cos(t)) + Math.abs(h * Math.sin(t))) * p.scale) / 2;
            const dy = ((Math.abs(w * Math.sin(t)) + Math.abs(h * Math.cos(t))) * p.scale) / 2;
            left = Math.min(left, p.x - dx);
            right = Math.max(right, p.x + dx);
            top = Math.min(top, -p.y - dy);
            bottom = Math.max(bottom, -p.y + dy);
        });
        if (!Number.isFinite(left)) throw Error('请先输入可见的文字');
        const canvas = document.createElement('canvas');
        const w = Math.ceil((right - left + 4) * scale),
            h = Math.ceil((bottom - top + 4) * scale);
        if (w * h > 16777216 || Math.max(w, h) > 8192) throw Error('导出尺寸过大，请缩小字号或单字缩放');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d')!;
        ctx.setTransform(scale, 0, 0, scale, scale * (2 - left), scale * (2 - top));
        this.paint(ctx, poses);
        return new Promise<Blob>((resolve, reject) =>
            canvas.toBlob((blob) => (blob ? resolve(blob) : reject(Error('PNG 导出失败'))), 'image/png')
        );
    }
}
