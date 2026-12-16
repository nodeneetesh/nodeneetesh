// Small SVG card builder: themes, CSS-keyframe animations, text with a subset JetBrains Mono embedded.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import subsetFont from "subset-font";

const require = createRequire(import.meta.url);
const fontDir = path.dirname(require.resolve("@fontsource/jetbrains-mono/package.json")) + "/files";
const fontBuffers = {
  400: await readFile(path.join(fontDir, "jetbrains-mono-latin-400-normal.woff2")),
  700: await readFile(path.join(fontDir, "jetbrains-mono-latin-700-normal.woff2")),
};

export const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (a) => "#" + a.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
function mix(a, b, t) {
  const A = hex(a), B = hex(b);
  return toHex(A.map((v, i) => v + (B[i] - v) * t));
}

/** Build the theme for "light" or "dark" from config.colors. */
export function makeTheme(colors, mode) {
  const c = colors[mode];
  const sq = c.squares; // empty -> full (5 shades)
  // 7 accent shades interpolated along the four non-empty shades.
  const base = sq.slice(1);
  const ramp7 = [];
  for (let i = 0; i < 7; i++) {
    const t = (i / 6) * (base.length - 1);
    const lo = Math.floor(t);
    const hi = Math.min(base.length - 1, lo + 1);
    ramp7.push(mix(base[lo], base[hi], t - lo));
  }
  return {
    mode,
    card: c.card,
    border: c.border,
    text: c.text,
    muted: c.muted,
    sq,
    empty: sq[0],
    ramp7,
    accent: sq[3],
    strong: sq[4],
  };
}

// Animation kinds: [hidden style, overshoot style or null, transform-origin class]
const KINDS = {
  p: ["opacity:0;transform:scale(.2)", "opacity:1;transform:scale(1.18)", ""],
  d: ["opacity:0;transform:translateY(-28px)", "opacity:1;transform:translateY(3px)", ""],
  f: ["opacity:0;transform:scaleX(0)", null, ""],
  r: ["opacity:0;transform:translateX(-20px)", null, ""],
  o: ["opacity:0", null, ""],
  y: ["transform:scaleY(0)", null, "oy"],
  x: ["transform:scaleX(0)", null, "ox"],
  w: ["transform:scaleX(1)", null, "ow"], // wipe cover: hidden text = cover visible
};
const SHOWN = { w: "transform:scaleX(0)" };
const HOLD = "opacity:1;transform:none";
const pct = (v) => +v.toFixed(2);

export class Card {
  constructor({ w, h, theme, T = 12, title, desc }) {
    this.w = w;
    this.h = h;
    this.t = theme;
    this.T = T;
    this.title = title;
    this.desc = desc ?? title;
    this.parts = [];
    this.chars = { 400: new Set(), 700: new Set() };
    this.kf = new Map(); // class -> css
    this.clearAt = 92;
  }

  /** Returns the class string for an animation of `kind` starting at n% of the loop. */
  anim(kind, n, len = 3) {
    n = Math.max(0, Math.min(86, Math.round(n)));
    const cls = len === 3 ? `${kind}${n}` : `${kind}${n}_${len}`;
    if (!this.kf.has(cls)) {
      const [hid, over, origin] = KINDS[kind];
      const hold = SHOWN[kind] ?? HOLD;
      const c = this.clearAt;
      const a = n + len;
      const b = n + len * 1.6;
      let frames = n === 0 ? `0%{${hid}}` : `0%,${pct(n)}%{${hid}}`;
      if (over) {
        frames += `${pct(a)}%{${over}}${pct(b)}%,${c}%{${hold}}`;
      } else {
        frames += `${pct(a)}%,${c}%{${hold}}`;
      }
      frames += `${c + 4}%,100%{${hid}}`;
      this.kf.set(cls, { css: `.${cls}{animation-name:k${cls}}@keyframes k${cls}{${frames}}`, origin });
    }
    const origin = this.kf.get(cls).origin;
    return `a ${cls}${origin ? " " + origin : ""}`;
  }

