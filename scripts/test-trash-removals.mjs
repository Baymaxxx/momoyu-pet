import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

test('macOS removal witness reconciles direct children, replay, ambiguous events and loss',
  { skip: process.platform !== 'darwin' }, t => {
    const root = mkdtempSync(join(tmpdir(), 'momoyu-witness-'));
    const binary = join(root, 'callback');
    const source = fileURLToPath(new URL('test-trash-removals.c', import.meta.url));
    t.after(() => {
      try { unlinkSync(binary); } finally { rmdirSync(root); }
    });
    execFileSync('clang', [
      '-Wall', '-Wextra', '-Werror', source,
      '-framework', 'CoreServices', '-framework', 'CoreFoundation', '-o', binary,
    ]);
    execFileSync(binary, [root]);
  });
