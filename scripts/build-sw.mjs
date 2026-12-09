// Writes the built service worker, its file list and /version.json.
// Runs after vite build, so the list matches the files the browser can fetch.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const client = join(root, 'build', 'client');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

function commit() {
	try {
		return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root }).toString().trim();
	} catch {
		return 'dev';
	}
}

/** Every file under build/client that belongs in the cache. */
function walk(dir) {
	const out = [];
	for (const entry of readdirSync(dir)) {
		const full = join(dir, entry);
		if (statSync(full).isDirectory()) out.push(...walk(full));
		else out.push('/' + relative(client, full).split('\\').join('/'));
	}
	return out;
}

const version = pkg.version;
const sha = commit();
const buildId = `${version}+${sha}`;
const builtAt = new Date().toISOString();

if (!existsSync(join(client, 'index.html'))) {
	// adapter-node puts the shell in build/server; the client keeps the assets.
	console.warn('build-sw: no build/client/index.html, the shell comes from the server');
}

const skip = (path) =>
	path === '/sw.js' ||
	path === '/version.json' ||
	path.endsWith('.br') ||
	path.endsWith('.gz') ||
	path.endsWith('.map');

const files = walk(client).filter((path) => !skip(path));
const precache = [files[0] === '/' ? null : '/', ...files].filter(Boolean);
// The shell also needs the manifest and the two icons to open offline.
const extra = ['/manifest.webmanifest'].filter((path) => !precache.includes(path));

const template = readFileSync(join(root, 'scripts', 'sw-template.js'), 'utf8');
const worker = template
	.replace('__BUILD_ID__', buildId)
	.replace('__VERSION__', version)
	.replace('__PRECACHE__', JSON.stringify([...precache, ...extra], null, '\t'));

writeFileSync(join(client, 'sw.js'), worker);

// A stale compressed copy of an older worker must not be served for /sw.js.
for (const suffix of ['.br', '.gz']) {
	const stale = join(client, 'sw.js' + suffix);
	if (existsSync(stale)) rmSync(stale);
}

writeFileSync(join(client, 'version.json'), JSON.stringify({ version, commit: sha, builtAt }, null, 2));

console.log(`build-sw: ${buildId}, ${precache.length + extra.length} files, built ${builtAt}`);
