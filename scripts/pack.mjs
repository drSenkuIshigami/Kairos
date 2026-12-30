import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { zipSync } from 'fflate';

const files = ['manifest.json', 'plugin.js', 'index.html', 'icon.svg'];
const entries = {};
for (const name of files) {
  entries[name] = await readFile(new URL('../dist/' + name, import.meta.url));
}
const archive = zipSync(entries, { mtime: new Date(2000, 0, 1) });
const hash = createHash('sha256').update(archive).digest('hex');
await writeFile(new URL('../plugin.zip', import.meta.url), archive);
await writeFile(new URL('../plugin.zip.sha256', import.meta.url), hash + '  plugin.zip\n');
console.log('Created plugin.zip (' + hash + ')');
