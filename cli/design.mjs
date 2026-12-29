import { ids, names, englishNames, preset as getPreset, readPreset } from '../web/config.mjs';
import { studioUrl } from '../web/share.mjs';
import { clusters } from '../example/assets/scripts/curved-text/ArcLayout.ts';

export function catalog() {
    return ids.map((id, i) => {
        const { text, angle, motion, topColor, bottomColor } = getPreset(i).config;
        return { id, name: names[i], englishName: englishNames[i], text, angle, motion, topColor, bottomColor,
            thumbnail: studioUrl + 'previews/' + id + '.png' };
    });
}

function record(value, allowed, label) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Expected object: ' + label);
    for (const k of Object.keys(value)) {
        if (!allowed.includes(k)) throw Error('Unknown ' + label + ' field: ' + k);
    }
}
const configKeys = Object.keys(getPreset(0).config);

export function validateDesign(data) {
    record(data, ['config', 'glyphs'], 'design');
    record(data.config, configKeys, 'config');
    const clean = readPreset(data);
    const chars = clusters(clean.config.text);
    if (!chars.length || chars.length > 80) throw Error('Expected 1–80 graphemes on a single line.');
    for (const index of Object.keys(clean.glyphs)) {
        if (!chars[Number(index)]?.trim()) throw Error('No visible glyph at index ' + index);
    }
    return clean;
}

export function createDesign({ preset, text, config = {}, glyphs, design } = {}) {
    if (design !== undefined && preset !== undefined) throw Error('Choose either design or preset.');
    const i = ids.indexOf(preset === undefined ? 'victory-gold' : preset);
    if (i === -1) throw Error('Unknown preset. Choose ' + ids.join(', '));
    const base = design === undefined ? getPreset(i) : validateDesign(design);
    record(config, configKeys, 'config');
    const merged = { ...base.config, ...config };
    if (text !== undefined) merged.text = text;
    // As in the editor, retyping the title invalidates position-specific edits.
    const edits = merged.text === base.config.text ? base.glyphs : {};
    return validateDesign({ config: merged, glyphs: glyphs === undefined ? edits : glyphs });
}
