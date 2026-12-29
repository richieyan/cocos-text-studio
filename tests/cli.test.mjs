import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, writeFile, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '../scripts/bundle.mjs';
import { ids, preset, readPreset, serialize } from '../web/config.mjs';
import { parseLink, shareLink } from '../web/share.mjs';

test('all built-in presets round-trip using only the URL fragment', () => {
    assert.equal(new Set(ids).size, 8);
    for (const i of ids.keys()) {
        const data = preset(i);
        data.config.text = '你好 + A/2? #1 "✨"';
        data.glyphs = { 0: { y: 11, tint: '#aa33cc' } };
        const link = shareLink(data, 'https://example.org/sub/?lang=en');
        assert.match(link, /^https:\/\/example\.org\/sub\/\?lang=en#config=[A-Za-z0-9_-]+$/);
        assert.deepEqual(parseLink(link), data);
    }
    for (const fragment of ['#config=***', '#config=e30', '#other=abc', '#config=' + 'a'.repeat(16385)]) {
        assert.throws(() => parseLink('https://example.org/' + fragment));
    }
});

test('CLI exports, validates and reimports a design without overwriting existing assets', async t => {
    const entry = fileURLToPath(new URL('../cli/.test-' + randomUUID() + '.mjs', import.meta.url));
    const cwd = await mkdtemp(join(tmpdir(), 'title-cli-'));
    t.after(async () => {
        await rm(entry, { force: true });
        await rm(cwd, { recursive: true, force: true });
    });
    await writeFile(entry, await bundle());
    function run(args, ok = true) {
        const result = spawnSync(process.execPath, [entry, ...args], { cwd, encoding: 'utf8', timeout: 15000 });
        assert.equal(result.status, ok ? 0 : 1, result.stderr + JSON.stringify(args));
        if (!ok) assert.ok(result.stderr.length && !result.stdout);
        return result.stdout.trim();
    }
    const read = name => readFile(join(cwd, name), 'utf8');
    assert.deepEqual(JSON.parse(run(['presets'])).map(row => row.id), ids);
    const data = JSON.parse(run(['generate', '--text', '胜利！', '--angle=-20', '--glyphs', '{"2":{"scale":1.2}}']));
    assert.equal(data.config.angle, -20);
    assert.deepEqual(data, readPreset(data));
    await writeFile(join(cwd, 'a.json'), JSON.stringify(data));
    const link = run(['share', 'a.json']);
    assert.deepEqual(parseLink(link), data);
    assert.deepEqual(JSON.parse(run(['validate', 'a.json'])), { valid: true });
    run(['generate', '--input', link, '--target', 'cocos', '--output', 'out']);
    assert.equal(await read('out/title.ts'), serialize(data, true));
    assert.equal(await read('out/title.json'), serialize(data));
    for (const file of ['ArcLayout.ts', 'CurvedSingleText.ts', 'GlyphAtlas.ts']) {
        assert.equal(await read('out/' + file), await readFile('example/assets/scripts/curved-text/' + file, 'utf8'));
    }
    const changed = JSON.parse(run(['generate', '--input', 'a.json', '--text', 'A']));
    assert.deepEqual(changed.glyphs, {});
    run(['install-skill']);
    assert.equal(await read('.agents/skills/cocos-text-studio/SKILL.md'),
        await readFile('skills/cocos-text-studio/SKILL.md', 'utf8'));
    run(['generate', '--target', 'ts', '--output', 'user/title.ts']);
    const original = await read('user/title.ts');
    for (const args of [
        ['install-skill'], ['generate', '--target', 'cocos', '--output', 'user'],
        ['generate', '--input', 'a.json', '--preset', 'level-up'], ['generate', '--text', ' '],
        ['generate', '--unknown', 'x'], ['render', '--output', 'a.json'],
        ['generate', '--text', 'ABC', '--glyphs', '{"3":{"x":2}}'], ['share', '--angle', '9999'],
    ]) run(args, false);
    assert.deepEqual(await readdir(join(cwd, 'user')), ['title.ts']);
    assert.equal(await read('user/title.ts'), original);
    assert.deepEqual(JSON.parse(await read('a.json')), data);
});
