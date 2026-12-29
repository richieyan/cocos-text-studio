#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { mkdir, readFile, stat, writeFile, lstat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { colorKeys, ranges, serialize } from '../web/config.mjs';
import { parseLink, shareLink } from '../web/share.mjs';
import { catalog, createDesign, validateDesign } from './design.mjs';
import { renderPng } from './render.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const help = `Cocos Text Studio 1.0.0
  presets                                      List styles and thumbnails
  generate [--target json|ts|cocos] [--output PATH]
  render --output FILE.png [--scale 2]          Transparent final frame
  validate FILE.json                            Check configuration and glyph indices
  share FILE.json                               Print an editable link (no upload)
  install-skill [--output DIR]                  Install project instructions
  mcp                                           Local MCP server on stdio

generate, render, share: --preset ID | --input FILE.json | --input "editor URL"
  --text TEXT --angle 25 --motion pop --max-width 760 --top-color '#fffabc'
  --glyphs '{"0":{"rotation":-6}}'     Any config field uses kebab-case.
  For negative values use --angle=-12. Default preset is victory-gold.
  JSON / TS default to stdout. Cocos needs a directory. Existing files are protected.`;

async function inputData(source) {
    if (/^https?:\/\//i.test(source)) return parseLink(source);
    const info = await stat(source);
    if (!info.isFile() || info.size > 1024 * 1024) throw Error('Expected a JSON file up to 1 MiB.');
    return JSON.parse(await readFile(source, 'utf8'));
}

async function save(files) {
    // Preflight all targets before creating even the first component.
    for (const [path] of files) {
        try {
            await lstat(path);
            throw Error('File already exists: ' + path);
        } catch (error) {
            if (error.code !== 'ENOENT') throw error;
        }
    }
    for (const [path, contents] of files) {
        await mkdir(dirname(resolve(path)), { recursive: true });
        await writeFile(path, contents, { flag: 'wx' });
    }
    console.log(JSON.stringify({ files: files.map(([path]) => path) }));
}

async function components(out, data) {
    const files = [];
    for (const name of ['ArcLayout.ts', 'GlyphAtlas.ts', 'CurvedSingleText.ts']) {
        files.push([join(out, name), await readFile(join(root, 'example/assets/scripts/curved-text', name))]);
    }
    for (const name of ['COMPONENT.md', 'LICENSE']) {
        files.push([join(out, name), await readFile(join(root, name))]);
    }
    files.push([join(out, 'title.ts'), serialize(data, true)]);
    files.push([join(out, 'title.json'), serialize(data)]);
    return save(files);
}

const options = ['text', 'family', 'motion', ...colorKeys, ...Object.keys(ranges)];
const flag = name => name.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
async function main([command, ...args]) {
    if (!command || ['help', '--help', '-h'].includes(command) || args.includes('--help')) return console.log(help);
    if (command === '--version') return console.log('1.0.0');
    const allowed = {
        presets: [], mcp: [], 'install-skill': ['output'], validate: ['input'],
        render: ['scale', 'output'], generate: ['target', 'output'], share: [],
    };
    if (!Object.hasOwn(allowed, command)) throw Error('Unknown command. Run --help.');
    const flags = allowed[command];
    if (['render', 'generate', 'share'].includes(command)) {
        flags.push('input', 'preset', 'glyphs', ...options.map(flag));
    }
    const { values: v, positionals } = parseArgs({ args, allowPositionals: true,
        options: Object.fromEntries(flags.map(k => [k, { type: 'string' }])) });
    if (positionals.length) {
        if (!['share', 'validate'].includes(command) || positionals.length !== 1 || v.input !== undefined) {
            throw Error('Unexpected arguments. Run --help.');
        }
        v.input = positionals[0];
    }
    if (command === 'mcp') return (await import('./mcp.mjs')).startMcp();
    if (command === 'presets') return console.log(JSON.stringify(catalog(), null, 2));
    if (command === 'install-skill') {
        const out = v.output || '.agents/skills/cocos-text-studio';
        return save([[join(out, 'SKILL.md'), await readFile(join(root, 'skills/cocos-text-studio/SKILL.md'))]]);
    }
    const design = v.input === undefined ? undefined : await inputData(v.input);
    if (command === 'validate') {
        if (!design) throw Error('Supply a design to validate.');
        validateDesign(design);
        return console.log('{"valid":true}');
    }
    const config = {};
    for (const key of options) {
        const raw = v[flag(key)];
        if (raw === undefined) continue;
        config[key] = Object.hasOwn(ranges, key) ? (raw.trim() ? Number(raw) : NaN) : raw;
    }
    const data = createDesign({ preset: v.preset, design, config,
        glyphs: v.glyphs === undefined ? undefined : JSON.parse(v.glyphs) });
    if (command === 'share') return console.log(shareLink(data));
    if (command === 'render') {
        if (!v.output) throw Error('Specify --output FILE.png');
        return save([[v.output, await renderPng(data, Number(v.scale ?? 2))]]);
    }
    if (v.target === 'cocos') {
        if (!v.output) throw Error('Specify --output DIR for Cocos.');
        return components(v.output, data);
    }
    if (!['json', 'ts'].includes(v.target ?? 'json')) throw Error('Expected --target json, ts or cocos.');
    const result = serialize(data, v.target === 'ts');
    if (v.output) return save([[v.output, result]]);
    process.stdout.write(result);
}

main(process.argv.slice(2)).catch(error => {
    console.error('Cocos Text Studio: ' + error.message);
    process.exitCode = 1;
});
