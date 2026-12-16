// Draws every card twice (light and dark) into profile/cards/ and writes README.md.
import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeTheme } from "./lib/svg.mjs";
import { loadData } from "./lib/data.mjs";
import { photoGrid } from "./lib/photo.mjs";
import * as K from "./lib/cards.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const cfg = JSON.parse(await readFile(path.join(here, "config.json"), "utf8"));
const data = await loadData(here, cfg);
const photo = await photoGrid(path.join(root, cfg.photo.path), cfg.photo.crop);

console.log(data.sample ? "No fetched data found: using sample data (cards are labelled)." : `Using fetched data from ${data.fetchedAt}.`);

const cardsDir = path.join(here, "cards");
await rm(cardsDir, { recursive: true, force: true });
await mkdir(cardsDir, { recursive: true });

// name -> builder. Order does not matter here; README decides layout.
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const jobs = [
  ["header", (ctx) => K.header(ctx)],
  ["about", (ctx) => K.about(ctx)],
  ["stack", (ctx) => K.stack(ctx)],
  ["stats", (ctx) => K.stats(ctx)],
  ["languages", (ctx) => K.languages(ctx)],
  ["streak", (ctx) => K.streak(ctx)],
  ["projects", (ctx) => K.projectsTitle(ctx)],
  ...cfg.projects.map((p, i) => [`project-${i + 1}`, (ctx) => K.project({ ...ctx, project: p })]),
  ...cfg.links.map((l, i) => [`link-${slug(l.label)}`, (ctx) => K.linkButton({ ...ctx, link: l, index: i })]),
  ["footer", (ctx) => K.footer(ctx)],
];

const files = [];
for (const mode of ["light", "dark"]) {
  const theme = makeTheme(cfg.colors, mode);
  for (const [name, build] of jobs) {
    const card = build({ cfg, data, photo, theme });
    const svg = await card.toSVG();
    const file = `${name}-${mode}.svg`;
    await writeFile(path.join(cardsDir, file), svg);
    files.push(file);
  }
}

/* ----------------------------------------------------------------- README */
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const pic = (name, alt, width) =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img alt="${esc(alt)}" src="profile/cards/${name}-light.svg" width="${width}"></picture>`;
const link = (url, inner) => `<a href="${esc(url)}">${inner}</a>`;

const sampleNote = data.sample ? " (sample data)" : "";
const t = data.totals;
const lines = [];
lines.push(`<div align="center">`, "");
lines.push(`<p>${pic("header", `${cfg.name}: ${cfg.role}, ${cfg.location}`, "100%")}</p>`);
lines.push(`<p>${pic("about", "About me as a git log: " + cfg.about.map((a) => `${a.msg} (${a.date})`).join("; "), "100%")}</p>`);
lines.push(`<p>${pic("stack", "Tech stack: " + cfg.stack.map((s) => s.name).join(", "), "100%")}</p>`);
lines.push(
  `<p>${pic("stats", `GitHub stats${sampleNote}: ${t.commits} commits, ${t.pullRequests} pull requests, ${t.issues} issues, ${t.stars} stars, ${t.repos} repositories`, "49%")}${pic(
    "languages",
    `Most used languages${sampleNote}`,
    "49%",
  )}</p>`,
);
lines.push(`<p>${pic("streak", `Contribution streak${sampleNote}`, "100%")}</p>`);
lines.push(`<p>${pic("projects", "Projects", "100%")}</p>`);
for (let i = 0; i < cfg.projects.length; i += 2) {
  const row = cfg.projects
    .slice(i, i + 2)
    .map((p, j) => link(p.url, pic(`project-${i + j + 1}`, `${p.name}: ${p.description} Language: ${p.language}.`, "49%")))
    .join("");
  lines.push(`<p>${row}</p>`);
}
const w = Math.floor(95 / cfg.links.length);
lines.push(
  `<p>${cfg.links.map((l) => link(l.url, pic(`link-${slug(l.label)}`, `${l.label}: ${l.text}`, `${w}%`))).join("")}</p>`,
);
lines.push(`<p>${pic("footer", "git push origin main. Everything up-to-date.", "100%")}</p>`);
lines.push("", `</div>`, "");
await writeFile(path.join(root, "README.md"), lines.join("\n"));

console.log(`Wrote ${files.length} SVG cards and README.md`);
