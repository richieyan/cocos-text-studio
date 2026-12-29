import { CanvasTitle } from './renderer';
import { clusters } from '../example/assets/scripts/curved-text/ArcLayout';
import {
    preset,
    ranges,
    edits,
    neutral,
    families,
    names,
    ids,
    englishNames,
    backgrounds,
    palette,
    colors,
    colorKeys,
    motions,
    readPreset,
    serialize,
} from './config.mjs';
import { landscape, skies } from './landscapes';
import { icon } from './icons';
import { connectAI } from './ai.js';
import { parseLink } from './share.mjs';

const $ = (id) => document.getElementById(id);
const art = $('art'),
    title = new CanvasTitle();
const items = names.map((_, i) => preset(i));
const sharedSlot = items.length;
let shared;
const pictures = skies.map((_, i) => landscape(i));
const fontFiles = new Map();
const refreshControls = [];
let slot = 0,
    selected = 0,
    panel = 'layout',
    guides = false,
    flat = false;
let item = items[0],
    mode = 'angle',
    progress = 1,
    playing = false,
    loop = false;
let frame = 0,
    last = 0,
    timer,
    customURL;
const current = () => (flat ? { ...item.config, angle: 0, radius: 0 } : item.config);
const output = () => ({ config: current(), glyphs: item.glyphs });
const pressed = (el, on) => el.setAttribute('aria-pressed', String(on));
function mark(id, key, value) {
    for (const b of $(id).children) pressed(b, b.dataset[key] === String(value));
}
function message(value) {
    clearTimeout(timer);
    $('notice').textContent = value;
    $('notice').hidden = false;
    timer = setTimeout(() => ($('notice').hidden = true), 3000);
}
function button(parent, key, value, label) {
    const b = document.createElement('button');
    b.dataset[key] = String(value);
    b.setAttribute('aria-label', label);
    b.title = label;
    $(parent).append(b);
    return b;
}
function fill(el) {
    el.style.setProperty('--pct', (100 * (+el.value - el.min)) / (el.max - el.min) + '%');
}

function draw() {
    title.render(art, progress, guides, panel === 'letters' ? selected : -1);
    $('time').value = String(Math.round(1000 * progress));
    fill($('time'));
    $('clock').value = (title.seconds * progress).toFixed(2) + ' / ' + title.seconds.toFixed(2) + ' s';
}
function pause() {
    cancelAnimationFrame(frame);
    playing = false;
    $('play').replaceChildren(icon('play'));
}
function tick(now) {
    progress = Math.min(1, progress + (now - last) / (1000 * title.seconds));
    last = now;
    draw();
    if (progress >= 1 && !loop) return pause();
    if (progress >= 1) progress = 0;
    frame = requestAnimationFrame(tick);
}
function play(restart = true) {
    pause();
    if (restart || progress >= 1) progress = 0;
    playing = true;
    last = performance.now();
    $('play').replaceChildren(icon('pause'));
    frame = requestAnimationFrame(tick);
}
function apply(force = false) {
    title.update(current(), item.glyphs, force);
    const layout = title.layout;
    $('dimensions').value = '字面 ' + Math.round(layout.width) + ' × ' + Math.round(layout.height);
    pressed($('flat'), flat);
    mark(
        'swatches',
        'palette',
        palette.findIndex((_, i) => colorKeys.every((k) => colors(i)[k] === item.config[k]))
    );
    draw();
}
function change() {
    pause();
    progress = 1;
    try {
        apply();
    } catch (error) {
        message(error.message);
    }
}
function scene(index) {
    mark('scenes', 'scene', index);
    pressed($('upload'), index === 'local');
    const src = index === 'local' ? customURL : pictures[index];
    $('scenery').style.backgroundImage = src ? 'url("' + src + '")' : 'none';
}
function setLetter(index) {
    selected = index;
    mark('glyphs', 'index', index);
    $('letterProps').hidden = $('undoLetter').hidden = selected < 0;
    $('tint').value = item.glyphs[selected]?.tint ?? neutral.tint;
    for (const refresh of refreshControls) refresh();
}
function letters() {
    $('glyphs').replaceChildren();
    for (const { index } of title.layout.poses) {
        const ch = title.atlas.glyphs[index].text;
        const b = button('glyphs', 'index', index, ch);
        b.textContent = ch;
        b.onclick = () => {
            setLetter(index);
            draw();
        };
    }
    setLetter(title.layout.poses[0]?.index ?? -1);
}
function tab(name) {
    panel = name;
    mark('tabs', 'panel', panel);
    for (const b of $('tabs').children) $(b.dataset.panel).hidden = b.dataset.panel !== panel;
    draw();
}
function sync() {
    const c = item.config;
    $('text').value = c.text;
    const font = families.findIndex((f) => f[1] === c.family && f[2] === c.weight);
    $('family').value = String(font);
    $('animation').value = c.motion;
    for (const k of colorKeys) $(k).value = c[k];
    mark('mode', 'mode', mode);
    for (const refresh of refreshControls) refresh();
}
function switchPreset(i) {
    slot = i;
    item = items[slot];
    mode = item.config.radius ? 'radius' : 'angle';
    flat = false;
    mark('templates', 'slot', slot);
    scene(backgrounds[slot] ?? 0);
    change();
    letters();
    sync();
}

