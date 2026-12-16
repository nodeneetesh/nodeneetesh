// Loads fetched GitHub data, or falls back to clearly labelled sample data.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { rng } from "./svg.mjs";

const iso = (d) => d.toISOString().slice(0, 10);

function sampleCalendar(seed) {
  const r = rng(seed);
  const end = new Date();
  end.setUTCHours(0, 0, 0, 0);
  // Start on a Sunday, 52 weeks + the current partial week.
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 52 * 7 - end.getUTCDay());
  const days = [];
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const k = r();
    const count = k < 0.45 ? 0 : k < 0.7 ? 1 + Math.floor(r() * 3) : k < 0.9 ? 4 + Math.floor(r() * 5) : 9 + Math.floor(r() * 8);
    days.push({ date: iso(d), count, weekday: d.getUTCDay() });
  }
  // A guaranteed run so the streak card has something to show.
  for (let i = days.length - 70; i < days.length - 40; i++) days[i].count = Math.max(days[i].count, 2);
  return days;
}

export function computeStreaks(days) {
  let best = { len: 0, start: -1, end: -1 };
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    if (days[i].count > 0) {
      run++;
      if (run > best.len) best = { len: run, start: i - run + 1, end: i };
    } else run = 0;
  }
  // Current streak: counted back from today; if today is still empty, start from yesterday.
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--;
  let cur = 0;
  while (i >= 0 && days[i].count > 0) {
    cur++;
    i--;
  }
  return { best, current: cur, currentStart: cur ? i + 1 : -1 };
}

export async function loadData(here, cfg) {
  try {
    const raw = JSON.parse(await readFile(path.join(here, "data", "github.json"), "utf8"));
    return { sample: false, ...raw };
  } catch {
    const calendar = sampleCalendar(cfg.username);
    return {
      sample: true,
      calendar,
      totals: {
        commits: 842,
        pullRequests: 37,
        issues: 12,
        stars: 9,
        repos: 14,
        contributions: calendar.reduce((s, d) => s + d.count, 0),
      },
      languages: [
        { name: "Java", size: 62 },
        { name: "C++", size: 21 },
        { name: "JavaScript", size: 9 },
        { name: "HTML", size: 5 },
        { name: "Other", size: 3 },
      ],
    };
  }
}
