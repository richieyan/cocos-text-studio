import { CanvasTitle } from '../web/renderer.ts';
import { readPreset } from '../web/config.mjs';
import { canvasBackend } from './canvas.mjs';

// One rasterization at a time, including PNG encoding. A long-running MCP
// process should not allocate several 16 MP surfaces on simultaneous calls.
let ready = Promise.resolve();
export async function renderPng(data, scale = 2) {
    if (!Number.isFinite(scale) || scale <= 0 || scale > 4) {
        throw new RangeError('Expected a PNG scale greater than 0 and at most 4');
    }
    const { config, glyphs } = readPreset(data);
    const task = ready.then(async () => {
        const { GlobalFonts } = canvasBackend();
        const family = config.family.split(',')[0].trim().replace(/^["']|["']$/g, '');
        if (!/^(system-ui|sans-serif|serif|monospace|cursive|fantasy)$/i.test(family) && !GlobalFonts.has(family)) {
            throw Error('Font not installed: ' + family + '. Select a bundled font or export in the editor.');
        }
        const title = new CanvasTitle();
        title.update(config, glyphs);
        const blob = await title.png(scale);
        return Buffer.from(await blob.arrayBuffer());
    });
    ready = task.then(() => {}, () => {});
    return task;
}
