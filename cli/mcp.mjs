import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { colorKeys, edits, ids, motions, ranges, serialize } from '../web/config.mjs';
import { shareLink, studioUrl } from '../web/share.mjs';
import { catalog, createDesign, validateDesign } from './design.mjs';
import { renderPng } from './render.mjs';

// Expose the same bounds as the editor in tools/list so clients can build valid overrides.
function bounded(fields) {
    return Object.fromEntries(Object.entries(fields).map(([name, [min, max]]) =>
        [name, z.number().min(min).max(max)]
    ));
}
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const text = z.string().min(1).max(160).describe('Single line, up to 80 graphemes.');
const config = z.strictObject({
    text,
    family: z.string().min(1).max(240),
    motion: z.enum(Object.keys(motions)),
    ...bounded(ranges),
    ...Object.fromEntries(colorKeys.map(key => [key, color])),
});
const glyphs = z.record(
    z.string().regex(/^(0|[1-9]|[1-7][0-9])$/),
    z.strictObject({ ...bounded(edits), tint: color }).partial()
).describe('Zero-based grapheme indices in the trimmed text, including internal spaces.');
const design = z.strictObject({ config, glyphs: glyphs.optional() }).describe('Complete editor JSON.');
const input = z.strictObject({
    preset: z.enum(ids).optional(),
    text: text.optional(),
    config: config.partial().optional(),
    glyphs: glyphs.optional(),
    // createDesign validates the complete object. Avoid repeating every configuration
    // and glyph property twice in each tool's discovery payload.
    design: z.strictObject({
        config: z.looseObject({}), glyphs: z.looseObject({}).optional(),
    }).optional().describe('Use a complete design from create_title instead of a preset.'),
});

function json(value) {
    return { content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value };
}

export async function startMcp() {
    const server = new McpServer({ name: 'cocos-text-studio', version: '1.0.0' }, { maxToolInputElements: 2048 });
    function register(name, description, inputSchema, handler) {
        server.registerTool(name, {
            description,
            inputSchema,
            annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        }, handler);
    }

    register('list_presets', 'List built-in title styles and their preset IDs.',
        z.strictObject({}), () => json({ presets: catalog() }));

    register('create_title', 'Build editable title JSON from a preset or design with optional overrides.',
        input, args => json({ design: createDesign(args) }));

    register('validate_title', 'Check a complete title configuration and its glyph edits without rendering.',
        z.strictObject({ design }), args => json({ valid: true, design: validateDesign(args.design) }));

    register('share_title', 'Build an editor URL locally. Anyone with this link can read the configuration.',
        input, args => json({ url: shareLink(createDesign(args)) }));

    register('generate_cocos', 'Return title.ts source and Cocos Creator 3.8.8 component instructions. No files are written.',
        input, args => json({
            typescript: serialize(createDesign(args), true),
            componentUrl: studioUrl + 'CurvedSingleText.zip',
            instructions: 'Save as title.ts beside ArcLayout.ts, GlyphAtlas.ts and CurvedSingleText.ts under assets. ' +
                'Register matching fonts first. Use showTitle from the component README on a UI_2D node under Canvas. ' +
                'Use seek(1) for the final frame or play() for animation.',
        }));

    register('render_title', 'Return a transparent PNG of the final frame. Scale defaults to 1 for previews.',
        input.extend({ scale: z.number().int().min(1).max(2).optional() }), async ({ scale = 1, ...args }) => {
            const png = await renderPng(createDesign(args), scale);
            if (png.length > 2 * 1024 * 1024) {
                throw Error('PNG exceeds 2 MiB. Use scale 1 or reduce config.maxWidth and config.maxHeight.');
            }
            return { content: [{ type: 'image', mimeType: 'image/png', data: png.toString('base64') }] };
        });

    await server.connect(new StdioServerTransport(process.stdin, process.stdout, { maxBufferSize: 256 * 1024 }));
}
