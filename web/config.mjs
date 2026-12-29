export const families = [
    ['Titan One + 资源圆体 900', '"Titan One", TitleHan, system-ui, sans-serif', 400],
    ['Fredoka Bold', 'Fredoka, TitleHan, system-ui, sans-serif', 700],
    ['Fredoka Medium', 'Fredoka, TitleHan, system-ui, sans-serif', 500],
    ['系统粗体', 'system-ui, sans-serif', 700],
];
export const palette = [
    ['#fffee1', '#ffcd3f', '#ad490f', '#592047'],
    ['#fff8fe', '#ffc6eb', '#ae235b', '#651b53'],
    ['#ecffff', '#73fff4', '#006191', '#0a3056'],
    ['#fff8ff', '#d7bcff', '#6929ae', '#451953'],
    ['#ffffdf', '#c4ff66', '#387442', '#184733'],
    ['#fff4df', '#ffa479', '#9d3029', '#5a1c3c'],
];
export const colorKeys = ['topColor', 'bottomColor', 'outlineColor', 'shadowColor'];
export const colors = (i) => Object.fromEntries(colorKeys.map((key, k) => [key, palette[i][k]]));
// Stable IDs are shared by the CLI, MCP and the online preset gallery.
const looks = [
    // id, label, English label, background, palette, text, angle, motion, overrides
    ['level-up', '星夜升级', 'Starlight', 0, 0, 'LEVEL UP!', 38, 'pop'],
    ['peach-party', '蜜桃派对', 'Peach party', 1, 1, 'Perfect!', 26, 'wave'],
    ['island-combo', '海岛连击', 'Island combo', 2, 2, 'COMBO!', 18, 'together'],
    ['twilight-win', '暮光胜利', 'Twilight win', 3, 3, 'VICTORY', 32, 'type'],
    ['victory-gold', '金色通关', 'Golden victory', 3, 0, '完美通关！', 20, 'pop',
        { fontSize: 140, tilt: 0.52, spacing: 6, duration: 0.3, stagger: 0.04, depth: 0.095 }],
    ['bonus-lime', '青柠奖励', 'Lime bonus', 0, 4, 'BONUS +50', 12, 'wave',
        { spacing: 1, tilt: 0.48, duration: 0.32, stagger: 0.035, outline: 0.075 }],
    ['hot-streak', '烈焰连胜', 'Hot streak', 2, 5, '连胜 ×5', -12, 'together',
        { spacing: 7, tilt: 0.65, duration: 0.32, depth: 0.11, topColor: '#fffaa6', bottomColor: '#ff7936' }],
    ['game-over', '冰霜终局', 'Frost finish', 0, 2, 'GAME OVER', 0, 'type',
        { spacing: 8, tilt: 0, duration: 0.26, stagger: 0.055, depth: 0.055, bottomColor: '#a9baff', outlineColor: '#37397f' }],
];
export const ids = looks.map(row => row[0]);
export const names = looks.map(row => row[1]);
export const englishNames = looks.map(row => row[2]);
export const backgrounds = looks.map(row => row[3]);
export function preset(i) {
    const [, , , , color, text, angle, motion, overrides] = looks[i];
    return {
        config: {
            text,
            family: families[0][1],
            weight: families[0][2],
            fontSize: 158,
            spacing: 4,
            angle,
            radius: 0,
            tilt: 0.88,
            maxWidth: 760,
            maxHeight: 340,
            ...colors(color),
            outline: 0.064,
            depth: 0.082,
            motion,
            duration: 0.46,
            stagger: 0.065,
            ...overrides,
        },
        glyphs: {},
    };
}
export const ranges = {
    fontSize: [20, 260],
    spacing: [-40, 70],
    angle: [-180, 180],
    radius: [-6000, 6000],
    maxWidth: [0, 960],
    maxHeight: [0, 540],
    tilt: [0, 1],
    weight: [100, 1000],
    outline: [0, 0.2],
    depth: [0, 0.2],
    duration: [0.04, 3],
    stagger: [0, 0.4],
};
export const edits = { x: [-300, 300], y: [-200, 200], rotation: [-180, 180], scale: [0, 3], opacity: [0, 1] };
export const neutral = { x: 0, y: 0, rotation: 0, scale: 1, opacity: 1, tint: '#ffffff' };
export const motions = { pop: '逐字回弹', wave: '波浪跃起', type: '打字机', together: '整体回弹' };
function check(value, message = '配置文件格式不正确') {
    if (!value) throw Error(message);
}
function number(value, [min, max], key) {
    check(Number.isFinite(value) && value >= min && value <= max, '参数超出范围 · ' + key);
}
function color(value) {
    check(typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value), '颜色需要六位十六进制值');
}
// Reconstruct a data-only preset. Never apply arbitrary imported keys to a Cocos component.
export function readPreset(data) {
    const source = data?.config;
    check(source && typeof source === 'object' && !Array.isArray(source));
    check(typeof source.text === 'string' && source.text.length <= 160 && !/[\r\n]/.test(source.text));
    check(
        typeof source.family === 'string' &&
            /^[\p{L}\p{N} .,_\-'"()]+$/u.test(source.family) &&
            source.family.length <= 240
    );
    check(typeof source.motion === 'string' && Object.hasOwn(motions, source.motion));
    const config = { text: source.text, family: source.family, motion: source.motion };
    for (const [key, limits] of Object.entries(ranges)) {
        number(source[key], limits, key);
        config[key] = source[key];
    }
    for (const key of colorKeys) {
        color(source[key]);
        config[key] = source[key];
    }
    const glyphs = {};
    check(data.glyphs == null || (typeof data.glyphs === 'object' && !Array.isArray(data.glyphs)));
    for (const [key, edit] of Object.entries(data.glyphs ?? {})) {
        check(/^(0|[1-9]\d?)$/.test(key) && +key < 80 && edit && typeof edit === 'object' && !Array.isArray(edit));
        const dst = {};
        for (const [k, v] of Object.entries(edit)) {
            if (k === 'tint') color(v);
            else {
                check(Object.hasOwn(edits, k));
                number(v, edits[k], k);
            }
            dst[k] = v;
        }
        glyphs[key] = dst;
    }
    return { config, glyphs };
}
export function serialize(data, ts = false) {
    const json = JSON.stringify(readPreset(data), null, 2);
    return (ts ? 'export const preset = ' + json + ' as const;' : json) + '\n';
}
