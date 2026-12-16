// All card builders. Each returns a Card; render.mjs turns it into an SVG string.
import { createHash } from "node:crypto";
import { Card, rng, wrap } from "./svg.mjs";
import { pixelText } from "./pixelfont.mjs";
import { icon } from "./icons.mjs";
import { computeStreaks } from "./data.mjs";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDate = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
};
const fmtNum = (n) => (n >= 10000 ? `${(n / 1000).toFixed(0)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
const fit = (str, maxPx, size, perChar = 0.6) => Math.min(size, Math.floor(maxPx / (String(str).length * perChar)));

/* ------------------------------------------------------------------ 1. Header */
export function header({ cfg, theme: t, photo }) {
  const c = new Card({
    w: 1280,
    h: 420,
    theme: t,
    T: 12,
    title: `${cfg.name} - ${cfg.role}`,
    desc: `${cfg.name}. ${cfg.role}. ${cfg.location}. Photo and name drawn as a grid of squares.`,
  });

  // Left: 40x40 photo grid, 7 shades. Light mode flips the shades so dark features stay dark.
  const pitch = 340 / Math.max(photo.size, photo.rows), sz = pitch * 0.88;
  const px = 50 + (340 - photo.size * pitch)/2, py = 40 + (340 - photo.rows * pitch)/2;
  const N = photo.size;
  for (let y = 0; y < photo.rows; y++) {
    for (let x = 0; x < N; x++) {
      const v = photo.cells[y * N + x];
      const X = px + x * pitch, Y = py + y * pitch;
      if (v < 0) {
        c.rect(X, Y, sz, sz, { fill: t.empty, rx: 0.8 });
      } else {
        const idx = t.mode === "dark" ? v : 6 - v;
        c.rect(X, Y, sz, sz, { fill: t.ramp7[idx], rx: 0.8, anim: ["p", 1 + ((x + y) / (2 * N)) * 18] });
      }
    }
  }

  // Right: contribution-style grid with the name in a 5x7 pixel font.
  const gx = 478, gy = 44, gp = 17, gs = 14, cols = 44, rows = 11;
  const name = pixelText(cfg.name);
  const offC = Math.floor((cols - name.cols) / 2);
  const offR = Math.floor((rows - 7) / 2);
  const r = rng("header-" + cfg.username);
  const levelAt = () => {
    const k = r();
    return k < 0.42 ? 0 : k < 0.72 ? 1 : k < 0.94 ? 2 : 3;
  };
  const nameSet = new Set(name.on.map(([cc, rr]) => `${cc + offC},${rr + offR}`));
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const lvl = levelAt();
      const X = gx + col * gp, Y = gy + row * gp;
      const delay = 1 + ((col + row) / (cols + rows)) * 17;
      if (lvl === 0 && !nameSet.has(`${col},${row}`)) c.rect(X, Y, gs, gs, { fill: t.empty, rx: 2.5 });
      else c.rect(X, Y, gs, gs, { fill: t.sq[lvl], rx: 2.5, anim: ["p", delay] });
    }
  }
  // The name lights up from left to right, then a soft light sweeps across it.
  for (const [cc, rr] of name.on) {
    const X = gx + (cc + offC) * gp, Y = gy + (rr + offR) * gp;
    c.rect(X, Y, gs, gs, { fill: t.sq[3], rx: 2.5, anim: ["p", 20 + (cc / name.cols) * 16, 2] });
  }
  for (const [cc, rr] of name.on) {
    const X = gx + (cc + offC) * gp, Y = gy + (rr + offR) * gp;
    c.add(`<rect class="${c.sheen(46 + (cc / name.cols) * 22)}" x="${X}" y="${Y}" width="${gs}" height="${gs}" rx="2.5" fill="#FFFFFF" opacity="0"/>`);
  }

  // Role and location underneath.
  const lines = wrap(cfg.role, 44);
  let y = 292;
  lines.forEach((ln, i) => {
    c.text(gx, y, ln, { size: 22, fill: t.text, anim: ["r", 40 + i * 3] });
    y += 32;
  });
  c.rect(gx, y + 10, 14, 14, { fill: t.accent, rx: 2.5, anim: ["p", 46] });
  c.text(gx + 28, y + 23, cfg.location, { size: 20, fill: t.muted, anim: ["r", 47] });
  return c;
}

/* ------------------------------------------------------------------ 2. About */
export function about({ cfg, theme: t }) {
  const rowH = 64;
  const h = 128 + cfg.about.length * rowH - 20;
  const c = new Card({ w: 1280, h, theme: t, T: 12, title: "About", desc: "About me as a git log graph: " + cfg.about.map((a) => a.msg).join("; ") });
  c.header("~/about");
  c.text(32, 86, "$ git log --graph --oneline", { size: 18, fill: t.muted, anim: ["o", 2] });
  const nx = 64;
  const y0 = 136;
  cfg.about.forEach((a, i) => {
    const y = y0 + i * rowH;
    const n = 6 + i * 12;
    // Branch line segment down to the next commit, drawn as the commits appear.
    if (i < cfg.about.length - 1) c.rect(nx - 2, y, 4, rowH, { fill: t.muted, anim: ["y", n + 3, 8] });
    c.rect(nx - 9, y - 9, 18, 18, { fill: i === 0 ? t.strong : t.accent, rx: 3, anim: ["p", n] });
    const hash = createHash("sha1").update(a.msg).digest("hex").slice(0, 7);
    const textStart = 410;
    const msgSize = fit(a.msg, 1248 - 140 - textStart, 20);
    // One group per row so the text slides in together with its commit.
    c.group(
      c.textMarkup(100, y + 7, hash, { size: 22, weight: 700, fill: t.accent }) +
        (i === 0 ? c.textMarkup(100 + 7 * 13.2 + 16, y + 7, "(HEAD -> main)", { size: 20, weight: 700, fill: t.strong }) : "") +
        c.textMarkup(textStart, y + 7, a.msg, { size: msgSize, fill: t.text }) +
        c.textMarkup(1248, y + 7, a.date, { size: 18, fill: t.muted, anchor: "end" }),
      ["r", n + 2],
    );
  });
  return c;
}

/* ------------------------------------------------------------------ 3. Stack */
export function stack({ cfg, theme: t }) {
  const per = 8, gap = 16, tile = 138, x0 = 32, y0 = 72;
  const rows = Math.ceil(cfg.stack.length / per);
  const h = y0 + rows * tile + (rows - 1) * gap + 32;
  const c = new Card({ w: 1280, h, theme: t, T: 12, title: "Stack", desc: "Tech stack: " + cfg.stack.map((s) => s.name).join(", ") });
  c.header("~/stack");
  cfg.stack.forEach((s, i) => {
    const col = i % per, row = Math.floor(i / per);
    const X = x0 + col * (tile + gap), Y = y0 + row * (tile + gap);
    const size = fit(s.name, tile - 20, 17);
    const g =
      `<rect x="${X}" y="${Y}" width="${tile}" height="${tile}" rx="10" fill="${t.empty}" stroke="${t.border}"/>` +
      icon(s.icon, X + tile / 2 - 29, Y + 22, 58, t.accent) +
      c.textMarkup(X + tile / 2, Y + 112, s.name, { size, fill: t.text, anchor: "middle" });
    c.group(g, ["f", 2 + i * 3, 4]);
  });
  return c;
}

/* ------------------------------------------------------------------ 4. Stats */
export function stats({ data, theme: t }) {
  const c = new Card({
    w: 630,
    h: 430,
    theme: t,
    T: 11,
    title: "Stats",
    desc: `GitHub stats: ${data.totals.commits} commits, ${data.totals.pullRequests} pull requests, ${data.totals.issues} issues, ${data.totals.stars} stars, ${data.totals.repos} repos${data.sample ? " (sample data)" : ""}`,
  });
  c.header("~/stats", { sample: data.sample });
  const items = [
    ["commits", data.totals.commits],
    ["PRs", data.totals.pullRequests],
    ["issues", data.totals.issues],
    ["stars", data.totals.stars],
    ["repos", data.totals.repos],
  ];
  const R = 9, bs = 26, bp = 30, base = 366;
  const max = Math.max(...items.map(([, v]) => v), 1);
  items.forEach(([label, v], col) => {
    const cx = 40 + 55 + col * 110;
    const n = v <= 0 ? 0 : Math.max(1, Math.round((R * Math.log(1 + v)) / Math.log(1 + max)));
    for (let r = 0; r < n; r++) {
      const idx = Math.round((r / (R - 1)) * 6);
      c.rect(cx - bs / 2, base - (r + 1) * bp + (bp - bs), bs, bs, { fill: t.ramp7[idx], rx: 4, anim: ["d", 3 + col * 5 + r * 2] });
    }
    c.text(cx, base - n * bp - 6, fmtNum(v), { size: 22, weight: 700, fill: t.text, anchor: "middle", anim: ["o", 6 + col * 5 + n * 2] });
    c.text(cx, base + 28, label, { size: 15, fill: t.muted, anchor: "middle", anim: ["o", 4 + col * 5] });
  });
  c.text(32, 414, "log scale", { size: 12, fill: t.muted, anim: ["o", 4] });
  return c;
}

/* ------------------------------------------------------------------ 5. Languages */
export function languages({ data, theme: t }) {
  const c = new Card({ w: 630, h: 430, theme: t, T: 11, title: "Languages", desc: "Most used languages" });
  c.header("~/languages", { sample: data.sample });

  const total = data.languages.reduce((s, l) => s + l.size, 0) || 1;
  let list = data.languages.slice(0, 5).map((l) => ({ name: l.name, size: l.size }));
  const rest = data.languages.slice(5).reduce((s, l) => s + l.size, 0);
  if (rest > 0) list.push({ name: "Other", size: rest });
  // Largest-remainder rounding so the squares add up to exactly 100.
  const raw = list.map((l) => (l.size / total) * 100);
  const cells = raw.map(Math.floor);
  let left = Math.min(100, Math.round(raw.reduce((s, v) => s + v, 0))) - cells.reduce((s, v) => s + v, 0);
  raw
    .map((v, i) => [v - Math.floor(v), i])
    .sort((a, b) => b[0] - a[0])
    .forEach(([, i]) => {
      if (left-- > 0) cells[i]++;
    });
  const shades = [6, 4, 3, 2, 1, 0];
  const colorOf = (i) => (list[i].name === "Other" ? t.ramp7[0] : t.ramp7[shades[i] ?? 0]);

  const gx = 32, gy = 74, ps = 32, sz = 28;
  let k = 0;
  const owner = [];
  cells.forEach((cnt, i) => {
    for (let j = 0; j < cnt; j++) owner.push(i);
  });
  for (let i = 0; i < 100; i++) {
    const X = gx + (i % 10) * ps, Y = gy + Math.floor(i / 10) * ps;
    if (i < owner.length) c.rect(X, Y, sz, sz, { fill: colorOf(owner[i]), rx: 5, anim: ["p", 2 + i * 0.42] });
    else c.rect(X, Y, sz, sz, { fill: t.empty, rx: 5 });
  }
  const lx = gx + 10 * ps + 28;
  list.forEach((l, i) => {
    const y = 108 + i * 46;
    c.rect(lx, y - 14, 16, 16, { fill: colorOf(i), rx: 3, anim: ["p", 8 + i * 4] });
    c.text(lx + 28, y, l.name, { size: fit(l.name, 130, 17), fill: t.text, anim: ["r", 8 + i * 4] });
    c.text(630 - 28, y, `${cells[i]}%`, { size: 17, weight: 700, fill: t.accent, anchor: "end", anim: ["o", 10 + i * 4] });
  });
  c.text(32, 414, "1 square = 1%", { size: 12, fill: t.muted, anim: ["o", 4] });
  return c;
}

/* ------------------------------------------------------------------ 6. Streak */
export function streak({ data, theme: t }) {
  const days = data.calendar;
  const { best, current, currentStart } = computeStreaks(days);
  const c = new Card({
    w: 1280,
    h: 366,
    theme: t,
    T: 14,
    title: "Contribution streak",
    desc: `Contributions in the last year: ${data.totals.contributions}. Current streak ${current} days. Longest streak ${best.len} days.${data.sample ? " Sample data." : ""}`,
  });
  c.header("~/streak", { sample: data.sample });

  const first = days[0].weekday;
  const cols = Math.ceil((days.length + first) / 7);
  const gx = 32, gy = 118, pitch = Math.min(17, (900 - 0) / cols), sz = pitch - 3.5;
  const nz = days.map((d) => d.count).filter((v) => v > 0).sort((a, b) => a - b);
  const q = (p) => nz[Math.min(nz.length - 1, Math.floor(nz.length * p))] ?? 1;
  const q1 = q(0.25), q2 = q(0.5), q3 = q(0.75);
  const level = (v) => (v <= 0 ? 0 : v <= q1 ? 1 : v <= q2 ? 2 : v <= q3 ? 3 : 4);
  const pos = (i) => {
    const slot = i + first;
    return [gx + Math.floor(slot / 7) * pitch, gy + (slot % 7) * pitch];
  };

  let lastMonth = -1;
  days.forEach((d, i) => {
    const [X, Y] = pos(i);
    const lvl = level(d.count);
    const col = Math.floor((i + first) / 7);
    const delay = 1 + (col / cols) * 14 + (d.weekday / 7) * 1.5;
    if (lvl === 0) c.rect(X, Y, sz, sz, { fill: t.empty, rx: 3 });
    else c.rect(X, Y, sz, sz, { fill: t.sq[lvl], rx: 3, anim: ["p", delay] });
    const m = Number(d.date.slice(5, 7)) - 1;
    if (m !== lastMonth && d.date.slice(8, 10) <= "07" && d.weekday === 0) {
      c.text(X, gy - 10, MONTHS[m], { size: 13, fill: t.muted, anim: ["o", 4] });
      lastMonth = m;
    } else if (m !== lastMonth && i === 0) lastMonth = m;
  });

  // Longest streak lights up one day at a time.
  if (best.len > 0) {
    for (let i = best.start; i <= best.end; i++) {
      const [X, Y] = pos(i);
      const k = (i - best.start) / Math.max(1, best.len - 1);
      c.rect(X, Y, sz, sz, { fill: t.strong, rx: 3, stroke: t.text, sw: 1.5, anim: ["p", 24 + k * 30, 2] });
    }
  }

  // Legend
  const ly = gy + 7 * pitch + 36;
  c.text(gx, ly + 11, "Less", { size: 13, fill: t.muted, anim: ["o", 4] });
  for (let i = 0; i < 5; i++) c.rect(gx + 46 + i * 20, ly, 14, 14, { fill: t.sq[i], rx: 3, anim: ["p", 6 + i] });
  c.text(gx + 46 + 5 * 20 + 6, ly + 11, "More", { size: 13, fill: t.muted, anim: ["o", 4] });
  if (best.len > 0) c.text(gx + 270, ly + 11, "outlined squares: longest streak", { size: 13, fill: t.muted, anim: ["o", 24] });

  // Right panel
  c.rect(968, 76, 1, 262, { fill: t.border });
  const range = (a, b) => `${fmtDate(days[a].date)} - ${fmtDate(days[b].date)}`;
  const stats = [
    ["Total contributions", fmtNum2(data.totals.contributions), `${fmtDate(days[0].date)} - ${fmtDate(days[days.length - 1].date)}`],
    ["Current streak", `${current} ${current === 1 ? "day" : "days"}`, current ? range(currentStart, currentStart + current - 1) : "no active streak"],
    ["Longest streak", `${best.len} ${best.len === 1 ? "day" : "days"}`, best.len ? range(best.start, best.end) : "no streak yet"],
  ];
  stats.forEach(([label, num, sub], i) => {
    const y = 108 + i * 90;
    const n = 18 + i * 6;
    c.text(1000, y, label, { size: 15, fill: t.muted, anim: ["r", n] });
    c.text(1000, y + 36, num, { size: 34, weight: 700, fill: t.accent, anim: ["r", n + 2] });
    c.text(1000, y + 58, sub, { size: fit(sub, 252, 14), fill: t.muted, anim: ["o", n + 4] });
  });
  return c;
}
const fmtNum2 = (n) => n.toLocaleString("en-US");

/* ------------------------------------------------------------------ 7. Projects */
export function projectsTitle({ cfg, theme: t }) {
  const c = new Card({ w: 1280, h: 96, theme: t, T: 12, title: "Projects", desc: "Projects" });
  c.header("~/projects");
  c.text(32, 76, "$ ls ~/projects   # things I have built and am building", { size: 17, fill: t.muted, anim: ["o", 4] });
  const r = rng("projects-title");
  for (let i = 0; i < 12; i++) {
    const lvl = Math.floor(r() * 5);
    c.rect(1280 - 32 - 12 * 20 + i * 20, 32, 14, 14, { fill: t.sq[lvl], rx: 3, anim: ["p", 2 + i] });
  }
  return c;
}

export function project({ project: p, theme: t }) {
  const c = new Card({
    w: 630,
    h: 210,
    theme: t,
    T: 12,
    title: p.name,
    desc: `${p.name}: ${p.description} Language: ${p.language}. Tags: ${p.tags.join(", ")}.${p.sample ? " Sample card." : ""}`,
  });
  // repo glyph + name
  c.rect(32, 30, 18, 22, { fill: "none", stroke: t.accent, sw: 2.5, rx: 3, anim: ["p", 2] });
  c.rect(37, 36, 8, 3, { fill: t.accent, anim: ["p", 3] });
  c.text(62, 49, p.name, { size: fit(p.name, 400, 24), weight: 700, fill: t.accent, anim: ["r", 3] });
  // mini contribution strip top-right
  const r = rng("project-" + p.name);
  for (let i = 0; i < 8; i++) {
    c.rect(630 - 32 - 8 * 15 + i * 15, 32, 11, 11, { fill: t.sq[Math.floor(r() * 5)], rx: 2.5, anim: ["p", 3 + i * 2] });
  }
  wrap(p.description, 50)
    .slice(0, 3)
    .forEach((ln, i) => c.text(32, 92 + i * 27, ln, { size: 17, fill: t.text, anim: ["o", 10 + i * 2] }));
  // language + tags
  const y = 172;
  c.rect(32, y - 13, 14, 14, { fill: t.strong, rx: 3, anim: ["p", 16] });
  c.text(54, y, p.language, { size: 16, fill: t.muted, anim: ["r", 16] });
  let x = 54 + p.language.length * 9.6 + 26;
  p.tags.forEach((tag, i) => {
    const label = "#" + tag;
    const w = label.length * 9.6 + 20;
    if (x + w > 630 - 30) return;
    c.group(
      `<rect x="${x}" y="${y - 20}" width="${w}" height="28" rx="6" fill="${t.empty}" stroke="${t.border}"/>` +
        c.textMarkup(x + 10, y, label, { size: 16, fill: t.text }),
      ["p", 20 + i * 3],
    );
    x += w + 10;
  });
  if (p.sample) c.text(630 - 28, 196, "Sample data", { size: 12, fill: t.muted, anchor: "end" });
  return c;
}

/* ------------------------------------------------------------------ 8. Links */
export function linkButton({ link, index, theme: t }) {
  const c = new Card({ w: 220, h: 72, theme: t, T: 12, title: link.label, desc: `${link.label}: ${link.text}` });
  c.rect(14, 14, 44, 44, { fill: t.empty, rx: 9, stroke: t.border, anim: ["p", 2 + index * 2] });
  c.add(`<g class="${c.anim("p", 4 + index * 2)}">${icon(link.icon, 14 + 8, 14 + 8, 28, t.accent)}</g>`);
  c.text(72, 42, link.label, { size: fit(link.label, 130, 20), weight: 700, fill: t.text, anim: ["r", 5 + index * 2] });
  // three little squares, like a mini graph
  const r = rng("link-" + link.label);
  for (let i = 0; i < 3; i++) c.rect(72 + i * 14, 50, 10, 10, { fill: t.sq[1 + Math.floor(r() * 4)], rx: 2.5, anim: ["p", 8 + index * 2 + i] });
  return c;
}

/* ------------------------------------------------------------------ 9. Footer */
export function footer({ theme: t }) {
  const c = new Card({ w: 1280, h: 168, theme: t, T: 11, title: "Footer", desc: "git push origin main. Everything up-to-date." });
  const cmd = "$ git push origin main";
  c.text(32, 52, cmd, { size: 22, weight: 700, fill: t.text });
  // typing wipe: a card-coloured cover shrinks away to the right
  c.rect(28, 28, cmd.length * 13.2 + 12, 34, { fill: t.card, anim: ["w", 4, 8], extra: ' style="transform:scaleX(0)"' });
  c.text(32, 98, "Writing objects:", { size: 18, fill: t.muted, anim: ["o", 14] });
  const bx = 240, n = 40;
  for (let i = 0; i < n; i++) {
    const X = bx + i * 18;
    c.rect(X, 84, 14, 14, { fill: t.empty, rx: 3 });
    c.rect(X, 84, 14, 14, { fill: t.ramp7[Math.round((i / (n - 1)) * 6)], rx: 3, anim: ["p", 16 + i * 0.9, 2] });
  }
  c.text(bx + n * 18 + 14, 98, "100%", { size: 18, weight: 700, fill: t.accent, anim: ["o", 54] });
  c.text(32, 140, "Everything up-to-date", { size: 20, weight: 700, fill: t.strong, anim: ["r", 58] });
  return c;
}
