// Reads public profile data from the GitHub GraphQL API and saves it to profile/data/github.json.
// Needs GITHUB_TOKEN. Without one it prints a message and exits cleanly.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(await readFile(path.join(here, "config.json"), "utf8"));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log("GITHUB_TOKEN is not set. Skipping fetch; render.mjs will use sample data.");
  process.exit(0);
}

async function gql(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "profile-cards",
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors.map((e) => e.message).join("; "));
  return json.data;
}

try {
  const login = config.username;

  // 1) Profile, calendar (last 12 months), repos, languages, PR and issue totals.
  const main = await gql(
    `query($login:String!){
      user(login:$login){
        login name createdAt avatarUrl(size: 800)
        followers{ totalCount }
        pullRequests{ totalCount }
        issues{ totalCount }
        contributionsCollection{
          totalCommitContributions
          contributionCalendar{
            totalContributions
            weeks{ contributionDays{ date contributionCount weekday } }
          }
        }
        repositories(ownerAffiliations:OWNER, isFork:false, privacy:PUBLIC, first:100, orderBy:{field:PUSHED_AT, direction:DESC}){
          totalCount
          nodes{
            name stargazerCount
            primaryLanguage{ name color }
            languages(first:10, orderBy:{field:SIZE, direction:DESC}){ edges{ size node{ name color } } }
          }
        }
      }
    }`,
    { login },
  );
  const user = main.user;
  if (!user) throw new Error(`User ${login} not found`);

  // 2) All-time commits: one aliased query per calendar year since the account was created.
  const startYear = new Date(user.createdAt).getUTCFullYear();
  const nowYear = new Date().getUTCFullYear();
  const parts = [];
  for (let y = startYear; y <= nowYear; y++) {
    const from = `${y}-01-01T00:00:00Z`;
    const to = y === nowYear ? new Date().toISOString() : `${y}-12-31T23:59:59Z`;
    parts.push(`y${y}: contributionsCollection(from:"${from}", to:"${to}"){ totalCommitContributions }`);
  }
  const years = await gql(`query($login:String!){ user(login:$login){ ${parts.join("\n")} } }`, { login });
  const totalCommits = Object.values(years.user).reduce((s, v) => s + v.totalCommitContributions, 0);

  // 3) Aggregate.
  const repos = user.repositories.nodes;
  const stars = repos.reduce((s, r) => s + r.stargazerCount, 0);
  const langMap = new Map();
  for (const r of repos) {
    for (const e of r.languages.edges) {
      const cur = langMap.get(e.node.name) ?? { name: e.node.name, color: e.node.color, size: 0 };
      cur.size += e.size;
      langMap.set(e.node.name, cur);
    }
  }
  const languages = [...langMap.values()].sort((a, b) => b.size - a.size);
  const days = user.contributionsCollection.contributionCalendar.weeks.flatMap((w) =>
    w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount, weekday: d.weekday })),
  );

  const out = {
    fetchedAt: new Date().toISOString(),
    username: user.login,
    name: user.name,
    followers: user.followers.totalCount,
    totals: {
      commits: totalCommits,
      pullRequests: user.pullRequests.totalCount,
      issues: user.issues.totalCount,
      stars,
      repos: user.repositories.totalCount,
      contributions: user.contributionsCollection.contributionCalendar.totalContributions,
    },
    calendar: days,
    languages,
    repos: repos.map((r) => ({
      name: r.name,
      stars: r.stargazerCount,
      language: r.primaryLanguage?.name ?? null,
    })),
  };

  await mkdir(path.join(here, "data"), { recursive: true });
  await writeFile(path.join(here, "data", "github.json"), JSON.stringify(out, null, 2));

  // Current GitHub profile picture, used for the header photo grid. Failure here is not fatal.
  try {
    const img = await fetch(user.avatarUrl, { headers: { "User-Agent": "profile-cards" } });
    if (!img.ok) throw new Error(`HTTP ${img.status}`);
    await writeFile(path.join(here, "data", "avatar.png"), Buffer.from(await img.arrayBuffer()));
    console.log("Saved profile/data/avatar.png (GitHub profile picture).");
  } catch (e) {
    console.warn(`Could not download the profile picture (${e.message}); the local photo will be used.`);
  }
  console.log(`Saved profile/data/github.json (${days.length} days, ${repos.length} repos).`);
} catch (err) {
  console.error(`Fetch failed: ${err.message}`);
  process.exit(1);
}
