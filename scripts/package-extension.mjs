#!/usr/bin/env node
/**
 * Packages dist/ into a Chrome Web Store–ready ZIP with zero dependencies.
 *
 * Usage:
 *   npm run package
 *   VITE_TABBRIEF_BACKEND_URL=https://api.tabbrief.app npm run package
 *
 * - Validates manifest.json (MV3, version, icons, required files)
 * - Replaces the dev-only http://localhost:8787/* host permission with the production
 *   backend origin (or removes it if no backend URL is provided)
 * - Writes release/tabbrief-v<version>.zip
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { deflateRawSync } from 'node:zlib';

const ROOT = process.cwd();
const DIST = join(ROOT, 'dist');
const RELEASE = join(ROOT, 'release');
const DEV_HOST_PERMISSION = 'http://localhost:8787/*';

function fail(msg) {
  console.error(`\n❌ ${msg}\n`);
  process.exit(1);
}

if (!existsSync(join(DIST, 'manifest.json'))) {
  fail('dist/manifest.json not found. Run `npm run build` first.');
}

// ---- 1. Validate + rewrite manifest ----
const manifest = JSON.parse(readFileSync(join(DIST, 'manifest.json'), 'utf8'));

if (manifest.manifest_version !== 3) fail('manifest_version must be 3.');
if (!/^\d+(\.\d+){0,3}$/.test(manifest.version || '')) fail(`Invalid version: ${manifest.version}`);
if ((manifest.description || '').length > 132) {
  fail(`Manifest description is ${manifest.description.length} chars (Chrome Web Store max is 132).`);
}

const requiredFiles = [
  manifest.background?.service_worker,
  manifest.side_panel?.default_path,
  ...Object.values(manifest.icons || {}),
].filter(Boolean);
for (const file of requiredFiles) {
  if (!existsSync(join(DIST, file))) fail(`Missing file referenced by manifest: ${file}`);
}
if (!manifest.icons?.['128']) fail('A 128x128 icon is required by the Chrome Web Store.');

const backendUrl = (process.env.VITE_TABBRIEF_BACKEND_URL || '').trim();
const hostPermissions = (manifest.host_permissions || []).filter((p) => p !== DEV_HOST_PERMISSION);
if (backendUrl) {
  let origin;
  try {
    origin = new URL(backendUrl).origin;
  } catch {
    fail(`VITE_TABBRIEF_BACKEND_URL is not a valid URL: ${backendUrl}`);
  }
  if (!origin.startsWith('https://')) fail('Production backend URL must use https://');
  hostPermissions.push(`${origin}/*`);
  console.log(`✔ Backend host permission: ${origin}/*`);
} else {
  console.warn('⚠ VITE_TABBRIEF_BACKEND_URL not set — packaging in BYOK-only mode (Cloud/Notion disabled).');
}
manifest.host_permissions = hostPermissions;

// ---- 2. Collect files ----
function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name === '.DS_Store' || name.endsWith('.map')) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const entries = walk(DIST)
  .map((full) => {
    const name = relative(DIST, full).split(sep).join('/');
    const data =
      name === 'manifest.json'
        ? Buffer.from(JSON.stringify(manifest, null, 2), 'utf8')
        : readFileSync(full);
    return { name, data };
  })
  .sort((a, b) => a.name.localeCompare(b.name));

// ---- 3. Minimal ZIP writer (deflate) ----
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(date = new Date()) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, day };
}

const { time, day } = dosDateTime();
const localParts = [];
const centralParts = [];
let offset = 0;

for (const { name, data } of entries) {
  const nameBuf = Buffer.from(name, 'utf8');
  const compressed = deflateRawSync(data, { level: 9 });
  const useDeflate = compressed.length < data.length;
  const body = useDeflate ? compressed : data;
  const crc = crc32(data);

  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6); // UTF-8 names
  local.writeUInt16LE(useDeflate ? 8 : 0, 8);
  local.writeUInt16LE(time, 10);
  local.writeUInt16LE(day, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(body.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  local.writeUInt16LE(0, 28);
  localParts.push(local, nameBuf, body);

  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8);
  central.writeUInt16LE(useDeflate ? 8 : 0, 10);
  central.writeUInt16LE(time, 12);
  central.writeUInt16LE(day, 14);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(body.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(nameBuf.length, 28);
  central.writeUInt32LE(offset, 42);
  centralParts.push(central, nameBuf);

  offset += local.length + nameBuf.length + body.length;
}

const centralBuf = Buffer.concat(centralParts);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(entries.length, 8);
end.writeUInt16LE(entries.length, 10);
end.writeUInt32LE(centralBuf.length, 12);
end.writeUInt32LE(offset, 16);

const zip = Buffer.concat([...localParts, centralBuf, end]);
mkdirSync(RELEASE, { recursive: true });
const outPath = join(RELEASE, `tabbrief-v${manifest.version}.zip`);
writeFileSync(outPath, zip);

const sha = createHash('sha256').update(zip).digest('hex');
console.log(`\n✅ Packaged ${entries.length} files → ${relative(ROOT, outPath)}`);
console.log(`   Size: ${(zip.length / 1024).toFixed(1)} KB · SHA-256: ${sha.slice(0, 16)}…`);
console.log('   Upload at https://chrome.google.com/webstore/devconsole\n');