function slider(group, key, label, unit = '', step = 1, multiplier = 1) {
    const letter = group === 'glyphControls';
    const [low, high] = (letter ? edits : ranges)[key];
    const control = document.createElement('div');
    control.className = 'range';
    // Labels and units are fixed editor strings, never taken from imported presets.
    control.innerHTML =
        '<div class="row"><span>' +
        label +
        '</span><div class="number"><input type="number"><span>' +
        unit +
        '</span></div></div><input type="range">';
    const [num, bar] = control.querySelectorAll('input');
    bar.id = key;
    for (const el of [num, bar]) {
        const min = key === 'radius' ? 40 : low * multiplier;
        Object.assign(el, { min, max: high * multiplier, step });
        el.setAttribute('aria-label', label + (el === num ? '数值' : ''));
    }
    const refresh = () => {
        control.hidden =
            ((key === 'radius' || key === 'angle') && key !== mode) ||
            (key === 'stagger' && item.config.motion === 'together');
        let val = letter ? (item.glyphs[selected]?.[key] ?? neutral[key]) : item.config[key];
        if (key === 'radius') val = Math.abs(val);
        num.value = bar.value = String(Number((val * multiplier).toFixed(3)));
        fill(bar);
    };
    function edit(el) {
        if (el.value === '') return refresh();
        let v = Math.max(+el.min, Math.min(+el.max, Number(el.value))) / multiplier;
        if (letter) (item.glyphs[selected] ??= {})[key] = v;
        else {
            if (key === 'radius' && item.config.radius < 0) v *= -1;
            item.config[key] = v;
            if (group === 'curveControls') flat = false;
        }
        refresh();
        change();
    }
    bar.oninput = () => edit(bar);
    num.onchange = () => edit(num);
    num.onkeydown = (e) => {
        if (e.key === 'Enter') num.blur();
    };
    if (group === 'timing') bar.onchange = () => play();
    $(group).append(control);
    refreshControls.push(refresh);
}
function controls() {
    slider('typeControls', 'fontSize', '字号', 'px');
    slider('typeControls', 'spacing', '字间距', 'px', 0.5);
    slider('curveControls', 'angle', '弧度角', '°');
    slider('curveControls', 'radius', '半径', 'px');
    slider('curveControls', 'tilt', '跟随切线', '%', 1, 100);
    slider('limits', 'maxWidth', '最大宽度', 'px');
    slider('limits', 'maxHeight', '最大高度', 'px');
    slider('edgeControls', 'outline', '描边粗细', '%', 0.1, 100);
    slider('edgeControls', 'depth', '立体厚度', '%', 0.1, 100);
    slider('glyphControls', 'x', '水平位置', 'px');
    slider('glyphControls', 'y', '垂直位置', 'px');
    slider('glyphControls', 'rotation', '旋转', '°');
    slider('glyphControls', 'scale', '缩放', '%', 1, 100);
    slider('glyphControls', 'opacity', '不透明度', '%', 1, 100);
    slider('timing', 'duration', '单次时长', 'ms', 10, 1000);
    slider('timing', 'stagger', '逐字延迟', 'ms', 1, 1000);
    for (const [key, label] of Object.entries(motions)) $('animation').add(new Option(label, key));
    for (const [i, key] of colorKeys.entries()) {
        const line = document.createElement('label');
        line.className = 'color';
        line.textContent = ['顶部颜色', '底部颜色', '描边颜色', '立体底边'][i];
        const field = document.createElement('input');
        field.id = key;
        field.type = 'color';
        field.oninput = () => {
            item.config[key] = field.value;
            change();
        };
        line.append(field);
        $('colors').append(line);
    }
    palette.forEach(([a, b, c, d], i) => {
        const btn = button('swatches', 'palette', i, ['蜂蜜', '樱花', '薄荷', '丁香', '青柠', '蜜橘'][i]);
        btn.style.background = 'linear-gradient(155deg,' + a + ',' + b + ' 52%,' + c + ' 53% 76%,' + d + ' 76%)';
        btn.onclick = () => {
            Object.assign(item.config, colors(i));
            sync();
            change();
        };
    });
    const thumb = new CanvasTitle();
    function template(name, english, i) {
        const b = button('templates', 'slot', i, name);
        b.dataset.en = english;
        if (ids[i]) b.dataset.preset = ids[i];
        const canvas = document.createElement('canvas');
        canvas.width = 640;
        canvas.height = 360;
        canvas.style.backgroundImage = 'url(' + pictures[backgrounds[i] ?? 0] + ')';
        thumb.update(items[i].config, items[i].glyphs);
        thumb.render(canvas);
        const label = document.createElement('span');
        label.textContent = name;
        label.dataset.en = english;
        b.append(canvas, label, icon('check'));
        b.onclick = () => switchPreset(i);
    }
    if (shared) template('链接设计', 'Shared design', sharedSlot);
    names.forEach((name, i) => template(name, englishNames[i], i));
    skies.forEach((sky, i) => {
        const bg = button('scenes', 'scene', i, sky);
        bg.style.backgroundImage = 'url(' + pictures[i] + ')';
        bg.onclick = () => scene(i);
    });
    const transparent = button('scenes', 'scene', -1, '透明网格');
    transparent.className = 'grid';
    transparent.onclick = () => scene(-1);
    for (const b of $('tabs').children) b.onclick = () => tab(b.dataset.panel);
    for (const b of $('mode').children)
        b.onclick = () => {
            if (b.dataset.mode === mode) return;
            const c = item.config;
            if (flat) {
                flat = false;
                title.update(c, item.glyphs);
            }
            if (mode === 'angle') {
                // layout.radius includes fit-to-width scaling, input radius does not.
                const raw = (title.layout.radius * c.fontSize) / (title.layout.scale * title.atlas.em);
                const radius = raw || (c.angle < 0 ? -1 : 1) * 6000;
                c.radius = Math.sign(radius) * Math.max(40, Math.min(6000, Math.round(Math.abs(radius))));
            } else {
                c.angle = Math.round(title.layout.angle);
                c.radius = 0;
            }
            mode = b.dataset.mode;
            sync();
            change();
        };
}
function listenFile(buttonId, id, limit, use) {
    const input = $(id);
    $(buttonId).onclick = () => input.click();
    input.onchange = async () => {
        const file = input.files[0];
        if (!file) return;
        input.value = '';
        if (file.size > limit * 1024 * 1024) return message('文件不能超过 ' + limit + ' MB');
        try {
            await use(file);
        } catch (error) {
            message(error.message);
        }
    };
}
function fontOption(name, family, weight) {
    const i = families.findIndex((f) => f[1] === family && f[2] === weight);
    if (i !== -1) return i;
    const index = families.push([name, family, weight]) - 1;
    $('family').add(new Option(name, index));
    return index;
}
function loadDesign(data, target) {
    if (clusters(data.config.text).length > 80) throw Error('最多支持 80 个字素');
    // Validate the atlas before replacing any control or adding a shared slot.
    new CanvasTitle().update(data.config, data.glyphs);
    const { family, weight } = data.config;
    const known = families.some((f) => f[1] === family && f[2] === weight);
    if (!known) fontOption(family.split(',')[0] + ' · 外部字体', family, weight);
    items[target] = data;
    message(known ? '已导入标题配置' : '已导入配置，请确认外部字体已加载');
}
function files() {
    families.forEach(([label], i) => $('family').add(new Option(label, i)));
    listenFile('open', 'jsonFile', 1, async (file) => {
        loadDesign(readPreset(JSON.parse(await file.text())), slot);
        switchPreset(slot);
    });
    listenFile('upload', 'picture', 12, async (file) => {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw Error('请选择 PNG、JPG 或 WebP');
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.src = url;
        try {
            await img.decode();
        } catch {
            URL.revokeObjectURL(url);
            throw Error('图片读取失败');
        }
        if (customURL) URL.revokeObjectURL(customURL);
        customURL = url;
        scene('local');
    });
    listenFile('loadFont', 'fontFile', 32, async (file) => {
        const name = file.name
            .replace(/\.[^.]+$/, '')
            .replace(/[^\p{L}\p{N}_-]/gu, ' ')
            .trim()
            .slice(0, 64);
        if (!name) throw Error('请为字体文件使用可识别的名称');
        const family = '"' + name + '", system-ui, sans-serif';
        const bytes = await file.arrayBuffer();
        const face = await new FontFace(name, bytes).load();
        const old = fontFiles.get(family);
        if (old) document.fonts.delete(old.face);
        document.fonts.add(face);
        fontFiles.set(family, { name, face, bytes });
        const index = fontOption(name + ' · 本地', family, 400);
        $('family').options[index].textContent = name + ' · 本地';
        item.config.family = family;
        item.config.weight = 400;
        pause();
        progress = 1;
        sync();
        apply(true);
        message('字体已加载，仅在当前页面生效');
    });
    const menu = (visible) => {
        $('menu').hidden = !visible;
        $('export').setAttribute('aria-expanded', String(visible));
    };
    $('export').onclick = () => menu($('menu').hidden);
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.export')) menu(false);
    });
    for (const b of $('menu').children)
        b.onclick = async () => {
            menu(false);
            const kind = b.dataset.save;
            try {
                apply();
                const blob =
                    kind === 'png'
                        ? await title.png()
                        : new Blob([serialize(output(), kind === 'ts')], {
                              type: kind === 'json' ? 'application/json' : 'text/plain',
                          });
                const link = document.createElement('a');
                link.href = URL.createObjectURL(blob);
                link.download = 'title.' + kind;
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href), 20000);
                if (kind === 'png') message('已导出透明 PNG · 动画结束帧');
            } catch (e) {
                message(e.message);
            }
        };
}