  /** Class for a soft light flash (opacity 0 -> .55 -> 0) at n% of the loop. Base opacity must be 0. */
  sheen(n) {
    n = Math.max(0, Math.min(86, Math.round(n)));
    const cls = `s${n}`;
    if (!this.kf.has(cls)) {
      this.kf.set(cls, {
        css: `.${cls}{animation-name:k${cls}}@keyframes k${cls}{0%,${n}%{opacity:0}${n + 3}%{opacity:.55}${n + 8}%,100%{opacity:0}}`,
        origin: "",
      });
    }
    return `a ${cls}`;
  }

  add(s) {
    this.parts.push(s);
  }

  rect(x, y, w, h, { fill, rx = 0, stroke, sw = 1, anim, opacity, extra = "" } = {}) {
    const cls = anim ? ` class="${this.anim(...anim)}"` : "";
    this.add(
      `<rect${cls} x="${pct(x)}" y="${pct(y)}" width="${pct(w)}" height="${pct(h)}"${rx ? ` rx="${rx}"` : ""}${
        fill ? ` fill="${fill}"` : ' fill="none"'
      }${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ""}${opacity != null ? ` opacity="${opacity}"` : ""}${extra}/>`,
    );
  }

  /** A <text> element as a string; records its characters for font subsetting. */
  textMarkup(x, y, str, { size = 20, weight = 400, fill, anchor = "start", anim } = {}) {
    for (const ch of String(str)) this.chars[weight].add(ch);
    const cls = anim ? ` class="${this.anim(...anim)}"` : "";
    return `<text${cls} x="${pct(x)}" y="${pct(y)}" font-size="${size}"${weight === 700 ? ' font-weight="700"' : ""} fill="${
      fill ?? this.t.text
    }"${anchor !== "start" ? ` text-anchor="${anchor}"` : ""}>${esc(str)}</text>`;
  }

  text(x, y, str, opts = {}) {
    this.add(this.textMarkup(x, y, str, opts));
  }

  /** Raw inner markup, optionally wrapped in an animated group. */
  group(inner, anim, attrs = "") {
    const cls = anim ? ` class="${this.anim(...anim)}"` : "";
    this.add(`<g${cls}${attrs}>${inner}</g>`);
  }

  /** Card title in the top-left, plus an optional "Sample data" label top-right. */
  header(label, { sample = false } = {}) {
    this.rect(32, 30, 12, 12, { fill: this.t.accent, rx: 2 });
    this.text(54, 42, label, { size: 20, weight: 700, fill: this.t.text });
    if (sample) this.sampleLabel();
  }

  sampleLabel() {
    this.text(this.w - 28, 42, "Sample data", { size: 14, fill: this.t.muted, anchor: "end" });
  }

  async fontCss() {
    let css = "";
    for (const wt of [400, 700]) {
      const set = this.chars[wt];
      if (!set.size) continue;
      const out = await subsetFont(fontBuffers[wt], [...set].join(""), { targetFormat: "woff2" });
      css += `@font-face{font-family:JB;font-weight:${wt};src:url(data:font/woff2;base64,${Buffer.from(out).toString(
        "base64",
      )}) format("woff2")}`;
    }
    return css;
  }

  async toSVG() {
    const t = this.t;
    const kfCss = [...this.kf.values()].map((v) => v.css).join("");
    const base =
      `text{font-family:JB,'JetBrains Mono',ui-monospace,Menlo,Consolas,monospace}` +
      `.a{animation-duration:${this.T}s;animation-iteration-count:infinite;animation-timing-function:cubic-bezier(.22,.8,.3,1);transform-box:fill-box;transform-origin:center}` +
      `.oy{transform-origin:50% 0}.ox{transform-origin:0 50%}.ow{transform-origin:100% 50%}`;
    const reduce = `@media (prefers-reduced-motion:reduce){.a{animation:none!important}}`;
    const font = await this.fontCss();
    const w = this.w, h = this.h;
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(
        this.desc,
      )}">` +
      `<title>${esc(this.title)}</title>` +
      `<style>${font}${base}${kfCss}${reduce}</style>` +
      `<rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="12" fill="${t.card}" stroke="${t.border}"/>` +
      this.parts.join("") +
      `</svg>\n`
    );
  }
}

/** Deterministic PRNG so cards do not change between runs. */
export function rng(seedStr) {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) {
    h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Greedy word wrap by character count. */
export function wrap(str, max) {
  const words = String(str).split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}
