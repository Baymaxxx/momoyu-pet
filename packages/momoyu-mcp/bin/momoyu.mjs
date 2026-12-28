#!/usr/bin/env node
import { cli } from '../lib/cli.mjs';

const args = process.argv.slice(2);
if (args.length === 1 && args[0] === '--mcp') {
  const { serve } = await import('../lib/stdio.mjs');
  await serve();
} else {
  const result = await cli(args);
  console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
  if (['invalid_command', 'homebrew_required', 'install_failed', 'launch_failed'].includes(result.status)) process.exitCode = 1;
}
