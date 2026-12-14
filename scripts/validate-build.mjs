import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(rootDir, "apps", "web", "dist");
const MAX_RUNTIME_BYTES = 50 * 1024 * 1024; // 50 MB OpenGame target

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

if (!fs.existsSync(distDir)) {
  console.error("FAIL: apps/web/dist does not exist. Run `pnpm build` first.");
  process.exit(1);
}

const indexPath = path.join(distDir, "index.html");
if (!fs.existsSync(indexPath)) {
  console.error("FAIL: apps/web/dist/index.html is missing.");
  process.exit(1);
}

const indexHtml = fs.readFileSync(indexPath, "utf8");
if (indexHtml.includes('src="/assets/') || indexHtml.includes('href="/assets/')) {
  console.error("FAIL: index.html uses root-absolute /assets/ paths instead of relative ./assets/ paths.");
  process.exit(1);
}

const manifestPath = path.join(distDir, "opengame.json");
if (!fs.existsSync(manifestPath)) {
  console.error("FAIL: apps/web/dist/opengame.json is missing.");
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
if (!manifest.title || !Array.isArray(manifest.leaderboards)) {
  console.error("FAIL: opengame.json must declare title and leaderboards.");
  process.exit(1);
}

const files = walkFiles(distDir);
let runtimeBytes = 0;
let mapBytes = 0;

for (const file of files) {
  const size = fs.statSync(file).size;
  if (file.endsWith(".map")) {
    mapBytes += size;
  } else {
    runtimeBytes += size;
  }
}

const runtimeMb = (runtimeBytes / (1024 * 1024)).toFixed(2);
const mapMb = (mapBytes / (1024 * 1024)).toFixed(2);

if (runtimeBytes > MAX_RUNTIME_BYTES) {
  console.error(`FAIL: Runtime bundle size ${runtimeMb} MB exceeds 50 MB budget.`);
  process.exit(1);
}

console.log(`PASS: dist/index.html uses relative paths.`);
console.log(`PASS: dist/opengame.json valid (${manifest.leaderboards.length} leaderboard declared).`);
console.log(`PASS: Runtime payload ${runtimeMb} MB (budget: 50.00 MB; source maps: ${mapMb} MB).`);
