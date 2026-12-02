#!/usr/bin/env node
// 读取 cloc JSON 输出，重绘 assets/stack.svg 并刷新各卡片的 meta 行。
// 用法：node scripts/render-profile.mjs <cloc-json-dir>
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir) {
  console.error("usage: render-profile.mjs <cloc-json-dir>");
  process.exit(2);
}

const DOC_LANGS = new Set(["Markdown", "YAML", "JSON", "TOML", "XML", "HTML", "CSS", "SQL", "Text", "Bourne Shell"]);

const repos = [];
for (const f of readdirSync(dir).filter((n) => n.endsWith(".json")).sort()) {
  let j;
  try {
    j = JSON.parse(readFileSync(join(dir, f), "utf8"));
  } catch {
    console.warn("skip unreadable", f);
    continue;
  }
  const langs = Object.entries(j)
    .filter(([k, v]) => k !== "header" && k !== "SUM" && v && typeof v === "object" && typeof v.code === "number")
    .map(([name, v]) => ({ name, code: v.code }))
    .sort((a, b) => b.code - a.code);
  const sum = j.SUM || {};
  const main = langs.find((l) => !DOC_LANGS.has(l.name)) || langs[0] || { name: "—", code: 0 };
  repos.push({ name: f.replace(/\.json$/, ""), total: sum.code || 0, files: sum.nFiles || 0, langs, main });
}

if (!repos.length) {
  console.error("no cloc input, abort");
  process.exit(1);
}

const totalCode = repos.reduce((a, r) => a + r.total, 0);
const totalFiles = repos.reduce((a, r) => a + r.files, 0);
const pureCode = repos.reduce(
  (a, r) => a + r.langs.filter((l) => !DOC_LANGS.has(l.name)).reduce((x, l) => x + l.code, 0),
  0
);

// 跨仓语言汇总
const agg = new Map();
for (const r of repos) for (const l of r.langs) agg.set(l.name, (agg.get(l.name) || 0) + l.code);
const ranked = [...agg.entries()].sort((a, b) => b[1] - a[1]);
const head = ranked.slice(0, 5);
const restCode = ranked.slice(5).reduce((a, [, c]) => a + c, 0);
const shares = [...head, ["Other", restCode]].map(([name, code]) => ({
  name, code, pct: totalCode ? (code / totalCode) * 100 : 0,
}));

const FILLS = ["#e6edf3", "#6e7681", "#a8b1bb", "#444c56", "#2d333b", "#21262d"];
const W = 720;
const label = (n) => (n === "Markdown" ? "Markdown · docs" : n);
const num = (n) => n.toLocaleString("en-US");
const pct = (p) => p.toFixed(1) + "%";

let cx = 0;
const bars = shares.map((s, i) => {
  const w = (s.pct / 100) * W;
  const r = w > 2 ? `      <rect x="${cx.toFixed(1)}" y="0" width="${(w - 2).toFixed(1)}" height="16" fill="${FILLS[i]}"/>` : "";
  cx += w;
  return r;
}).filter(Boolean).join("\n");

const legend = shares.map((s, i) => {
  const y = i * 23;
  return `    <rect x="0" y="${y + 6}" width="8" height="8" fill="${FILLS[i]}"/><text class="lg" x="18" y="${y + 14}">${label(s.name)}</text>
    <text class="lgr" x="660" y="${y + 14}" text-anchor="end">${pct(s.pct)}</text><text class="lgr" x="760" y="${y + 14}" text-anchor="end">${num(s.code)}</text>`;
}).join("\n");

const today = new Date().toISOString().slice(0, 10);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 358" width="100%" role="img" aria-label="技术栈数据">
  <defs><style>
    .k{ font-family:-apple-system,"Segoe UI",Helvetica,Arial,sans-serif; font-size:8px; letter-spacing:2.4px; fill:#7d8590; }
    .v{ font-family:-apple-system,"Segoe UI",Helvetica,Arial,sans-serif; font-size:33px; font-weight:700; letter-spacing:-1px; fill:#e6edf3; }
    .lg{ font-family:-apple-system,"Segoe UI","PingFang SC",Helvetica,Arial,sans-serif; font-size:11.5px; fill:#e6edf3; }
    .lgr{ font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:11px; fill:#7d8590; }
  </style></defs>
  <rect width="760" height="358" fill="#0d1117"/>
  <text class="k" x="0" y="14">Pure code</text><text class="v" x="0" y="58">${num(pureCode)}</text><line x1="0" y1="72" x2="44" y2="72" stroke="#e6edf3" stroke-width="1"/>
  <text class="k" x="180" y="14">All lines</text><text class="v" x="180" y="58">${num(totalCode)}</text><line x1="180" y1="72" x2="224" y2="72" stroke="#e6edf3" stroke-width="1"/>
  <text class="k" x="360" y="14">Files</text><text class="v" x="360" y="58">${num(totalFiles)}</text><line x1="360" y1="72" x2="404" y2="72" stroke="#e6edf3" stroke-width="1"/>
  <text class="k" x="540" y="14">Repositories</text><text class="v" x="540" y="58">${String(repos.length).padStart(2, "0")}</text><line x1="540" y1="72" x2="584" y2="72" stroke="#e6edf3" stroke-width="1"/>
  <line x1="0" y1="94" x2="760" y2="94" stroke="#30363d" stroke-width="1"/>
  <text class="k" x="0" y="120">Language share / cloc code lines</text>
  <text class="k" x="760" y="120" text-anchor="end">Snapshot ${today}</text>
  <g transform="translate(0,134)">
${bars}
  </g>
  <g transform="translate(0,176)">
${legend}
  </g>
  <line x1="0" y1="330" x2="760" y2="330" stroke="#30363d" stroke-width="1"/>
  <text class="k" x="0" y="350">${repos.length} repositories · ${num(pureCode)} pure code lines</text>
</svg>
`;
writeFileSync("assets/stack.svg", svg, "utf8");
console.log("assets/stack.svg", num(totalCode), "lines");

// 刷新卡片 meta：主语言 · 行数
const SLUG = { "universal-programming-language": "upl" };
for (const r of repos) {
  const slug = SLUG[r.name] || r.name;
  const file = `assets/card-${slug}.svg`;
  let s;
  try {
    s = readFileSync(file, "utf8");
  } catch {
    console.warn("skip missing card", file);
    continue;
  }
  const meta = `${r.main.name} · ${num(r.total)}`;
  const next = s.replace(/(<text class="meta" x="24" y="\d+">)[^<]*(<\/text>)/, `$1${meta}$2`);
  if (next !== s) writeFileSync(file, next, "utf8");
  console.log(file, meta);
}