function lettersOnCanvas() {
    let drag;
    const point = (e) => {
        const r = art.getBoundingClientRect();
        return {
            x: ((e.clientX - r.left) / r.width) * 960 - 480,
            y: 270 - ((e.clientY - r.top) / r.height) * 540,
        };
    };
    function pick({ x, y }) {
        const poses = title.poses(progress);
        let nearest = -1,
            best = Infinity;
        for (let i = 0; i < poses.length; i++) {
            const p = poses[i];
            const index = title.layout.poses[i].index;
            const { w, h } = title.atlas.tiles.get(title.atlas.glyphs[index].text);
            const rad = (p.rotation * Math.PI) / 180,
                dx = x - p.x,
                dy = y - p.y;
            if (
                Math.abs(dx * Math.cos(rad) + dy * Math.sin(rad)) > (w * p.scale) / 2 ||
                Math.abs(dy * Math.cos(rad) - dx * Math.sin(rad)) > (h * p.scale) / 2
            )
                continue;
            const distance = dx * dx + dy * dy;
            if (distance < best) {
                best = distance;
                nearest = index;
            }
        }
        return nearest;
    }
    art.onpointerdown = (e) => {
        const pt = point(e),
            index = pick(pt);
        if (index < 0 || e.button !== 0) return;
        pause();
        progress = 1;
        setLetter(index);
        tab('letters');
        art.setPointerCapture(e.pointerId);
        drag = { pt, index, base: { ...neutral, ...item.glyphs[index] } };
    };
    art.onpointermove = (e) => {
        const pt = point(e);
        if (!drag) {
            art.style.cursor = pick(pt) >= 0 ? 'grab' : 'default';
            return;
        }
        art.style.cursor = 'grabbing';
        const edit = (item.glyphs[drag.index] ??= {});
        for (const key of ['x', 'y']) {
            const [lo, hi] = edits[key];
            edit[key] = Math.round(Math.min(hi, Math.max(lo, drag.base[key] + pt[key] - drag.pt[key])));
        }
        setLetter(drag.index);
        draw();
    };
    art.onlostpointercapture = () => {
        drag = null;
        art.style.cursor = 'default';
    };
}

