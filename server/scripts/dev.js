// @ts-check
// Starts the API and the worker together. Ctrl+C stops both.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { ROOT } from '../src/config.js';
import { migrate } from '../src/migrate.js';

await migrate();
const kids = ['api.js', 'worker.js'].map((f) =>
  spawn(process.execPath, [path.join(ROOT, 'src', f)], { stdio: 'inherit' }),
);
const stop = () => kids.forEach((k) => k.kill('SIGTERM'));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
kids.forEach((k) => k.on('exit', stop));
