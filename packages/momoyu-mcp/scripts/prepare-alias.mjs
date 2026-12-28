// npx resolves a bare command by npm package name on a clean machine.
// Prepare a separate, dependency-free release candidate without touching the registry.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../', import.meta.url));
const dir = process.argv[2];
if (!dir) throw new Error('Supply a new output directory for the momoyu-mcp package');
mkdirSync(dir);
const pkg = JSON.parse(readFileSync(join(source, 'package.json')));
pkg.name = 'momoyu-mcp';
pkg.bin = { 'momoyu-mcp': pkg.bin['momoyu-mcp'] };
delete pkg.scripts;
pkg.files = ['bin/momoyu-mcp.mjs', 'lib', 'LICENSE', 'README.md'];
for (const file of pkg.files) {
  cpSync(join(source, file), join(dir, file), {
    recursive: true, filter: path => path !== join(source, 'lib/cli.mjs'),
  });
}
writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');
