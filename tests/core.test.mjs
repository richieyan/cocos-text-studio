import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

// Run the TypeScript files directly, including on Node releases without type stripping.
const modules = new Map();
function load(name, dependencies = {}, globals = {}) {
    if (!modules.has(name)) {
        const url = new URL('../example/assets/scripts/curved-text/' + name + '.ts', import.meta.url);
        const result = ts.transpileModule(readFileSync(url, 'utf8'), {
            compilerOptions: {
                module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, experimentalDecorators: true,
            },
        });
        modules.set(name, result.outputText);
    }
    const api = {};
    const run = new Function('exports', 'require', ...Object.keys(globals), modules.get(name));
    run(api, key => dependencies[key], ...Object.values(globals));
    return api;
}
const arc = load('ArcLayout');
const { layoutArc, clusters, glyphPose, motionSeconds } = arc;

function glyph(text, metrics = {}) {
    return { text, advance: 100, kern: 0, left: 10, right: 90, ascent: 80, descent: 20, ...metrics };
}
function layout(glyphs, options = {}, metrics = {}) {
    return layoutArc({ glyphs, em: 100, mid: 30, stroke: 0, depth: 0, ...metrics }, {
        fontSize: 100, spacing: 0, angle: 0, radius: 0, tilt: 1, maxWidth: 0, maxHeight: 0, ...options,
    });
}
function near(actual, expected) {
    assert.ok(Math.abs(actual - expected) < 1e-7, `expected ${expected}, got ${actual}`);
}

test('empty and blank runs have no bounds, a lone glyph stays centred and upright', () => {
    for (const glyphs of [[], [glyph(' ')]]) {
        const line = layout(glyphs, { angle: 90 });
        assert.deepEqual(line.poses, []);
        assert.equal(line.width + line.height, 0);
    }
    const line = layout([glyph('A')], { angle: 80, radius: 250 });
    const [pose] = line.poses;
    near(pose.x, 0);
    near(pose.y, 0);
    near(pose.rotation, 0);
    near(line.width, 80);
    near(line.height, 100);
    assert.throws(() => layout([glyph('A')], { fontSize: 0 }), /fontSize/);
});

const han = Array.from('文字工作室', c => glyph(c));
test('glyph centres lie on a signed circle, with rotations tangent to the arc', () => {
    for (const sign of [1, -1]) {
        const line = layout(han, { angle: sign * 120 });
        const radius = sign * 400 / (2 * Math.PI / 3);
        near(line.radius, radius);
        const middle = line.poses[2];
        for (const [i, p] of line.poses.entries()) {
            const dx = p.x - middle.x, dy = p.y - middle.y + radius;
            near(Math.hypot(dx, dy), Math.abs(radius));
            near(p.rotation, sign * (2 - i) * 30);
            const radians = p.rotation * Math.PI / 180;
            near(dx * Math.cos(radians) + dy * Math.sin(radians), 0);
        }
    }
});

test('radius overrides angle in design units, tilt controls orientation independently', () => {
    for (const radius of [200, -200]) {
        const options = { fontSize: 50, angle: 12, radius };
        const line = layout(han, options);
        near(line.radius, radius);
        near(line.angle, Math.sign(radius) * 180 / Math.PI);
        for (const tilt of [0, .5]) {
            const { poses } = layout(han, { ...options, tilt });
            for (const [i, p] of poses.entries()) {
                near(p.rotation, line.poses[i].rotation * tilt);
                near(p.x - poses[2].x, line.poses[i].x - line.poses[2].x);
                near(p.y - poses[2].y, line.poses[i].y - line.poses[2].y);
            }
        }
    }
});

test('Han keeps equal pitch, punctuation uses its visible width and spacing is in design units', () => {
    const line = layout([glyph('星'), glyph('天', { left: 25, right: 75 }), glyph('空'),
        glyph('！', { left: 5, right: 15 })], { fontSize: 50, spacing: 3 });
    const [a, b, c, d] = line.poses;
    near(b.x - a.x, 53);
    near(c.x - b.x, 53);
    near(d.x - c.x, (50 + 5 + 6) * .5 + 3);
    near(a.x - 20, -line.width / 2);
    near(d.x + 2.5, line.width / 2);
    for (const p of line.poses) near(p.y, 0);
});

test('Latin kerning, asymmetric bearings and space advances survive layout', () => {
    const line = layout([glyph('A', { advance: 90, left: 0, right: 80 }),
        glyph('V', { kern: -8, left: 5, right: 55 })]);
    near(line.poses[1].x - line.poses[0].x, 72);
    const spaced = layout([glyph('A'), glyph(' ', { advance: 40 }), glyph('B')]);
    assert.deepEqual(spaced.poses.map(p => p.index), [0, 2]);
    near(spaced.poses[1].x - spaced.poses[0].x, 140);
});

