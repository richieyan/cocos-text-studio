import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { families, preset } from '../web/config.mjs';

// No browser, OS font fallback or emitted JS files. Locate fonts relative to
// the same cli/ directory that the packaged executable uses.
process.env.DISABLE_SYSTEM_FONTS_LOAD = '1';
const { createCanvas, loadImage } = await import('@napi-rs/canvas');
const { outputFiles } = await build({
    absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
    entryPoints: ['cli/render.mjs'], inject: ['cli/canvas.mjs'], tsconfig: 'tsconfig.json',
    bundle: true, platform: 'node', format: 'esm', target: 'node20', packages: 'external', write: false,
    define: { 'import.meta.url': JSON.stringify(new URL('../cli/render.mjs', import.meta.url).href) },
});
const url = 'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64');
const { renderPng } = await import(url);

test('mixed Han, Latin and digits render on a transparent canvas at 2x by default', async () => {
    const data = preset(0);
    data.config.text = '通关 A2！';
    const png = await renderPng(data);
    const small = await renderPng(data, 1);
    assert.ok(Buffer.isBuffer(png));
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    const { width, height } = await loadImage(small);
    const image = await loadImage(png);
    assert.ok(Math.abs(image.width - 2 * width) <= 1);
    assert.ok(Math.abs(image.height - 2 * height) <= 1);
    const ctx = createCanvas(image.width, image.height).getContext('2d');
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
    assert.equal(pixels[3], 0);
    assert.equal(pixels.at(-1), 0);
    let opaque = 0;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] === 255) opaque++;
    assert.ok(opaque > image.width * image.height * 0.1);
    assert.equal(globalThis.document, undefined);
});

test('bundled fonts and per-glyph edits are applied independently on repeated calls', async () => {
    const title = (text, family = 0) => {
        const data = preset(0);
        Object.assign(data.config, { text, family: families[family][1], weight: families[family][2] });
        return data;
    };
    const edited = title('A');
    edited.glyphs[0] = { tint: '#00ccaa', rotation: 10 };
    const [han, otherHan, latin, tinted, fredoka, again] = await Promise.all(
        [title('通'), title('关'), title('A'), edited, title('A', 1), title('A')].map(data => renderPng(data, 1))
    );
    assert.ok(!han.equals(otherHan), 'distinct Han characters should not both map to a missing glyph');
    assert.ok(!latin.equals(tinted));
    assert.ok(!latin.equals(fredoka));
    assert.ok(latin.equals(again));
});

test('bad scales, missing fonts and oversize or invisible titles fail without blocking the queue', async () => {
    for (const scale of [0, -1, 5, NaN, Infinity, '2']) await assert.rejects(renderPng(preset(0), scale), /scale/);
    const data = preset(0);
    data.config.family = '"Studio Missing Font", sans-serif';
    await assert.rejects(renderPng(data), /Font not installed/);
    Object.assign(data.config, { family: families[0][1], text: 'W'.repeat(80), maxWidth: 0, maxHeight: 0, angle: 0 });
    await assert.rejects(renderPng(data), /尺寸过大/);
    data.config.text = 'A';
    data.glyphs = { 0: { opacity: 0 } };
    await assert.rejects(renderPng(data), /可见/);
    assert.ok((await renderPng(preset(1), 1)).length > 1000);
});
