// Spuštění: node docs/selftest.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('./physics.js');
const r = globalThis.Previs.selfTest();
console.log(r.lines.join('\n'));
console.log(r.ok ? '\nVše v pořádku.' : '\nSELHALO.');
process.exit(r.ok ? 0 : 1);
