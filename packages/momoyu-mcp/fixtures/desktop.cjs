// Preload only in test children. Keep HTTP and stdio real, isolate all OS effects.
const fs = require('node:fs');
const child = require('node:child_process');
const { promisify } = require('node:util');
const { syncBuiltinESMExports } = require('node:module');
Object.defineProperty(process, 'platform', { value: process.env.TEST_PLATFORM });
fs.existsSync = file => process.env.TEST_INSTALLED === 'yes' && file.endsWith('Momoyu');
child.execFile = Object.assign(
  () => { throw new Error('Tests must use promisified execFile'); },
  {
    [promisify.custom]: async () => {
      if (process.platform === 'win32') return { stdout: '{"running":false}' };
      throw Object.assign(new Error('No matching process'), { code: 1 });
    },
  },
);
child.spawn = () => { throw new Error('Tests cannot launch applications'); };
syncBuiltinESMExports();
