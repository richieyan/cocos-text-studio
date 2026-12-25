import { _decorator, Color, Component, Node, Rect, Size, Sprite, SpriteFrame, Texture2D, tween, Tween } from 'cc';
import {
    glyphPose, layoutArc, motionSeconds, type ArcOptions, type GlyphTransform,
    type Layout, type Motion, type MotionConfig, type Run,
} from './ArcLayout';
import { buildAtlas, type LetterStyle } from './GlyphAtlas';

const { ccclass, property } = _decorator;
export type { GlyphTransform, Motion } from './ArcLayout';
export interface TitleConfig extends LetterStyle, ArcOptions, MotionConfig {}

type Pair = { back: Sprite; face: Sprite };
type Frames = { back: SpriteFrame; face: SpriteFrame };

function layer(parent: Node, name: string) {
    const node = new Node(name);
    node.layer = parent.layer;
    node.parent = parent;
    return node;
}

function part(parent: Node, name: string) {
    const sprite = layer(parent, name).addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.TRIMMED;
    return sprite;
}

/** Single-line titles. Attach to an empty UI node, then configure after fonts load.
 * Uses the engine's batched Sprite quads, with no private assembler dependencies. */
@ccclass('CurvedSingleText')
export class CurvedSingleText extends Component implements TitleConfig {
    @property text = 'Title';
    @property family = 'sans-serif';
    @property weight = 700;
    @property fontSize = 70;
    @property spacing = 4;
    @property angle = 10;
    @property radius = 0;
    @property tilt = 1;
    @property maxWidth = 454;
    @property maxHeight = 148;
    @property topColor = '#fffef4';
    @property bottomColor = '#ffeeb4';
    @property outlineColor = '#176878';
    @property shadowColor = '#103b50';
    @property outline = .074;
    @property depth = .065;
    @property duration = .42;
    @property stagger = .055;
    motion: Motion = 'pop';

    private key = '';
    private texture?: Texture2D;
    private frames = new Map<string, Frames>();
    private run?: Run;
    private backLayer?: Node;
    private faceLayer?: Node;
    private parts: Pair[] = [];
    private overrides = new Map<number, GlyphTransform>();
    private color = new Color();
    private timeline?: Tween<{ t: number }>;
    private fraction = 1;
    private uploads = 0;
    private result: Layout = { poses: [], width: 0, height: 0, scale: 1, angle: 0, radius: 0 };

    get layout(): Readonly<Layout> { return this.result; }
    get characters() { return this.run?.glyphs.map(g => g.text) ?? []; }
    get progress() { return this.fraction; }
    get playing() { return !!this.timeline; }
    get stats() {
        const t = this.texture;
        return { uploads: this.uploads, glyphs: this.result.poses.length, unique: this.frames.size,
            width: t?.width ?? 0, height: t?.height ?? 0, bytes: t ? t.width * t.height * 4 : 0 };
    }

    start() { if (!this.run) this.refresh(); }

    configure(patch: Partial<TitleConfig>) {
        Object.assign(this, patch);
        this.refresh();
    }

    /** Set force after the host finishes registering a previously unavailable font. */
    refresh(force = false) {
        const { text, family, weight, topColor, bottomColor, outlineColor, shadowColor, outline, depth } = this;
        const style = { text, family, weight, topColor, bottomColor, outlineColor, shadowColor, outline, depth };
        const key = JSON.stringify(style);
        if (!this.run || this.key !== key || force) {
            this.rasterize(style);
            this.key = key;
        }
        this.result = layoutArc(this.run!, this);
        this.draw();
    }

