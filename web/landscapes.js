// Original procedural scenery. No remote artwork, fetches or canvas readback needed.
export const skies = ['星夜', '霞光', '海岛', '暮色'];
const tones = [
    ['#222358', '#493589', '#9777f2', '#ffb4e1', '#6152bb', '#443887', '#292163', '#171642'],
    ['#c24779', '#f47894', '#ffad99', '#ffe7af', '#e87889', '#b34275', '#802f6d', '#511e54'],
    ['#135486', '#168caf', '#68d8d6', '#ffedac', '#2797ab', '#157690', '#11516e', '#083753'],
    ['#5e298b', '#a354c7', '#f390cc', '#ffdfad', '#b962b7', '#803f99', '#562882', '#321b60'],
];
export function landscape(n) {
    const canvas = document.createElement('canvas');
    canvas.width = 1920;
    canvas.height = 1080;
    const c = canvas.getContext('2d'),
        colors = tones[n];
    c.scale(2, 2);
    let seed = 17 + n * 138;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    function gradient(top, bottom, ...values) {
        const g = c.createLinearGradient(0, top, 0, bottom);
        values.forEach((v, i) => g.addColorStop(i / (values.length - 1), v));
        return g;
    }
    function circle(x, y, r, color) {
        c.fillStyle = color;
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
    }
    function halo(x, y, r, color) {
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, color + '91');
        g.addColorStop(1, color + '00');
        circle(x, y, r, g);
    }
    function paint(path, color) {
        c.fillStyle = color;
        c.fill(new Path2D(path));
    }
    c.fillStyle = gradient(-12, 480, ...colors.slice(0, 4));
    c.fillRect(0, 0, 960, 540);
    halo(460, 363, 420, colors[2]);
    // Fine distant stars, a few warm sunlit dots and tapered meteor trails.
    for (let i = 0; i < 170; i++) {
        const x = rand() * 960,
            y = rand() * 434;
        c.globalAlpha = 0.16 + 0.68 * rand();
        circle(x, y, 0.35 + rand() ** 3 * 2.3, i % 3 === 1 ? '#ffe8ae' : '#fff');
    }
    c.globalAlpha = 1;
    for (const [x, y, r] of [
        [265, 106, 112],
        [848, 151, 74],
        [116, 184, 49],
    ]) {
        c.save();
        c.translate(x, y);
        c.rotate(-0.45);
        const g = c.createLinearGradient(0, 0, r, 0);
        g.addColorStop(0, '#fff4dfcd');
        g.addColorStop(1, '#fff4df00');
        paint('M0 -1.8L' + r + ' 0L0 1.8Z', g);
        circle(0, 0, 1.9, '#fffdf6');
        c.restore();
    }
    const mx = n === 1 ? 240 : 745,
        my = n === 2 ? 99 : 87;
    halo(mx, my, 102, '#ffdeb1');
    if (n === 0 || n === 3) {
        c.save();
        c.translate(mx, my);
        c.rotate(-0.22);
        paint('M9 -32A35 35 0 1 0 32 20A32 32 0 0 1 9 -32Z', gradient(-34, 34, '#ffffeb', '#ffdc9a'));
        c.restore();
    } else circle(mx, my, 42, gradient(my - 42, my + 45, '#fffee9', '#ffde97'));
    // Banks of clouds, drawn as scalloped silhouettes with a narrow light rim.
    function bank(x, y, w, h, shade) {
        c.save();
        c.translate(x, y);
        c.scale(w / 360, h / 80);
        const d = 'M0 80 L0 33 Q23 0 69 26 C96 -10 171 -6 183 44 Q218 25 244 57 Q280 47 299 72 L360 80Z';
        paint(d, '#ffefe955');
        c.translate(0, 4);
        paint(d, gradient(0, 80, shade + 'df', shade + '40'));
        c.restore();
    }
    bank(0, 265, 238, 53, colors[2]);
    bank(960, 216, -195, 56, colors[2]);
    bank(960, 327, -440, 66, colors[3]);
    bank(0, 348, 385, 51, colors[3]);
    function tree(x, y, h, col) {
        c.save();
        c.translate(x, y);
        c.scale(h / 100, h / 100);
        paint(
            'M-2 0L-2 -12L-26 -8Q-13 -21 -11 -34L-20 -29Q-10 -48 -8 -57L-14 -54Q-6 -69 0 -100Q7 -69 14 -54L9 -57Q11 -46 21 -29L12 -33Q14 -24 27 -9L3 -12L3 0Z',
            col
        );
        c.restore();
    }
    for (let k = 0; k < 4; k++) {
        const hill = (x) =>
            394 +
            k * 48 -
            84 * Math.pow(Math.abs(x - 480) / 480, 2) +
            22 * Math.sin(x * 0.013 + k * 1.82 + n * 0.8) +
            11 * Math.sin(x * 0.032 + k) +
            6 * Math.cos(x * 0.064);
        const col = colors[k + 4];
        c.beginPath();
        c.moveTo(0, 540);
        for (let x = 0; x <= 960; x += 3) c.lineTo(x, hill(x));
        c.lineTo(960, 540);
        c.fillStyle = col;
        c.fill();
        for (let x = 0; x < 960; x += 5 + rand() * 10) {
            const h = (7 + rand() * 28) * (0.4 + k * 0.32);
            if (n === 2) circle(x, hill(x) + 7, h * 0.5, col);
            else tree(x, hill(x) + 4, h, col);
        }
    }
    for (const [x, h] of [
        [6, 211],
        [50, 140],
        [92, 93],
        [954, 184],
        [906, 126],
        [869, 78],
    ]) {
        if (n !== 2) tree(x, 506, h, colors[7]);
    }
    for (const [x, y, r] of [
        [105, 122, 13],
        [397, 72, 7],
        [554, 128, 13],
        [836, 290, 16],
        [144, 321, 19],
        [643, 368, 9],
        [290, 369, 9],
        [892, 77, 5],
        [721, 338, 6],
        [218, 172, 7],
        [86, 392, 5],
        [917, 408, 6],
        [431, 401, 5],
    ]) {
        c.save();
        c.translate(x, y);
        c.scale(r / 10, r / 10);
        halo(0, 0, 19, '#ffd883');
        paint('M0 -11 Q1 -2 8 0 Q1 1 0 11 Q-1 1 -8 0 Q-1 -2 0 -11Z', '#fff3bb');
        c.restore();
    }
    return canvas.toDataURL('image/jpeg', 0.93);
}
