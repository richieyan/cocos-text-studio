import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { build } from 'esbuild';
import { ids, serialize } from '../web/config.mjs';
import { parseLink } from '../web/share.mjs';

test('MCP stdio exposes six read-only tools and round-trips an edited title', { timeout: 30000 }, async t => {
    const root = fileURLToPath(new URL('../', import.meta.url));
    const outfile = fileURLToPath(new URL('../cli/.mcp-test-' + randomUUID() + '.mjs', import.meta.url));
    const client = new Client({ name: 'studio-test', version: '1.0.0' });
    t.after(async () => {
        try {
            await client.close();
        } finally {
            await rm(outfile, { force: true });
        }
    });
    await build({
        absWorkingDir: root,
        entryPoints: ['cli/main.mjs'],
        bundle: true, platform: 'node', format: 'esm', packages: 'external',
        inject: ['cli/canvas.mjs'], tsconfig: 'tsconfig.json', outfile,
    });
    const errors = [];
    client.onerror = error => errors.push(error.message);
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [outfile, 'mcp'] }));
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(tool => tool.name).sort(), [
        'create_title', 'generate_cocos', 'list_presets', 'render_title', 'share_title', 'validate_title',
    ]);
    assert.ok(tools.every(tool => tool.annotations.readOnlyHint && !tool.annotations.openWorldHint));
    const call = (name, args) => client.callTool({ name, arguments: args });
    async function json(name, args) {
        const result = await call(name, args);
        assert.ok(!result.isError, result.content[0].text);
        assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
        return result.structuredContent;
    }

    const { presets } = await json('list_presets', {});
    assert.deepEqual(presets.map(entry => entry.id), ids);
    const options = {
        preset: 'victory-gold', text: '胜利！', config: { angle: 12, motion: 'wave' }, glyphs: { 2: { rotation: -9 } },
    };
    const { design } = await json('create_title', options);
    assert.equal(design.config.text, options.text);
    assert.equal(design.config.angle, 12);
    assert.equal(design.config.motion, 'wave');
    assert.deepEqual(design.glyphs, options.glyphs);
    assert.deepEqual(await json('validate_title', { design }), { valid: true, design });
    const { url } = await json('share_title', { design });
    assert.ok(url.startsWith('https://tools.noshgames.com/cocos-text-studio/#config='));
    assert.deepEqual(parseLink(url), design);
    const integration = await json('generate_cocos', { design });
    assert.equal(integration.typescript, serialize(design, true));
    assert.equal(integration.componentUrl, 'https://tools.noshgames.com/cocos-text-studio/CurvedSingleText.zip');
    const rendered = await call('render_title', { design, scale: 1 });
    const [image] = rendered.content;
    assert.ok(!rendered.isError, image.text);
    assert.equal(image.type, 'image');
    assert.equal(image.mimeType, 'image/png');
    assert.equal(Buffer.from(image.data, 'base64').subarray(0, 8).toString('hex'), '89504e470d0a1a0a');

    for (const [name, args] of [
        ['validate_title', { design: { config: { text: 'incomplete' } } }],
        ['validate_title', { design: { ...design, extra: true } }],
        ['create_title', { text: 'A'.repeat(81) }],
        ['create_title', { design, preset: options.preset }],
        ['share_title', { design: { ...design, config: { ...design.config, extra: true } } }],
        ['create_title', { config: { fontSize: 999 } }],
        ['share_title', { preset: 'not-a-preset' }],
        ['render_title', { design, scale: 3 }],
        ['render_title', { design, output: 'unwanted.png' }],
        ['generate_cocos', { input: 'arbitrary.json' }],
    ]) {
        const result = await call(name, args);
        assert.equal(result.isError, true, name);
        assert.ok(result.content[0].text.length > 0);
    }
    assert.equal((await json('validate_title', { design })).valid, true);
    assert.deepEqual(errors, []);
});