    private rasterize(style: LetterStyle) {
        const { sheet, tiles, ...run } = buildAtlas(style);
        const tex = new Texture2D();
        tex.reset({ width: sheet.width, height: sheet.height, format: Texture2D.PixelFormat.RGBA8888 });
        try {
            tex.uploadData(sheet);
        } catch (error) {
            tex.destroy();
            throw error;
        }
        this.uploads++;
        const frames = new Map<string, Frames>();
        for (const [letter, { x, y, w, h }] of tiles) {
            const make = (offset: number) => {
                const frame = new SpriteFrame();
                frame.reset({ texture: tex, rect: new Rect(x, y + offset, w, h), originalSize: new Size(w, h) });
                frame.packable = false;
                return frame;
            };
            frames.set(letter, { back: make(0), face: make(sheet.height / 2) });
        }
        sheet.width = sheet.height = 1;
        this.backLayer ??= layer(this.node, 'Contour');
        this.faceLayer ??= layer(this.node, 'Lettering');
        this.backLayer.active = !!(run.stroke || run.depth);
        let used = 0;
        for (const g of run.glyphs) {
            const pair = frames.get(g.text);
            if (!pair) continue;
            const p = this.parts[used] ?? (this.parts[used] = {
                back: part(this.backLayer, 'Edge'), face: part(this.faceLayer, 'Ink'),
            });
            p.back.spriteFrame = pair.back;
            p.face.spriteFrame = pair.face;
            used++;
        }
        for (let i = used; i < this.parts.length; i++) {
            const p = this.parts[i];
            p.back.node.active = p.face.node.active = false;
            p.back.spriteFrame = p.face.spriteFrame = null;
        }
        if (this.run?.glyphs.map(g => g.text).join('') !== run.glyphs.map(g => g.text).join('')) this.overrides.clear();
        this.disposeAtlas();
        this.frames = frames;
        this.texture = tex;
        this.run = run;
    }

    /** Indices refer to graphemes in the trimmed line, including internal spaces. */
    setGlyph(index: number, edit: GlyphTransform | null) {
        if (edit) this.overrides.set(index, { ...edit });
        else this.overrides.delete(index);
        this.draw();
    }

    clearGlyphs() {
        this.overrides.clear();
        this.draw();
    }

    get seconds() {
        return motionSeconds(this.result, this);
    }

    play() {
        this.stop();
        this.fraction = 0;
        this.draw();
        const clock = { t: 0 };
        this.timeline = tween(clock).to(this.seconds, { t: 1 }, {
            onUpdate: () => { this.fraction = clock.t; this.draw(); },
        }).call(() => { this.fraction = 1; this.draw(); this.timeline = undefined; }).start();
    }

    private stop() {
        this.timeline?.stop();
        this.timeline = undefined;
    }

    seek(fraction: number) {
        this.stop();
        this.fraction = Math.max(0, Math.min(1, fraction));
        this.draw();
    }

    private draw() {
        const { poses } = this.result;
        for (let i = 0; i < poses.length; i++) {
            const pair = this.parts[i];
            const edit = this.overrides.get(poses[i].index);
            const { x, y, rotation, scale, opacity } = glyphPose(this.result, i, this, this.fraction, edit);
            const show = opacity > 0 && scale > 0;
            const back = pair.back.node, face = pair.face.node;
            back.active = face.active = show;
            if (!show) continue;
            back.setPosition(x, y, 0);
            face.setPosition(x, y, 0);
            back.angle = face.angle = rotation;
            back.setScale(scale, scale, 1);
            face.setScale(scale, scale, 1);
            const alpha = Math.round(opacity * 255);
            this.color.set(255, 255, 255, alpha);
            pair.back.color = this.color;
            if (edit?.tint) {
                this.color.fromHEX(edit.tint);
                this.color.a = alpha;
            }
            pair.face.color = this.color;
        }
    }

    private disposeAtlas() {
        for (const { back, face } of this.frames.values()) {
            back.destroy();
            face.destroy();
        }
        this.frames.clear();
        this.texture?.destroy();
        this.texture = undefined;
    }

    onDisable() {
        if (this.timeline) this.seek(1);
    }

    onDestroy() {
        this.stop();
        this.backLayer?.destroy();
        this.faceLayer?.destroy();
        this.disposeAtlas();
    }
}
