// Local preview: shows README.md in light and dark at GitHub's README width (about 888px).
// Usage: node profile/preview.mjs [--port 4173] [--write-only]
import { readFile, writeFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const args = process.argv.slice(2);
const port = Number(args[args.indexOf("--port") + 1]) || 4173;

const readme = await readFile(path.join(root, "README.md"), "utf8");

// Turn each <picture> into a plain <img> for one fixed mode, so both modes can be shown side by side.
function forMode(html, mode) {
  return html
    .replace(/<picture>.*?<img ([^>]*?)src="profile\/cards\/([^"]+?)-light\.svg"([^>]*)><\/picture>/g, (_, a, name, b) => `<img ${a}src="cards/${name}-${mode}.svg"${b}>`)
    .replace(/<div align="center">/, '<div style="text-align:center">');
}

const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Profile README preview</title>
<style>
  body{margin:0;font-family:system-ui,sans-serif;background:#e5e7eb}
  .bar{padding:12px 20px;font-size:14px;color:#333}
  .wrap{display:flex;gap:24px;flex-wrap:wrap;justify-content:center;padding:0 20px 40px}
  .pane{width:888px;box-sizing:border-box;padding:32px 20px;border:1px solid #d0d7de;border-radius:8px}
  .pane.light{background:#ffffff}
  .pane.dark{background:#0d1117}
  .pane p{margin:0 0 10px}
  .pane img{max-width:100%;vertical-align:top}
  .label{font:600 12px system-ui;margin:0 0 12px;opacity:.6}
  .light .label{color:#1f2328}.dark .label{color:#e6edf3}
</style></head><body>
<div class="bar">README preview at GitHub width (888px). Left: light mode. Right: dark mode. Cards loop every 10-14 seconds.</div>
<div class="wrap">
  <div class="pane light"><p class="label">LIGHT</p>${forMode(readme, "light")}</div>
  <div class="pane dark"><p class="label">DARK</p>${forMode(readme, "dark")}</div>
</div></body></html>`;

await writeFile(path.join(here, "preview.html"), page);
if (args.includes("--write-only")) {
  console.log("Wrote profile/preview.html");
  process.exit(0);
}

const types = { ".svg": "image/svg+xml", ".html": "text/html; charset=utf-8" };
http
  .createServer(async (req, res) => {
    const url = new URL(req.url, "http://x").pathname;
    const rel = url === "/" ? "preview.html" : decodeURIComponent(url).replace(/^\/+/, "");
    const file = path.resolve(here, rel);
    if (!file.startsWith(here + path.sep)) {
      res.writeHead(403).end("Forbidden");
      return;
    }
    try {
      const body = await readFile(file);
      res.writeHead(200, { "Content-Type": types[path.extname(file)] ?? "application/octet-stream" });
      res.end(body);
    } catch {
      res.writeHead(404).end("Not found");
    }
  })
  .listen(port, () => console.log(`Preview: http://localhost:${port}/`));
