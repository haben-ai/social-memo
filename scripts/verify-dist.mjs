// Sanity-checks the built extension in dist/ before loading it into Chrome.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dist = join(import.meta.dirname, '..', 'dist');
const errors = [];
const check = (cond, msg) => { if (!cond) errors.push(msg); };

const manifest = JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8'));
check(manifest.manifest_version === 3, 'manifest_version must be 3');
check(/^\d+(\.\d+){0,3}$/.test(manifest.version), 'invalid version');
check(manifest.name && manifest.name.length <= 75, 'name missing or > 75 chars');
check(manifest.description && manifest.description.length <= 132, 'description missing or > 132 chars');

const files = [
  manifest.background?.service_worker,
  manifest.side_panel?.default_path,
  ...Object.values(manifest.icons ?? {}),
  ...Object.values(manifest.action?.default_icon ?? {}),
  ...(manifest.content_scripts ?? []).flatMap((c) => [...(c.js ?? []), ...(c.css ?? [])]),
  'dashboard.html',
];
for (const f of files) check(f && existsSync(join(dist, f)), `missing file referenced by manifest: ${f}`);

const allowed = new Set(['storage', 'sidePanel', 'contextMenus']);
for (const p of manifest.permissions ?? []) check(allowed.has(p), `unexpected permission: ${p}`);
check(!manifest.host_permissions, 'host_permissions should not be needed');
for (const cs of manifest.content_scripts ?? []) for (const m of cs.matches) check(m.startsWith('https://www.linkedin.com/'), `content script matches too broadly: ${m}`);

const content = readFileSync(join(dist, 'content.js'), 'utf8');
check(!/^\s*import[\s{]/m.test(content) && !/\bimport\(/.test(content), 'content.js must be a classic script (no imports)');

const jsFiles = [join(dist, 'service-worker.js'), ...readdirSync(join(dist, 'assets')).filter((f) => f.endsWith('.js')).map((f) => join(dist, 'assets', f))];
for (const f of [...jsFiles, join(dist, 'content.js')]) {
  const code = readFileSync(f, 'utf8');
  check(!/<script[^>]+src=["']https?:/.test(code), `remote script reference in ${f}`);
  check(!/\beval\(/.test(code), `eval() in ${f}`);
}
for (const html of ['sidepanel.html', 'dashboard.html']) {
  const h = readFileSync(join(dist, html), 'utf8');
  check(!/src=["']https?:/.test(h) && !/href=["']https?:/.test(h), `remote resource in ${html}`);
  check(!/<script>(?!\s*<\/script>)/.test(h), `inline script in ${html} (blocked by MV3 CSP)`);
}

if (errors.length) {
  console.error('dist verification FAILED:\n - ' + errors.join('\n - '));
  process.exit(1);
}
console.log(`dist verification passed (${files.length} manifest files, ${jsFiles.length + 1} scripts checked).`);
