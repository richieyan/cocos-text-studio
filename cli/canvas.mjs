import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// Load the native binding only on the first render. Other CLI commands and
// MCP discovery can run without a platform-specific canvas binary.
let backend;
export function canvasBackend() {
    if (backend) return backend;
    const { createCanvas, GlobalFonts } = createRequire(import.meta.url)('@napi-rs/canvas');
    const fonts = new URL('../web/fonts/', import.meta.url);
    for (const [file, name] of [
        ['titan.ttf', 'Titan One'],
        ['fredoka.ttf', 'Fredoka'],
        ['rounded-heavy.woff2', 'TitleHan'],
    ]) {
        if (!GlobalFonts.registerFromPath(fileURLToPath(new URL(file, fonts)), name)) {
            throw Error('Could not register bundled font: ' + name);
        }
    }
    backend = { createCanvas, GlobalFonts };
    return backend;
}

// esbuild injects this local binding into the CLI bundle only. Never overwrite
// globalThis.document or alter the browser and Creator canvas implementations.
export const document = {
    createElement(tag) {
        if (tag !== 'canvas') throw Error('Unsupported element: ' + tag);
        return canvasBackend().createCanvas(1, 1);
    },
};
