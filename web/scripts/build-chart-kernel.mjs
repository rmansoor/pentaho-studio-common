/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Builds the PDF chart kernel (CWBA-165, moved here by CWBA-805; java/pom.xml runs it before packaging): vite bundles src/pdfcharts/kernel.ts with ECharts (vite.kernel.config.ts),
// then TypeScript 5 (typescript-es5; TypeScript 7 has no ES5 target) lowers it to ES5, which Rhino runs. Writes
//   dist-kernel/chart-kernel.js, chart-kernel.json ({echarts, bytes, sha256}) and maps/ (the topologies the browser
//   draws maps from), which go into the studio-common jar;
//   dist-kernel-parity/<type>.json and .svg: each fixture (src/pdfcharts/fixtures.ts) and the SVG Node renders from
//   it with this same script, which java's ChartKernelTest expects from Rhino.
// The tools are pinned (vite, typescript-es5, echarts in package.json, the rest by package-lock.json), so the same
// sources give the same file, and its SHA-256 says which one a server runs.
import { build } from 'vite';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript-es5');
const root = fileURLToPath(new URL('..', import.meta.url));
await build({ configFile: `${root}/vite.kernel.config.ts`, logLevel: 'warn' });
const out = `${root}/dist-kernel/chart-kernel.js`;
const es2015 = readFileSync(out, 'utf8');
const es5 = ts.transpileModule(es2015, {
  compilerOptions: { target: ts.ScriptTarget.ES5, module: ts.ModuleKind.None, downlevelIteration: true, allowJs: true, removeComments: true },
  fileName: 'chart-kernel.js',
}).outputText;
writeFileSync(out, es5);
const common = root;
const echarts = JSON.parse(readFileSync(`${common}/node_modules/echarts/package.json`, 'utf8')).version;
const sha256 = createHash('sha256').update(es5).digest('hex');
writeFileSync(`${root}/dist-kernel/chart-kernel.json`, JSON.stringify({ echarts, bytes: Buffer.byteLength(es5), sha256 }) + '\n');
console.log(`chart kernel: ${(Buffer.byteLength(es5) / 1024).toFixed(0)} KB, ECharts ${echarts}, sha256 ${sha256}`);

// The maps, as the browser loads them (src/lib/geo.ts in @studio/common)
const maps = `${root}/dist-kernel/maps`;
mkdirSync(`${maps}/admin1`, { recursive: true });
copyFileSync(`${common}/node_modules/world-atlas/countries-110m.json`, `${maps}/world.json`);
copyFileSync(`${common}/node_modules/us-atlas/states-10m.json`, `${maps}/us.json`);
for (const f of readdirSync(`${common}/src/geo/admin1`)) if (/^[A-Z]{2}\.json$/.test(f)) copyFileSync(`${common}/src/geo/admin1/${f}`, `${maps}/admin1/${f}`);

// Parity fixtures: the kernel run by Node without Intl, as Rhino runs it
const { FIXTURES } = await import(`${root}/src/pdfcharts/fixtures.ts`);
const parity = `${root}/dist-kernel-parity`;
rmSync(parity, { recursive: true, force: true });
mkdirSync(parity);
const topology = (needs) =>
  needs === 'world' ? { kind: 'world', topology: JSON.parse(readFileSync(`${maps}/world.json`, 'utf8')) }
  : needs === 'us' ? { kind: 'us', topology: JSON.parse(readFileSync(`${maps}/us.json`, 'utf8')) }
  : needs?.startsWith('region:') ? { kind: 'region', country: needs.slice(7), topology: JSON.parse(readFileSync(`${maps}/admin1/${needs.slice(7)}.json`, 'utf8')) }
  : undefined;
const script = new vm.Script(es5, { filename: 'chart-kernel.js' });
for (const [type, { needs, ...input }] of Object.entries(FIXTURES)) {
  const map = topology(needs);
  const json = JSON.stringify(map ? { ...input, map } : input);
  const ctx = vm.createContext({});
  vm.runInContext('delete globalThis.Intl;', ctx); // a vm context has no timers or console either, as in Rhino
  script.runInContext(ctx);
  ctx.input = json;
  const svg = vm.runInContext('HelixCharts.render(input)', ctx);
  writeFileSync(`${parity}/${type}.json`, JSON.stringify({ ...input, ...(needs ? { needs } : {}) }));
  writeFileSync(`${parity}/${type}.svg`, svg);
}
console.log(`chart kernel parity: ${Object.keys(FIXTURES).length} fixtures`);