function wire() {
    $('text').oninput = (e) => {
        const text = e.target.value;
        if (text === item.config.text) return;
        if (clusters(text).length > 80) {
            e.target.value = item.config.text;
            return message('最多支持 80 个字素');
        }
        item.config.text = text;
        item.glyphs = {};
        change();
        letters();
    };
    $('family').onchange = (e) => {
        const [, family, weight] = families[e.target.value];
        Object.assign(item.config, { family, weight });
        change();
    };
    $('animation').onchange = (e) => {
        item.config.motion = e.target.value;
        sync();
        change();
        play();
    };
    $('invert').onclick = () => {
        item.config[mode] *= -1;
        flat = false;
        sync();
        change();
    };
    $('flat').onclick = () => {
        flat = !flat;
        change();
    };
    $('guide').onclick = () => {
        guides = !guides;
        pressed($('guide'), guides);
        draw();
    };
    $('tint').oninput = (e) => {
        (item.glyphs[selected] ??= {}).tint = e.target.value;
        change();
    };
    $('undoLetter').onclick = () => {
        delete item.glyphs[selected];
        setLetter(selected);
        change();
    };
    $('reset').onclick = () => {
        items[slot] = slot === sharedSlot ? readPreset(shared) : preset(slot);
        switchPreset(slot);
    };
    $('time').oninput = (e) => {
        pause();
        progress = +e.target.value / 1000;
        draw();
    };
    $('loop').onclick = () => {
        loop = !loop;
        pressed($('loop'), loop);
        if (loop && !playing) play();
    };
    $('play').onclick = () => (playing ? pause() : play(false));
    $('replay').onclick = () => play();
    $('expand').onclick = () => {
        const on = document.body.classList.toggle('focus');
        pressed($('expand'), on);
        $('expand').replaceChildren(icon(on ? 'shrink' : 'expand'));
        $('expand').title = on ? '还原舞台' : '放大舞台';
        $('expand').setAttribute('aria-label', $('expand').title);
    };
    window.addEventListener('keydown', (e) => {
        if ($('viewer').open || $('aiDialog').open) return;
        if (e.key === 'Escape') {
            if (!$('menu').hidden) $('export').click();
            else if (document.body.classList.contains('focus')) $('expand').click();
        }
        if (e.code === 'Space' && !e.repeat && !e.target.matches('input,select,textarea,button,summary,a')) {
            e.preventDefault();
            $('play').click();
        }
    });
    lettersOnCanvas();
}

