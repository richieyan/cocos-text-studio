import assert from 'node:assert/strict';
import { test } from 'node:test';
import ts from 'typescript';
import {
    colorKeys, edits, names, palette, preset, ranges, readPreset, serialize,
} from '../web/config.mjs';

test('the four built-in looks have independent settings, palettes and motion', () => {
    const expected = [
        ['LEVEL UP!', 'pop'], ['Perfect!', 'wave'], ['COMBO!', 'together'], ['VICTORY', 'type'],
    ];
    assert.equal(names.length, expected.length);
    for (const [i, [text, motion]] of expected.entries()) {
        const data = preset(i);
        assert.equal(data.config.text, text);
        assert.equal(data.config.motion, motion);
        assert.deepEqual(colorKeys.map(k => data.config[k]), palette[i]);
        assert.deepEqual(readPreset(data), data);
        assert.deepEqual(JSON.parse(serialize(data)), data);
        data.glyphs[0] = { y: 20 };
        data.config.text = 'edited';
        assert.equal(preset(i).config.text, text);
        assert.deepEqual(preset(i).glyphs, {});
    }
});

test('JSON preserves Unicode, quoted font names, negative radius and sparse glyph edits', () => {
    const data = preset(0);
    Object.assign(data.config, { text: '晴空 "A" ✨', family: '"夏日字体", sans-serif', radius: -440 });
    data.glyphs = { 0: { scale: 1.2, rotation: -12, opacity: 0, tint: '#Bbaa00' }, 3: { x: 3, y: -10 } };
    const saved = serialize(data);
    const copy = readPreset(JSON.parse(saved));
    assert.deepEqual(copy, data);
    assert.equal(serialize(copy), saved);
    assert.deepEqual(readPreset({ config: data.config }).glyphs, {});
    const parsed = readPreset(data);
    parsed.glyphs[3].x = 0;
    assert.equal(data.glyphs[3].x, 3);
});

test('TypeScript export is a const preset with the same data as JSON', () => {
    const data = preset(2);
    data.config.text = '「YES!」 "quotes" \\ backtick `';
    data.glyphs[1] = { tint: '#ffeecc' };
    const code = serialize(data, true);
    const file = ts.createSourceFile('preset.ts', code, ts.ScriptTarget.ESNext, true);
    assert.equal(file.parseDiagnostics.length, 0);
    assert.equal(file.statements.length, 1);
    const [statement] = file.statements;
    assert.ok(ts.isVariableStatement(statement));
    assert.ok(statement.modifiers.some(m => m.kind === ts.SyntaxKind.ExportKeyword));
    assert.ok(statement.declarationList.flags & ts.NodeFlags.Const);
    const [declaration] = statement.declarationList.declarations;
    assert.equal(declaration.name.getText(), 'preset');
    const value = declaration.initializer;
    assert.ok(ts.isAsExpression(value));
    assert.equal(value.type.getText(), 'const');
    assert.deepEqual(JSON.parse(value.expression.getText()), JSON.parse(serialize(data)));
});

test('every numeric property enforces finite values and inclusive bounds', () => {
    for (const [limits, glyph] of [[ranges, false], [edits, true]]) {
        for (const [key, [min, max]] of Object.entries(limits)) {
            const data = preset(0);
            const target = glyph ? (data.glyphs[0] = {}) : data.config;
            for (const value of [min, max]) {
                target[key] = value;
                assert.deepEqual(readPreset(data), data);
            }
            for (const value of [NaN, Infinity, -Infinity, min - 1, max + 1, String(min), null, [min]]) {
                target[key] = value;
                assert.throws(() => readPreset(data), key);
                assert.throws(() => serialize(data), key);
            }
        }
    }
});

test('all gradient, outline, shadow and tint colours require six hexadecimal digits', () => {
    for (const key of [...colorKeys, 'tint']) {
        const data = preset(0);
        const target = key === 'tint' ? (data.glyphs[0] = {}) : data.config;
        for (const invalid of ['#fff', 'ffffff', '#ffffff00', '#zzzzzz', 'red', 123456, ['#ffffff']]) {
            target[key] = invalid;
            assert.throws(() => readPreset(data), key);
        }
    }
});

test('invalid records, strings, motion values and glyph properties are rejected', () => {
    const { config } = preset(0);
    for (const data of [null, {}, { config: [] }, { config: {} }, { config, glyphs: [] }]) {
        assert.throws(() => readPreset(data));
    }
    for (const patch of [
        { text: 'two\nlines' }, { text: 'A'.repeat(161) }, { text: 22 },
        { family: 'Font; color:red' }, { family: '' }, { family: 1 },
        { motion: 'unknown' }, { motion: 'constructor' }, { motion: ['wave'] },
    ]) {
        assert.throws(() => readPreset({ config: { ...config, ...patch } }), JSON.stringify(patch));
    }
    for (const glyphs of [
        { 0: null }, { 0: [] }, { 0: { unsupported: 1 } }, { '-1': {} },
        { '01': {} }, { '0.5': {} }, { 80: {} }, { abc: {} },
    ]) {
        assert.throws(() => readPreset({ config, glyphs }));
    }
});

test('unknown config keys are dropped and prototype keys never reach the component', () => {
    const data = preset(3);
    // JSON.parse preserves an own __proto__ property, as a real file import would.
    const extra = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"prototype":{},"node":0,"play":false}');
    const dirty = { ...extra, config: { ...data.config, ...extra }, glyphs: {} };
    assert.deepEqual(readPreset(dirty), data);
    assert.deepEqual(JSON.parse(serialize(dirty)), data);
    for (const key of ['__proto__', 'constructor', 'prototype', 'toString']) {
        assert.throws(() => readPreset({ ...data, glyphs: { [key]: {} } }));
        assert.throws(() => readPreset({ ...data, glyphs: { 0: { [key]: 1 } } }));
    }
    assert.equal(Object.hasOwn(Object.prototype, 'polluted'), false);
});