test('fitting a long title keeps rotated ink, outline and shadow inside both limits', () => {
    const glyphs = Array.from('Lettering '.repeat(7).trim(), c => glyph(c));
    for (const [maxWidth, maxHeight] of [[320, 200], [600, 65]]) {
        const line = layout(glyphs, { angle: 105, maxWidth, maxHeight }, { stroke: 6, depth: 14 });
        assert.ok(line.scale > 0 && line.scale < 1);
        near(Math.max(line.width / maxWidth, line.height / maxHeight), 1);
        for (const p of line.poses) {
            const angle = p.rotation * Math.PI / 180;
            for (const x of [-46, 46]) for (const y of [-70, 56]) {
                const px = p.x + line.scale * (x * Math.cos(angle) - y * Math.sin(angle));
                const py = p.y + line.scale * (x * Math.sin(angle) + y * Math.cos(angle));
                assert.ok(Math.abs(px) <= line.width / 2 + 1e-7);
                assert.ok(Math.abs(py) <= line.height / 2 + 1e-7);
            }
        }
    }
});

test('grapheme segmentation preserves accents and joined emoji even without Intl', () => {
    for (const split of [clusters, load('ArcLayout', {}, { Intl: undefined }).clusters]) {
        assert.deepEqual(split('  e\u0301x\u0301\r\n\t文👩🏽‍💻❤️ '), ['é', 'x\u0301', ' ', '文', '👩🏽‍💻', '❤️']);
    }
});

const clock = { duration: .5, stagger: .25, fontSize: 100 };
test('space advances consume no stagger, typewriter reveals use visible indices', () => {
    const line = layout([glyph('A'), glyph(' '), glyph('B')]);
    const timing = { ...clock, motion: 'type' };
    near(motionSeconds(line, timing), .75);
    assert.equal(glyphPose(line, 0, timing, .5).opacity, 0);
    assert.equal(glyphPose(line, 0, timing, .8).opacity, 1);
    assert.equal(glyphPose(line, 1, timing, .8).opacity, 0);
    assert.equal(glyphPose(line, 1, timing, 1).opacity, 1);
});

test('pop, wave and together follow separate trajectories and share the same final edit', () => {
    const line = layout(han, { angle: 45 });
    const base = line.poses[0];
    const sample = (motion, t, edit) => glyphPose(line, 0, { ...clock, motion }, t, edit);
    near(motionSeconds(line, { ...clock, motion: 'together' }), .5);
    const group = sample('together', .25);
    near(group.x, base.x * group.scale);
    near(group.y, base.y * group.scale);
    assert.ok(sample('pop', .2).scale > 1);
    near(sample('pop', .2).x, base.x);
    assert.ok(sample('wave', .2).y > base.y);
    for (const motion of ['type', 'pop', 'wave', 'together']) {
        const edit = { x: 3, y: -4, opacity: .3, scale: 1.1, rotation: 3 };
        assert.equal(sample(motion, 0, edit).opacity, 0);
        const end = sample(motion, 1, edit);
        assert.deepEqual(end, {
            x: base.x + 3, y: base.y - 4, scale: 1.1, opacity: .3, rotation: base.rotation + 3,
        });
        assert.deepEqual(sample(motion, 2, edit), end);
    }
});

const style = {
    family: 'sans-serif', weight: 700, outline: .07, depth: .06,
    topColor: '#ffffff', bottomColor: '#ffeebb', shadowColor: '#000000', outlineColor: '#226688',
};
function atlasAPI(measureText) {
    const fills = [];
    const ctx = {
        measureText, strokeText() {},
        fillText(glyph, x, y) { fills.push({ glyph, x, y, color: this.fillStyle }); },
    };
    const document = { createElement: () => ({ getContext: () => ctx }) };
    return { fills, ...load('GlyphAtlas', { './ArcLayout': arc }, { document }) };
}

test('atlas centres ink, keeps one baseline across rows and separates front and back planes', () => {
    const { buildAtlas, fills } = atlasAPI(text => ({
        width: 112, actualBoundingBoxAscent: 96, actualBoundingBoxDescent: 8,
        actualBoundingBoxLeft: text === '！' ? -15 : -6,
        actualBoundingBoxRight: text === '！' ? 31 : 106,
    }));
    const run = buildAtlas({ ...style, text: '天地日月风雨山川星辰！' });
    const face = fills.filter(p => p.color === style.topColor);
    assert.equal(face.length, 11);
    const last = run.tiles.get('！');
    near(face.at(-1).x + (15 + 31) / 2, last.x + last.w / 2);
    assert.ok(last.y > 0);
    for (const p of face) {
        near(p.y - run.tiles.get(p.glyph).y, face[0].y);
        assert.ok(p.y > run.sheet.height / 2);
    }
});

test('width-only hosts get compact punctuation, stable keys, solid fill and duplicate tile reuse', () => {
    const { buildAtlas, fills } = atlasAPI(text => ({ width: text === '!' ? 24 : 112 }));
    const run = buildAtlas({ ...style, text: '好好！' });
    assert.equal(run.tiles.size, 2);
    assert.equal(run.glyphs[2].text, '！');
    assert.equal(run.glyphs[2].advance, 24);
    assert.equal(fills.at(-1).glyph, '!');
    assert.equal(fills.at(-1).color, style.topColor);
});

test('atlas rejects invalid dimensions, overlong strings and oversized textures', () => {
    const { buildAtlas } = atlasAPI(() => ({ width: 3000 }));
    assert.throws(() => buildAtlas({ ...style, text: 'A'.repeat(81) }), /80 graphemes/);
    assert.throws(() => buildAtlas({ ...style, text: 'A', depth: -1 }), /outline and depth/);
    assert.throws(() => buildAtlas({ ...style, text: 'A' }), /2048/);
});