function engine() {
    if (!HAS_CREATOR) {
        $('engine').hidden = true;
        return;
    }
    const dialog = $('viewer');
    dialog.onclose = () => {
        $('game').replaceChildren();
        $('replayEngine').onclick = null;
    };
    $('close').onclick = () => dialog.close();
    $('engine').onclick = async () => {
        pause();
        $('stats').value = '正在加载 Cocos Creator…';
        $('replayEngine').disabled = true;
        const iframe = document.createElement('iframe');
        iframe.title = 'Cocos Creator 3.8.8';
        iframe.src = './creator/index.html?studio=1';
        dialog.showModal();
        $('game').replaceChildren(iframe);
        try {
            for (let i = 0; i < 400 && iframe.isConnected && !iframe.contentWindow.ccStudio; i++)
                await new Promise((resolve) => setTimeout(resolve, 50));
            if (!iframe.isConnected) return;
            const win = iframe.contentWindow;
            if (!win.ccStudio) throw Error('引擎加载超时');
            const { title: component, cc } = win.ccStudio;
            const c = current();
            const font = fontFiles.get(c.family);
            if (font || /Titan One|Fredoka/.test(c.family)) {
                const titan = c.family.includes('Titan One');
                const name = font?.name || (titan ? 'Titan One' : 'Fredoka');
                const src =
                    font?.bytes.slice(0) ||
                    'url("' + new URL('./fonts/' + (titan ? 'titan.ttf' : 'fredoka.ttf'), location.href) + '")';
                const face = new win.FontFace(name, src, { weight: String(c.weight) });
                win.document.fonts.add(await face.load());
            }
            if (!iframe.isConnected) return;
            if (c.family.includes('TitleHan')) {
                const src = 'url("' + new URL('./fonts/rounded-heavy.woff2', location.href) + '")';
                const han = new win.FontFace('TitleHan', src, { weight: '900' });
                win.document.fonts.add(await han.load());
                if (!iframe.isConnected) return;
            }
            component.configure(c);
            for (const [i, edit] of Object.entries(item.glyphs)) component.setGlyph(+i, edit);
            component.play();
            $('replayEngine').disabled = false;
            $('replayEngine').onclick = () => component.play();
            const s = component.stats;
            $('stats').value =
                'Creator ' + cc.VERSION + ' · ' + s.glyphs + ' 个字形 · 图集 ' + s.width + ' × ' + s.height;
        } catch (e) {
            if (iframe.isConnected) $('stats').value = '预览失败 · ' + e.message;
        }
    };
}
async function start() {
    for (const el of document.querySelectorAll('[data-icon]')) el.prepend(icon(el.dataset.icon));
    await Promise.all(
        ['400 100px "Titan One"', '700 100px Fredoka', '500 100px Fredoka', '900 100px TitleHan'].map((font) =>
            document.fonts.load(font)
        )
    );
    files();
    // A fragment opens in its own slot. Never replace edits on hash changes.
    if (location.hash.startsWith('#config=')) {
        try {
            const data = parseLink(location.href);
            loadDesign(readPreset(data), sharedSlot);
            shared = data;
        } catch {
            message('设计链接无效，请检查链接是否完整');
        }
    }
    window.addEventListener('hashchange', () => {
        if (location.hash.startsWith('#config=')) message('请在新标签页中打开链接，当前设计已保留');
    });
    controls();
    wire();
    engine();
    switchPreset(shared ? sharedSlot : 0);
    connectAI(output, pause);
    document.body.dataset.ready = 'ok';
}
start().catch((error) => {
    message(error.message);
    console.error(error);
});
