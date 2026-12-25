"use strict";
(() => {
  // example/assets/scripts/curved-text/ArcLayout.ts
  function clusters(text) {
    const value = text.replace(/[\r\n\t]+/g, " ").trim();
    const normalized = value.normalize ? value.normalize("NFC") : value;
    const Segmenter = typeof Intl !== "undefined" && Intl.Segmenter;
    if (Segmenter) {
      return Array.from(
        new Segmenter(void 0, { granularity: "grapheme" }).segment(normalized),
        (part) => part.segment
      );
    }
    const out = [];
    for (const cp of normalized) {
      const prev = out[out.length - 1];
      const n = cp.codePointAt(0);
      if (prev && (prev.endsWith("\u200D") || /[\u0300-\u036f\u200d\ufe00-\ufe0f]/.test(cp) || n >= 127995 && n <= 127999)) out[out.length - 1] += cp;
      else out.push(cp);
    }
    return out;
  }
  function layoutArc(run, options) {
    const { glyphs, em, stroke, depth, mid } = run;
    if (!Number.isFinite(options.fontSize) || options.fontSize <= 0) {
      throw new RangeError("fontSize must be positive and finite");
    }
    const unit = options.fontSize / em;
    const poses = [];
    let cursor = 0;
    for (const [index, g] of glyphs.entries()) {
      const punctuation = /^[！？：；，。、]$/.test(g.text);
      const advance = punctuation ? Math.min(g.advance, g.right - g.left + em * 0.12) : g.advance;
      cursor += g.kern;
      if (g.text.trim()) {
        const inset = punctuation || /^[\u3400-\u9fff]$/.test(g.text) ? advance / 2 : (g.left + g.right) / 2;
        poses.push({ index, x: cursor + inset, y: 0, rotation: 0 });
      }
      cursor += Math.max(advance * 0.5, advance + options.spacing / unit);
    }
    if (!poses.length) return { poses, width: 0, height: 0, scale: 1, radius: 0, angle: 0 };
    const first = poses[0].x, last2 = poses[poses.length - 1].x;
    const span = last2 - first;
    const degrees = options.radius ? span * unit / options.radius * 180 / Math.PI : options.angle;
    const angle = span > 0 ? Math.max(-180, Math.min(180, degrees)) : 0;
    const radians = angle * Math.PI / 180;
    const radius = radians ? span / radians : 0;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of poses) {
      const g = glyphs[p.index];
      const dx = p.x - (first + last2) / 2;
      const t = radius ? dx / radius : 0;
      p.x = radius ? radius * Math.sin(t) : dx;
      p.y = -2 * radius * Math.sin(t / 2) ** 2;
      const turn = -t * options.tilt;
      p.rotation = turn * 180 / Math.PI;
      const cos = Math.cos(turn), sin = Math.sin(turn);
      const half = (g.right - g.left) / 2 + stroke;
      for (const x of [-half, half]) {
        for (const y of [g.ascent - mid + stroke, -g.descent - mid - stroke - depth]) {
          const px = p.x + x * cos - y * sin, py = p.y + x * sin + y * cos;
          minX = Math.min(minX, px);
          maxX = Math.max(maxX, px);
          minY = Math.min(minY, py);
          maxY = Math.max(maxY, py);
        }
      }
    }
    const w = maxX - minX, h = maxY - minY;
    const scale = Math.min(
      unit,
      options.maxWidth > 0 && w ? options.maxWidth / w : unit,
      options.maxHeight > 0 && h ? options.maxHeight / h : unit
    );
    for (const p of poses) {
      p.x = (p.x - (minX + maxX) / 2) * scale;
      p.y = (p.y - (minY + maxY) / 2) * scale;
    }
    return { poses, scale, width: w * scale, height: h * scale, angle, radius: radius * scale };
  }
  var clamp = (v) => Math.max(0, Math.min(1, v));
  function motionSeconds(layout, config) {
    const gaps = config.motion === "together" ? 0 : Math.max(0, layout.poses.length - 1);
    return config.duration + gaps * config.stagger;
  }
  function glyphPose(layout, i, config, fraction, edit) {
    const p = layout.poses[i];
    const { motion, duration, stagger, fontSize } = config;
    const group = motion === "together";
    const elapsed = clamp(fraction) * motionSeconds(layout, config);
    const t = fraction >= 1 ? 1 : clamp((elapsed - (group ? 0 : i * stagger)) / Math.max(1e-3, duration));
    const pop = 1 + 2.55 * (t - 1) ** 3 + 1.55 * (t - 1) ** 2;
    const k = motion === "pop" || group ? pop : 1;
    const lift = motion === "wave" ? Math.sin(t * Math.PI) * (1 - t) * fontSize * 0.56 : 0;
    const opacity = (edit?.opacity ?? 1) * (motion === "type" ? +(t >= 1) : clamp(t * 5));
    return {
      x: p.x * (group ? k : 1) + (edit?.x ?? 0),
      y: p.y * (group ? k : 1) + (edit?.y ?? 0) + lift,
      rotation: p.rotation + (edit?.rotation ?? 0),
      scale: layout.scale * k * Math.max(0, edit?.scale ?? 1),
      opacity: clamp(opacity)
    };
  }

  // example/assets/scripts/curved-text/GlyphAtlas.ts
  function facePaint(c, style, top, bottom) {
    if (style.topColor === style.bottomColor || !c.createLinearGradient) return style.topColor;
    try {
      const paint = c.createLinearGradient(0, top, 0, bottom);
      paint.addColorStop(0, style.topColor);
      paint.addColorStop(0.36, style.topColor);
      paint.addColorStop(1, style.bottomColor);
      return paint;
    } catch {
      return style.topColor;
    }
  }
  function buildAtlas(style) {
    const em = 112;
    const letters2 = clusters(style.text);
    if (letters2.length > 80) throw new RangeError("CurvedSingleText supports up to 80 graphemes per title");
    const sheet = document.createElement("canvas");
    const c = sheet.getContext("2d");
    if (!c) throw new Error("CurvedSingleText requires a Canvas 2D context");
    const font = style.weight + " " + em + "px " + style.family;
    c.font = font;
    c.textAlign = "left";
    c.textBaseline = "alphabetic";
    const shapes2 = /* @__PURE__ */ new Map();
    const substitutes = /* @__PURE__ */ new Map();
    const glyphs = [];
    let ascent = 0, descent = 0;
    for (const text of letters2) {
      let shape = shapes2.get(text);
      if (!shape) {
        let m = c.measureText(text);
        if ((text === "\uFF01" || text === "\uFF1F") && !(m.actualBoundingBoxLeft + m.actualBoundingBoxRight > 0)) {
          const glyph = text === "\uFF01" ? "!" : "?";
          substitutes.set(text, glyph);
          m = c.measureText(glyph);
        }
        const ink = m.actualBoundingBoxLeft + m.actualBoundingBoxRight > 0;
        const vertical = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent > 0;
        shape = {
          text,
          advance: m.width,
          kern: 0,
          left: ink ? -m.actualBoundingBoxLeft : 0,
          right: ink ? m.actualBoundingBoxRight : m.width,
          ascent: vertical ? m.actualBoundingBoxAscent : em * 0.88,
          descent: vertical ? m.actualBoundingBoxDescent : em * 0.12
        };
        if (text.trim()) {
          ascent = Math.max(ascent, shape.ascent);
          descent = Math.max(descent, shape.descent);
        }
        shapes2.set(text, shape);
      }
      const prev = glyphs[glyphs.length - 1];
      const kern = prev && /^[a-zA-Z0-9]{2}$/.test(prev.text + text) ? c.measureText(prev.text + text).width - prev.advance - shape.advance : 0;
      glyphs.push({ ...shape, kern });
    }
    const mid = (ascent - descent) / 2;
    if (![style.outline, style.depth].every((v) => Number.isFinite(v) && v >= 0)) {
      throw new RangeError("outline and depth must be finite, non-negative em values");
    }
    const stroke = Math.round(em * style.outline), depth = Math.round(em * style.depth);
    const tiles = /* @__PURE__ */ new Map();
    const h = 2 * Math.ceil((ascent + descent) / 2 + stroke + depth + 4);
    let x = 0, y = 0, width = 1;
    const sizes = Array.from(shapes2.values()).filter((g) => g.text.trim()).map((g) => ({
      text: g.text,
      w: 2 * Math.ceil((g.right - g.left) / 2 + stroke + 4)
    }));
    const total = sizes.reduce((sum, g) => sum + g.w, 0);
    const row = Math.min(2048, Math.max(512, Math.ceil(Math.sqrt(2 * h * total) * 1.25)));
    for (const tile of sizes) {
      if (x && x + tile.w > row) {
        y += h;
        x = 0;
      }
      tiles.set(tile.text, { x, y, w: tile.w, h });
      x += tile.w;
      width = Math.max(width, x);
    }
    if (width > 2048 || (y + h) * 2 > 2048) throw new RangeError("Title atlas exceeds 2048px");
    sheet.width = width;
    sheet.height = (y + h) * 2;
    c.font = font;
    c.textAlign = "left";
    c.textBaseline = "alphabetic";
    c.lineJoin = "round";
    for (const [text, tile] of tiles) {
      const g = shapes2.get(text);
      const glyph = substitutes.get(text) ?? text;
      const px = tile.x + tile.w / 2 - (g.left + g.right) / 2;
      const base = tile.y + h / 2 + mid;
      if (stroke || depth) {
        c.strokeStyle = c.fillStyle = style.shadowColor;
        c.lineWidth = Math.max(1, 2 * stroke);
        for (let d = depth; d >= 0; d -= Math.max(stroke, 1)) {
          if (stroke) c.strokeText(glyph, px, base + d);
          if (depth) c.fillText(glyph, px, base + d);
        }
        if (stroke) {
          c.strokeStyle = style.outlineColor;
          c.lineWidth = stroke * 2;
          c.strokeText(glyph, px, base);
        }
      }
      const top = base + sheet.height / 2;
      c.fillStyle = facePaint(c, style, top - ascent, top + descent);
      c.fillText(glyph, px, top);
    }
    return { glyphs, tiles, sheet, em, stroke, depth, mid };
  }

  // web/renderer.ts
  var CanvasTitle = class {
    constructor() {
      this.key = "";
      this.tinted = /* @__PURE__ */ new Map();
    }
    update(config, edits2, force = false) {
      const { text, family, weight, topColor, bottomColor, outlineColor, shadowColor, outline, depth } = config;
      const style = { text, family, weight, topColor, bottomColor, outlineColor, shadowColor, outline, depth };
      const key = JSON.stringify(style);
      if (force || key !== this.key) {
        this.atlas = buildAtlas(style);
        this.key = key;
        this.tinted.clear();
      }
      this.layout = layoutArc(this.atlas, config);
      this.config = config;
      this.edits = edits2;
    }
    get seconds() {
      return motionSeconds(this.layout, this.config);
    }
    poses(progress2) {
      return this.layout.poses.map(
        ({ index }, i) => glyphPose(this.layout, i, this.config, progress2, this.edits[index])
      );
    }
    source(index, face) {
      const { sheet, tiles, glyphs } = this.atlas;
      const { x, y, w, h } = tiles.get(glyphs[index].text);
      const top = y + (face ? sheet.height / 2 : 0);
      const color2 = this.edits[index]?.tint;
      if (!face || !color2 || color2 === "#ffffff") return { image: sheet, x, y: top, w, h };
      const prev = this.tinted.get(index);
      if (prev?.color === color2) return { image: prev.tile, x: 0, y: 0, w, h };
      const tile = document.createElement("canvas");
      tile.width = w;
      tile.height = h;
      const ctx = tile.getContext("2d");
      ctx.drawImage(sheet, x, top, w, h, 0, 0, w, h);
      const pixels = ctx.getImageData(0, 0, w, h);
      const rgb = [1, 3, 5].map((offset) => parseInt(color2.slice(offset, offset + 2), 16) / 255);
      for (let i = 0; i < pixels.data.length; i += 4) {
        for (let j = 0; j < 3; j++) pixels.data[i + j] *= rgb[j];
      }
      ctx.putImageData(pixels, 0, 0);
      this.tinted.set(index, { color: color2, tile });
      return { image: tile, x: 0, y: 0, w, h };
    }
    paint(c, poses) {
      for (const face of [false, true]) {
        if (!face && !this.atlas.stroke && !this.atlas.depth) continue;
        poses.forEach((p, i) => {
          if (p.opacity <= 0 || p.scale <= 0) return;
          const { image, x, y, w, h } = this.source(this.layout.poses[i].index, face);
          c.save();
          c.translate(p.x, -p.y);
          c.rotate(-p.rotation * Math.PI / 180);
          c.scale(p.scale, p.scale);
          c.globalAlpha = p.opacity;
          c.drawImage(image, x, y, w, h, -w / 2, -h / 2, w, h);
          c.restore();
        });
      }
    }
    render(canvas, progress2 = 1, guides2 = false, selected2 = -1) {
      const c = canvas.getContext("2d");
      const scale = canvas.width / 960;
      c.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
      c.clearRect(-480, -270, 960, 540);
      const poses = this.poses(progress2);
      this.paint(c, poses);
      c.save();
      if (guides2) {
        c.strokeStyle = "#e9f5ffbd";
        c.lineWidth = 1.5;
        c.setLineDash([6, 6]);
        const { width, height } = this.layout;
        c.strokeRect(-width / 2, -height / 2, width, height);
        c.beginPath();
        c.moveTo(0, -270);
        c.lineTo(0, 270);
        c.moveTo(-480, 0);
        c.lineTo(480, 0);
        c.stroke();
        c.setLineDash([]);
        c.strokeStyle = "#61f5df";
        c.lineWidth = 2;
        c.beginPath();
        for (const p of poses) c.lineTo(p.x, -p.y);
        c.stroke();
      }
      poses.forEach((p, i) => {
        const active = selected2 === this.layout.poses[i].index;
        if (!active && !guides2) return;
        c.beginPath();
        c.arc(p.x, -p.y, active ? 8 : 4, 0, Math.PI * 2);
        c.fillStyle = active ? "#a68eff" : "#61f5df";
        c.fill();
        c.strokeStyle = active ? "white" : "#113f4d";
        c.lineWidth = 2;
        c.stroke();
      });
      c.restore();
    }
    // Fit rotated tiles at their edited positions, even if they extend beyond the preview.
    png(scale = 2) {
      const poses = this.poses(1);
      let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
      poses.forEach((p, i) => {
        if (p.opacity <= 0 || p.scale <= 0) return;
        const { w: w2, h: h2 } = this.source(this.layout.poses[i].index, true);
        const t = p.rotation * Math.PI / 180;
        const dx = (Math.abs(w2 * Math.cos(t)) + Math.abs(h2 * Math.sin(t))) * p.scale / 2;
        const dy = (Math.abs(w2 * Math.sin(t)) + Math.abs(h2 * Math.cos(t))) * p.scale / 2;
        left = Math.min(left, p.x - dx);
        right = Math.max(right, p.x + dx);
        top = Math.min(top, -p.y - dy);
        bottom = Math.max(bottom, -p.y + dy);
      });
      if (!Number.isFinite(left)) throw Error("\u8BF7\u5148\u8F93\u5165\u53EF\u89C1\u7684\u6587\u5B57");
      const canvas = document.createElement("canvas");
      const w = Math.ceil((right - left + 4) * scale), h = Math.ceil((bottom - top + 4) * scale);
      if (w * h > 16777216 || Math.max(w, h) > 8192) throw Error("\u5BFC\u51FA\u5C3A\u5BF8\u8FC7\u5927\uFF0C\u8BF7\u7F29\u5C0F\u5B57\u53F7\u6216\u5355\u5B57\u7F29\u653E");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.setTransform(scale, 0, 0, scale, scale * (2 - left), scale * (2 - top));
      this.paint(ctx, poses);
      return new Promise(
        (resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(Error("PNG \u5BFC\u51FA\u5931\u8D25")), "image/png")
      );
    }
  };

  // web/config.mjs
  var families = [
    ["Titan One", '"Titan One", system-ui, sans-serif', 400],
    ["Fredoka Bold", "Fredoka, system-ui, sans-serif", 700],
    ["Fredoka Medium", "Fredoka, system-ui, sans-serif", 500],
    ["\u7CFB\u7EDF\u7C97\u4F53", "system-ui, sans-serif", 700]
  ];
  var palette = [
    ["#fffee1", "#ffcd3f", "#ad490f", "#592047"],
    ["#fff8fe", "#ffc6eb", "#ae235b", "#651b53"],
    ["#ecffff", "#73fff4", "#006191", "#0a3056"],
    ["#fff8ff", "#d7bcff", "#6929ae", "#451953"],
    ["#ffffdf", "#c4ff66", "#387442", "#184733"],
    ["#fff4df", "#ffa479", "#9d3029", "#5a1c3c"]
  ];
  var colorKeys = ["topColor", "bottomColor", "outlineColor", "shadowColor"];
  var colors = (i) => Object.fromEntries(colorKeys.map((key, k) => [key, palette[i][k]]));
  var names = ["\u661F\u591C\u5347\u7EA7", "\u871C\u6843\u6D3E\u5BF9", "\u6D77\u5C9B\u8FDE\u51FB", "\u66AE\u5149\u80DC\u5229"];
  function preset(i) {
    return {
      config: {
        text: ["LEVEL UP!", "Perfect!", "COMBO!", "VICTORY"][i],
        family: families[0][1],
        weight: families[0][2],
        fontSize: 158,
        spacing: 4,
        angle: [38, 26, 18, 32][i],
        radius: 0,
        tilt: 0.88,
        maxWidth: 760,
        maxHeight: 340,
        ...colors(i),
        outline: 0.064,
        depth: 0.082,
        motion: ["pop", "wave", "together", "type"][i],
        duration: 0.46,
        stagger: 0.065
      },
      glyphs: {}
    };
  }
  var ranges = {
    fontSize: [20, 260],
    spacing: [-40, 70],
    angle: [-180, 180],
    radius: [-6e3, 6e3],
    maxWidth: [0, 960],
    maxHeight: [0, 540],
    tilt: [0, 1],
    weight: [100, 1e3],
    outline: [0, 0.2],
    depth: [0, 0.2],
    duration: [0.04, 3],
    stagger: [0, 0.4]
  };
  var edits = { x: [-300, 300], y: [-200, 200], rotation: [-180, 180], scale: [0, 3], opacity: [0, 1] };
  var neutral = { x: 0, y: 0, rotation: 0, scale: 1, opacity: 1, tint: "#ffffff" };
  var motions = { pop: "\u9010\u5B57\u56DE\u5F39", wave: "\u6CE2\u6D6A\u8DC3\u8D77", type: "\u6253\u5B57\u673A", together: "\u6574\u4F53\u56DE\u5F39" };
  function check(value, message2 = "\u914D\u7F6E\u6587\u4EF6\u683C\u5F0F\u4E0D\u6B63\u786E") {
    if (!value) throw Error(message2);
  }
  function number(value, [min, max], key) {
    check(Number.isFinite(value) && value >= min && value <= max, "\u53C2\u6570\u8D85\u51FA\u8303\u56F4 \xB7 " + key);
  }
  function color(value) {
    check(typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value), "\u989C\u8272\u9700\u8981\u516D\u4F4D\u5341\u516D\u8FDB\u5236\u503C");
  }
  function readPreset(data) {
    const source = data?.config;
    check(source && typeof source === "object" && !Array.isArray(source));
    check(typeof source.text === "string" && source.text.length <= 160 && !/[\r\n]/.test(source.text));
    check(
      typeof source.family === "string" && /^[\p{L}\p{N} .,_\-'"()]+$/u.test(source.family) && source.family.length <= 240
    );
    check(typeof source.motion === "string" && Object.hasOwn(motions, source.motion));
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
    check(data.glyphs == null || typeof data.glyphs === "object" && !Array.isArray(data.glyphs));
    for (const [key, edit] of Object.entries(data.glyphs ?? {})) {
      check(/^(0|[1-9]\d?)$/.test(key) && +key < 80 && edit && typeof edit === "object" && !Array.isArray(edit));
      const dst = {};
      for (const [k, v] of Object.entries(edit)) {
        if (k === "tint") color(v);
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
  function serialize(data, ts = false) {
    const json = JSON.stringify(readPreset(data), null, 2);
    return (ts ? "export const preset = " + json + " as const;" : json) + "\n";
  }

  // web/landscapes.js
  var skies = ["\u661F\u591C", "\u971E\u5149", "\u6D77\u5C9B", "\u66AE\u8272"];
  var tones = [
    ["#222358", "#493589", "#9777f2", "#ffb4e1", "#6152bb", "#443887", "#292163", "#171642"],
    ["#c24779", "#f47894", "#ffad99", "#ffe7af", "#e87889", "#b34275", "#802f6d", "#511e54"],
    ["#135486", "#168caf", "#68d8d6", "#ffedac", "#2797ab", "#157690", "#11516e", "#083753"],
    ["#5e298b", "#a354c7", "#f390cc", "#ffdfad", "#b962b7", "#803f99", "#562882", "#321b60"]
  ];
  function landscape(n) {
    const canvas = document.createElement("canvas");
    canvas.width = 1920;
    canvas.height = 1080;
    const c = canvas.getContext("2d"), colors2 = tones[n];
    c.scale(2, 2);
    let seed = 17 + n * 138;
    const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    function gradient(top, bottom, ...values) {
      const g = c.createLinearGradient(0, top, 0, bottom);
      values.forEach((v, i) => g.addColorStop(i / (values.length - 1), v));
      return g;
    }
    function circle(x, y, r, color2) {
      c.fillStyle = color2;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
    function halo(x, y, r, color2) {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color2 + "91");
      g.addColorStop(1, color2 + "00");
      circle(x, y, r, g);
    }
    function paint(path, color2) {
      c.fillStyle = color2;
      c.fill(new Path2D(path));
    }
    c.fillStyle = gradient(-12, 480, ...colors2.slice(0, 4));
    c.fillRect(0, 0, 960, 540);
    halo(460, 363, 420, colors2[2]);
    for (let i = 0; i < 170; i++) {
      const x = rand() * 960, y = rand() * 434;
      c.globalAlpha = 0.16 + 0.68 * rand();
      circle(x, y, 0.35 + rand() ** 3 * 2.3, i % 3 === 1 ? "#ffe8ae" : "#fff");
    }
    c.globalAlpha = 1;
    for (const [x, y, r] of [
      [265, 106, 112],
      [848, 151, 74],
      [116, 184, 49]
    ]) {
      c.save();
      c.translate(x, y);
      c.rotate(-0.45);
      const g = c.createLinearGradient(0, 0, r, 0);
      g.addColorStop(0, "#fff4dfcd");
      g.addColorStop(1, "#fff4df00");
      paint("M0 -1.8L" + r + " 0L0 1.8Z", g);
      circle(0, 0, 1.9, "#fffdf6");
      c.restore();
    }
    const mx = n === 1 ? 240 : 745, my = n === 2 ? 99 : 87;
    halo(mx, my, 102, "#ffdeb1");
    if (n === 0 || n === 3) {
      c.save();
      c.translate(mx, my);
      c.rotate(-0.22);
      paint("M9 -32A35 35 0 1 0 32 20A32 32 0 0 1 9 -32Z", gradient(-34, 34, "#ffffeb", "#ffdc9a"));
      c.restore();
    } else circle(mx, my, 42, gradient(my - 42, my + 45, "#fffee9", "#ffde97"));
    function bank(x, y, w, h, shade) {
      c.save();
      c.translate(x, y);
      c.scale(w / 360, h / 80);
      const d = "M0 80 L0 33 Q23 0 69 26 C96 -10 171 -6 183 44 Q218 25 244 57 Q280 47 299 72 L360 80Z";
      paint(d, "#ffefe955");
      c.translate(0, 4);
      paint(d, gradient(0, 80, shade + "df", shade + "40"));
      c.restore();
    }
    bank(0, 265, 238, 53, colors2[2]);
    bank(960, 216, -195, 56, colors2[2]);
    bank(960, 327, -440, 66, colors2[3]);
    bank(0, 348, 385, 51, colors2[3]);
    function tree(x, y, h, col) {
      c.save();
      c.translate(x, y);
      c.scale(h / 100, h / 100);
      paint(
        "M-2 0L-2 -12L-26 -8Q-13 -21 -11 -34L-20 -29Q-10 -48 -8 -57L-14 -54Q-6 -69 0 -100Q7 -69 14 -54L9 -57Q11 -46 21 -29L12 -33Q14 -24 27 -9L3 -12L3 0Z",
        col
      );
      c.restore();
    }
    for (let k = 0; k < 4; k++) {
      const hill = (x) => 394 + k * 48 - 84 * Math.pow(Math.abs(x - 480) / 480, 2) + 22 * Math.sin(x * 0.013 + k * 1.82 + n * 0.8) + 11 * Math.sin(x * 0.032 + k) + 6 * Math.cos(x * 0.064);
      const col = colors2[k + 4];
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
      [869, 78]
    ]) {
      if (n !== 2) tree(x, 506, h, colors2[7]);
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
      [431, 401, 5]
    ]) {
      c.save();
      c.translate(x, y);
      c.scale(r / 10, r / 10);
      halo(0, 0, 19, "#ffd883");
      paint("M0 -11 Q1 -2 8 0 Q1 1 0 11 Q-1 1 -8 0 Q-1 -2 0 -11Z", "#fff3bb");
      c.restore();
    }
    return canvas.toDataURL("image/jpeg", 0.93);
  }

  // web/icons.js
  var shapes = {
    play: "M7 4L20 12L7 20Z",
    pause: "M7 5H10V19H7ZM14 5H17V19H14Z",
    upload: "M12 15V3M7 8L12 3L17 8M4 14V20H20V14",
    download: "M12 3V15M7 10L12 15L17 10M4 15V20H20V15",
    folder: "M3 18V5H10L12 8H20V11M3 19L6 11H22L19 19Z",
    image: "M3 4H21V20H3ZM3 16L9 10L18 20M14 15L17 12L21 16M17 8A1 1 0 1 1 15 8A1 1 0 1 1 17 8",
    cube: "M12 2L21 7V17L12 22L3 17V7ZM12 22V12L3 7M12 12L21 7",
    box: "M3 7L12 2L21 7V17L12 22L3 17ZM12 22V12L3 7M12 12L21 7M8 4L17 9V13",
    file: "M6 2H14L19 7V21H6ZM14 2V8H19M9 12H16M9 16H14",
    code: "M8 7L3 12L8 17M16 7L21 12L16 17M14 4L10 20",
    down: "M6 9L12 15L18 9",
    flip: "M3 12H6M10 12H14M18 12H21M5 8L12 3L19 8ZM5 16L12 21L19 16Z",
    flat: "M5 5H19M12 5V15M9 15H15M3 19H21",
    guide: "M5 5H19V19H5ZM12 2V22M2 12H22",
    reset: "M3 5V10H8M3 10A9 9 0 1 1 4 16",
    expand: "M4 10V4H10M14 4H20V10M20 14V20H14M10 20H4V14",
    shrink: "M10 4V10H4M14 4V10H20M14 20V14H20M10 20V14H4",
    loop: "M16 2L20 6L16 10M20 6H7A4 4 0 0 0 3 10V12M8 22L4 18L8 14M4 18H17A4 4 0 0 0 21 14V12",
    close: "M6 6L18 18M6 18L18 6",
    check: "M5 12L10 17L19 7"
  };
  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute("d", shapes[name]);
    if (name === "play" || name === "pause") path.setAttribute("fill", "currentColor");
    svg.append(path);
    return svg;
  }

  // web/studio.js
  var $ = (id) => document.getElementById(id);
  var art = $("art");
  var title = new CanvasTitle();
  var items = names.map((_, i) => preset(i));
  var pictures = skies.map((_, i) => landscape(i));
  var fontFiles = /* @__PURE__ */ new Map();
  var refreshControls = [];
  var slot = 0;
  var selected = 0;
  var panel = "layout";
  var guides = false;
  var flat = false;
  var item = items[0];
  var mode = "angle";
  var progress = 1;
  var playing = false;
  var loop = false;
  var frame = 0;
  var last = 0;
  var timer;
  var customURL;
  var current = () => flat ? { ...item.config, angle: 0, radius: 0 } : item.config;
  var output = () => ({ config: current(), glyphs: item.glyphs });
  var pressed = (el, on) => el.setAttribute("aria-pressed", String(on));
  function mark(id, key, value) {
    for (const b of $(id).children) pressed(b, b.dataset[key] === String(value));
  }
  function message(value) {
    clearTimeout(timer);
    $("notice").textContent = value;
    $("notice").hidden = false;
    timer = setTimeout(() => $("notice").hidden = true, 3e3);
  }
  function button(parent, key, value, label) {
    const b = document.createElement("button");
    b.dataset[key] = String(value);
    b.setAttribute("aria-label", label);
    b.title = label;
    $(parent).append(b);
    return b;
  }
  function fill(el) {
    el.style.setProperty("--pct", 100 * (+el.value - el.min) / (el.max - el.min) + "%");
  }
  function draw() {
    title.render(art, progress, guides, panel === "letters" ? selected : -1);
    $("time").value = String(Math.round(1e3 * progress));
    fill($("time"));
    $("clock").value = (title.seconds * progress).toFixed(2) + " / " + title.seconds.toFixed(2) + " s";
  }
  function pause() {
    cancelAnimationFrame(frame);
    playing = false;
    $("play").replaceChildren(icon("play"));
  }
  function tick(now) {
    progress = Math.min(1, progress + (now - last) / (1e3 * title.seconds));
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
    $("play").replaceChildren(icon("pause"));
    frame = requestAnimationFrame(tick);
  }
  function apply(force = false) {
    title.update(current(), item.glyphs, force);
    const layout = title.layout;
    $("dimensions").value = "\u5B57\u9762 " + Math.round(layout.width) + " \xD7 " + Math.round(layout.height);
    pressed($("flat"), flat);
    mark(
      "swatches",
      "palette",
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
    mark("scenes", "scene", index);
    pressed($("upload"), index === "local");
    const src = index === "local" ? customURL : pictures[index];
    $("scenery").style.backgroundImage = src ? 'url("' + src + '")' : "none";
  }
  function setLetter(index) {
    selected = index;
    mark("glyphs", "index", index);
    $("letterProps").hidden = $("undoLetter").hidden = selected < 0;
    $("tint").value = item.glyphs[selected]?.tint ?? neutral.tint;
    for (const refresh of refreshControls) refresh();
  }
  function letters() {
    $("glyphs").replaceChildren();
    for (const { index } of title.layout.poses) {
      const ch = title.atlas.glyphs[index].text;
      const b = button("glyphs", "index", index, ch);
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
    mark("tabs", "panel", panel);
    for (const b of $("tabs").children) $(b.dataset.panel).hidden = b.dataset.panel !== panel;
    draw();
  }
  function sync() {
    const c = item.config;
    $("text").value = c.text;
    const font = families.findIndex((f) => f[1] === c.family && f[2] === c.weight);
    $("family").value = String(font);
    $("animation").value = c.motion;
    for (const k of colorKeys) $(k).value = c[k];
    mark("mode", "mode", mode);
    for (const refresh of refreshControls) refresh();
  }
  function switchPreset(i) {
    slot = i;
    item = items[slot];
    mode = item.config.radius ? "radius" : "angle";
    flat = false;
    mark("templates", "slot", slot);
    scene(slot);
    change();
    letters();
    sync();
  }
  function slider(group, key, label, unit = "", step = 1, multiplier = 1) {
    const letter = group === "glyphControls";
    const [low, high] = (letter ? edits : ranges)[key];
    const control = document.createElement("div");
    control.className = "range";
    control.innerHTML = '<div class="row"><span>' + label + '</span><div class="number"><input type="number"><span>' + unit + '</span></div></div><input type="range">';
    const [num, bar] = control.querySelectorAll("input");
    bar.id = key;
    for (const el of [num, bar]) {
      const min = key === "radius" ? 40 : low * multiplier;
      Object.assign(el, { min, max: high * multiplier, step });
      el.setAttribute("aria-label", label + (el === num ? "\u6570\u503C" : ""));
    }
    const refresh = () => {
      control.hidden = (key === "radius" || key === "angle") && key !== mode || key === "stagger" && item.config.motion === "together";
      let val = letter ? item.glyphs[selected]?.[key] ?? neutral[key] : item.config[key];
      if (key === "radius") val = Math.abs(val);
      num.value = bar.value = String(Number((val * multiplier).toFixed(3)));
      fill(bar);
    };
    function edit(el) {
      var _a;
      if (el.value === "") return refresh();
      let v = Math.max(+el.min, Math.min(+el.max, Number(el.value))) / multiplier;
      if (letter) ((_a = item.glyphs)[selected] ?? (_a[selected] = {}))[key] = v;
      else {
        if (key === "radius" && item.config.radius < 0) v *= -1;
        item.config[key] = v;
        if (group === "curveControls") flat = false;
      }
      refresh();
      change();
    }
    bar.oninput = () => edit(bar);
    num.onchange = () => edit(num);
    num.onkeydown = (e) => {
      if (e.key === "Enter") num.blur();
    };
    if (group === "timing") bar.onchange = () => play();
    $(group).append(control);
    refreshControls.push(refresh);
  }
  function controls() {
    slider("typeControls", "fontSize", "\u5B57\u53F7", "px");
    slider("typeControls", "spacing", "\u5B57\u95F4\u8DDD", "px", 0.5);
    slider("curveControls", "angle", "\u5F27\u5EA6\u89D2", "\xB0");
    slider("curveControls", "radius", "\u534A\u5F84", "px");
    slider("curveControls", "tilt", "\u8DDF\u968F\u5207\u7EBF", "%", 1, 100);
    slider("limits", "maxWidth", "\u6700\u5927\u5BBD\u5EA6", "px");
    slider("limits", "maxHeight", "\u6700\u5927\u9AD8\u5EA6", "px");
    slider("edgeControls", "outline", "\u63CF\u8FB9\u7C97\u7EC6", "%", 0.1, 100);
    slider("edgeControls", "depth", "\u7ACB\u4F53\u539A\u5EA6", "%", 0.1, 100);
    slider("glyphControls", "x", "\u6C34\u5E73\u4F4D\u7F6E", "px");
    slider("glyphControls", "y", "\u5782\u76F4\u4F4D\u7F6E", "px");
    slider("glyphControls", "rotation", "\u65CB\u8F6C", "\xB0");
    slider("glyphControls", "scale", "\u7F29\u653E", "%", 1, 100);
    slider("glyphControls", "opacity", "\u4E0D\u900F\u660E\u5EA6", "%", 1, 100);
    slider("timing", "duration", "\u5355\u6B21\u65F6\u957F", "ms", 10, 1e3);
    slider("timing", "stagger", "\u9010\u5B57\u5EF6\u8FDF", "ms", 1, 1e3);
    for (const [key, label] of Object.entries(motions)) $("animation").add(new Option(label, key));
    for (const [i, key] of colorKeys.entries()) {
      const line = document.createElement("label");
      line.className = "color";
      line.textContent = ["\u9876\u90E8\u989C\u8272", "\u5E95\u90E8\u989C\u8272", "\u63CF\u8FB9\u989C\u8272", "\u7ACB\u4F53\u5E95\u8FB9"][i];
      const field = document.createElement("input");
      field.id = key;
      field.type = "color";
      field.oninput = () => {
        item.config[key] = field.value;
        change();
      };
      line.append(field);
      $("colors").append(line);
    }
    palette.forEach(([a, b, c, d], i) => {
      const btn = button("swatches", "palette", i, ["\u8702\u871C", "\u6A31\u82B1", "\u8584\u8377", "\u4E01\u9999", "\u9752\u67E0", "\u871C\u6A58"][i]);
      btn.style.background = "linear-gradient(155deg," + a + "," + b + " 52%," + c + " 53% 76%," + d + " 76%)";
      btn.onclick = () => {
        Object.assign(item.config, colors(i));
        sync();
        change();
      };
    });
    const thumb = new CanvasTitle();
    names.forEach((name, i) => {
      const b = button("templates", "slot", i, name);
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 300;
      canvas.style.backgroundImage = "url(" + pictures[i] + ")";
      thumb.update(items[i].config, {});
      thumb.render(canvas);
      const label = document.createElement("span");
      label.textContent = name;
      b.append(canvas, label, icon("check"));
      b.onclick = () => switchPreset(i);
      const bg = button("scenes", "scene", i, skies[i]);
      bg.style.backgroundImage = "url(" + pictures[i] + ")";
      bg.onclick = () => scene(i);
    });
    const transparent = button("scenes", "scene", -1, "\u900F\u660E\u7F51\u683C");
    transparent.className = "grid";
    transparent.onclick = () => scene(-1);
    for (const b of $("tabs").children) b.onclick = () => tab(b.dataset.panel);
    for (const b of $("mode").children)
      b.onclick = () => {
        if (b.dataset.mode === mode) return;
        const c = item.config;
        if (flat) {
          flat = false;
          title.update(c, item.glyphs);
        }
        if (mode === "angle") {
          const raw = title.layout.radius * c.fontSize / (title.layout.scale * title.atlas.em);
          const radius = raw || (c.angle < 0 ? -1 : 1) * 6e3;
          c.radius = Math.sign(radius) * Math.max(40, Math.min(6e3, Math.round(Math.abs(radius))));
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
      input.value = "";
      if (file.size > limit * 1024 * 1024) return message("\u6587\u4EF6\u4E0D\u80FD\u8D85\u8FC7 " + limit + " MB");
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
    $("family").add(new Option(name, index));
    return index;
  }
  function files() {
    families.forEach(([label], i) => $("family").add(new Option(label, i)));
    listenFile("open", "jsonFile", 1, async (file) => {
      const data = readPreset(JSON.parse(await file.text()));
      if (clusters(data.config.text).length > 80) throw Error("\u6700\u591A\u652F\u6301 80 \u4E2A\u5B57\u7D20");
      new CanvasTitle().update(data.config, data.glyphs);
      const { family, weight } = data.config;
      const known = families.some((f) => f[1] === family && f[2] === weight);
      if (!known) fontOption(family.split(",")[0] + " \xB7 \u5916\u90E8\u5B57\u4F53", family, weight);
      items[slot] = data;
      switchPreset(slot);
      message(known ? "\u5DF2\u5BFC\u5165\u6807\u9898\u914D\u7F6E" : "\u5DF2\u5BFC\u5165\u914D\u7F6E\uFF0C\u8BF7\u786E\u8BA4\u5916\u90E8\u5B57\u4F53\u5DF2\u52A0\u8F7D");
    });
    listenFile("upload", "picture", 12, async (file) => {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw Error("\u8BF7\u9009\u62E9 PNG\u3001JPG \u6216 WebP");
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.src = url;
      try {
        await img.decode();
      } catch {
        URL.revokeObjectURL(url);
        throw Error("\u56FE\u7247\u8BFB\u53D6\u5931\u8D25");
      }
      if (customURL) URL.revokeObjectURL(customURL);
      customURL = url;
      scene("local");
    });
    listenFile("loadFont", "fontFile", 32, async (file) => {
      const name = file.name.replace(/\.[^.]+$/, "").replace(/[^\p{L}\p{N}_-]/gu, " ").trim().slice(0, 64);
      if (!name) throw Error("\u8BF7\u4E3A\u5B57\u4F53\u6587\u4EF6\u4F7F\u7528\u53EF\u8BC6\u522B\u7684\u540D\u79F0");
      const family = '"' + name + '", system-ui, sans-serif';
      const bytes = await file.arrayBuffer();
      const face = await new FontFace(name, bytes).load();
      const old = fontFiles.get(family);
      if (old) document.fonts.delete(old.face);
      document.fonts.add(face);
      fontFiles.set(family, { name, face, bytes });
      const index = fontOption(name + " \xB7 \u672C\u5730", family, 400);
      $("family").options[index].textContent = name + " \xB7 \u672C\u5730";
      item.config.family = family;
      item.config.weight = 400;
      pause();
      progress = 1;
      sync();
      apply(true);
      message("\u5B57\u4F53\u5DF2\u52A0\u8F7D\uFF0C\u4EC5\u5728\u5F53\u524D\u9875\u9762\u751F\u6548");
    });
    const menu = (visible) => {
      $("menu").hidden = !visible;
      $("export").setAttribute("aria-expanded", String(visible));
    };
    $("export").onclick = () => menu($("menu").hidden);
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".export")) menu(false);
    });
    for (const b of $("menu").children)
      b.onclick = async () => {
        menu(false);
        const kind = b.dataset.save;
        try {
          apply();
          const blob = kind === "png" ? await title.png() : new Blob([serialize(output(), kind === "ts")], {
            type: kind === "json" ? "application/json" : "text/plain"
          });
          const link = document.createElement("a");
          link.href = URL.createObjectURL(blob);
          link.download = "title." + kind;
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 2e4);
          if (kind === "png") message("\u5DF2\u5BFC\u51FA\u900F\u660E PNG \xB7 \u52A8\u753B\u7ED3\u675F\u5E27");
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
        x: (e.clientX - r.left) / r.width * 960 - 480,
        y: 270 - (e.clientY - r.top) / r.height * 540
      };
    };
    function pick({ x, y }) {
      const poses = title.poses(progress);
      let nearest = -1, best = Infinity;
      for (let i = 0; i < poses.length; i++) {
        const p = poses[i];
        const index = title.layout.poses[i].index;
        const { w, h } = title.atlas.tiles.get(title.atlas.glyphs[index].text);
        const rad = p.rotation * Math.PI / 180, dx = x - p.x, dy = y - p.y;
        if (Math.abs(dx * Math.cos(rad) + dy * Math.sin(rad)) > w * p.scale / 2 || Math.abs(dy * Math.cos(rad) - dx * Math.sin(rad)) > h * p.scale / 2)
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
      const pt = point(e), index = pick(pt);
      if (index < 0 || e.button !== 0) return;
      pause();
      progress = 1;
      setLetter(index);
      tab("letters");
      art.setPointerCapture(e.pointerId);
      drag = { pt, index, base: { ...neutral, ...item.glyphs[index] } };
    };
    art.onpointermove = (e) => {
      var _a, _b;
      const pt = point(e);
      if (!drag) {
        art.style.cursor = pick(pt) >= 0 ? "grab" : "default";
        return;
      }
      art.style.cursor = "grabbing";
      const edit = (_a = item.glyphs)[_b = drag.index] ?? (_a[_b] = {});
      for (const key of ["x", "y"]) {
        const [lo, hi] = edits[key];
        edit[key] = Math.round(Math.min(hi, Math.max(lo, drag.base[key] + pt[key] - drag.pt[key])));
      }
      setLetter(drag.index);
      draw();
    };
    art.onlostpointercapture = () => {
      drag = null;
      art.style.cursor = "default";
    };
  }
  function wire() {
    $("text").oninput = (e) => {
      const text = e.target.value;
      if (text === item.config.text) return;
      if (clusters(text).length > 80) {
        e.target.value = item.config.text;
        return message("\u6700\u591A\u652F\u6301 80 \u4E2A\u5B57\u7D20");
      }
      item.config.text = text;
      item.glyphs = {};
      change();
      letters();
    };
    $("family").onchange = (e) => {
      const [, family, weight] = families[e.target.value];
      Object.assign(item.config, { family, weight });
      change();
    };
    $("animation").onchange = (e) => {
      item.config.motion = e.target.value;
      sync();
      change();
      play();
    };
    $("invert").onclick = () => {
      item.config[mode] *= -1;
      flat = false;
      sync();
      change();
    };
    $("flat").onclick = () => {
      flat = !flat;
      change();
    };
    $("guide").onclick = () => {
      guides = !guides;
      pressed($("guide"), guides);
      draw();
    };
    $("tint").oninput = (e) => {
      var _a;
      ((_a = item.glyphs)[selected] ?? (_a[selected] = {})).tint = e.target.value;
      change();
    };
    $("undoLetter").onclick = () => {
      delete item.glyphs[selected];
      setLetter(selected);
      change();
    };
    $("reset").onclick = () => {
      items[slot] = preset(slot);
      switchPreset(slot);
    };
    $("time").oninput = (e) => {
      pause();
      progress = +e.target.value / 1e3;
      draw();
    };
    $("loop").onclick = () => {
      loop = !loop;
      pressed($("loop"), loop);
      if (loop && !playing) play();
    };
    $("play").onclick = () => playing ? pause() : play(false);
    $("replay").onclick = () => play();
    $("expand").onclick = () => {
      const on = document.body.classList.toggle("focus");
      pressed($("expand"), on);
      $("expand").replaceChildren(icon(on ? "shrink" : "expand"));
      $("expand").title = on ? "\u8FD8\u539F\u821E\u53F0" : "\u653E\u5927\u821E\u53F0";
      $("expand").setAttribute("aria-label", $("expand").title);
    };
    window.addEventListener("keydown", (e) => {
      if ($("viewer").open) return;
      if (e.key === "Escape") {
        if (!$("menu").hidden) $("export").click();
        else if (document.body.classList.contains("focus")) $("expand").click();
      }
      if (e.code === "Space" && !e.repeat && !e.target.matches("input,select,textarea,button,summary,a")) {
        e.preventDefault();
        $("play").click();
      }
    });
    lettersOnCanvas();
  }
  function engine() {
    if (false) {
      $("engine").hidden = true;
      return;
    }
    const dialog = $("viewer");
    dialog.onclose = () => {
      $("game").replaceChildren();
      $("replayEngine").onclick = null;
    };
    $("close").onclick = () => dialog.close();
    $("engine").onclick = async () => {
      pause();
      $("stats").value = "\u6B63\u5728\u52A0\u8F7D Cocos Creator\u2026";
      $("replayEngine").disabled = true;
      const iframe = document.createElement("iframe");
      iframe.title = "Cocos Creator 3.8.8";
      iframe.src = "./creator/index.html?studio=1";
      dialog.showModal();
      $("game").replaceChildren(iframe);
      try {
        for (let i = 0; i < 400 && iframe.isConnected && !iframe.contentWindow.ccStudio; i++)
          await new Promise((resolve) => setTimeout(resolve, 50));
        if (!iframe.isConnected) return;
        const win = iframe.contentWindow;
        if (!win.ccStudio) throw Error("\u5F15\u64CE\u52A0\u8F7D\u8D85\u65F6");
        const { title: component, cc } = win.ccStudio;
        const c = current();
        const font = fontFiles.get(c.family);
        if (font || /Titan One|Fredoka/.test(c.family)) {
          const titan = c.family.includes("Titan One");
          const name = font?.name || (titan ? "Titan One" : "Fredoka");
          const src = font?.bytes.slice(0) || 'url("' + new URL("./fonts/" + (titan ? "titan.ttf" : "fredoka.ttf"), location.href) + '")';
          const face = new win.FontFace(name, src, { weight: String(c.weight) });
          win.document.fonts.add(await face.load());
        }
        if (!iframe.isConnected) return;
        component.configure(c);
        for (const [i, edit] of Object.entries(item.glyphs)) component.setGlyph(+i, edit);
        component.play();
        $("replayEngine").disabled = false;
        $("replayEngine").onclick = () => component.play();
        const s = component.stats;
        $("stats").value = "Creator " + cc.VERSION + " \xB7 " + s.glyphs + " \u4E2A\u5B57\u5F62 \xB7 \u56FE\u96C6 " + s.width + " \xD7 " + s.height;
      } catch (e) {
        if (iframe.isConnected) $("stats").value = "\u9884\u89C8\u5931\u8D25 \xB7 " + e.message;
      }
    };
  }
  async function start() {
    for (const el of document.querySelectorAll("[data-icon]")) el.prepend(icon(el.dataset.icon));
    await Promise.all(
      ['400 100px "Titan One"', "700 100px Fredoka", "500 100px Fredoka"].map(
        (font) => document.fonts.load(font)
      )
    );
    controls();
    files();
    wire();
    engine();
    switchPreset(0);
    document.body.dataset.ready = "ok";
  }
  start().catch((error) => {
    message(error.message);
    console.error(error);
  });
})();
